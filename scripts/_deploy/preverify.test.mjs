// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  collectLockEntries,
  configuredRegistries,
  isLocalRegistryUrl,
  lockfileIssues,
  preverifyTarget,
  probeD1Database,
  probeNeonDatabase,
  runBuildCheck,
  runLockfileCheck,
} from './preverify.mjs'

// A fixture root the checks read instead of the repo root.
function fixture(files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'deploy-preverify-'))
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(root, name), content)
  }
  return root
}

function lockfile(packages) {
  return JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'demo' }, ...packages } })
}

describe('isLocalRegistryUrl', () => {
  it('flags loopback, private, link-local, and internal-suffix hosts', () => {
    for (const url of [
      'http://localhost:4873/@codepg/ui-lib/-/ui-lib-0.4.11.tgz',
      'http://127.0.0.1:4873/pkg.tgz',
      'http://[::1]:4873/pkg.tgz',
      'http://0.0.0.0:8080/pkg.tgz',
      'http://10.0.0.5/pkg.tgz',
      'http://192.168.1.20/pkg.tgz',
      'http://172.16.0.9/pkg.tgz',
      'http://169.254.169.254/latest/meta-data',
      'http://[fd00::1]:4873/pkg.tgz',
      'http://[fc00::1]/pkg.tgz',
      'http://[fe80::1]/pkg.tgz',
      'http://[::ffff:127.0.0.1]/pkg.tgz',
      'http://[::ffff:10.0.0.5]/pkg.tgz',
      'http://[::ffff:169.254.1.1]/pkg.tgz',
      'http://[::ffff:192.168.1.1]/pkg.tgz',
      'https://registry.localhost/pkg.tgz',
      'https://registry.internal/pkg.tgz',
      'https://registry.local/pkg.tgz',
      'https://printer.local./pkg.tgz',
    ]) {
      expect(isLocalRegistryUrl(url), url).toBe(true)
    }
  })

  it('keeps public registries, public IPv6, and workspace files', () => {
    for (const url of [
      'https://registry.npmjs.org/@codepg/ui-lib/-/ui-lib-0.4.11.tgz',
      'https://npm.pkg.github.com/download/pkg.tgz',
      'https://[2606:4700:4700::1111]/pkg.tgz',
      'http://[::ffff:8.8.8.8]/pkg.tgz',
      'file:../shared/pkg.tgz',
      'git+https://github.com/org/repo.git',
      '',
    ]) {
      expect(isLocalRegistryUrl(url), url).toBe(false)
    }
  })
})

describe('collectLockEntries', () => {
  it('reads the v3 packages map and skips workspace links', () => {
    const entries = collectLockEntries(
      JSON.parse(
        lockfile({
          'node_modules/demo': { version: '1.0.0', resolved: 'https://registry.npmjs.org/demo/-/demo-1.0.0.tgz' },
          'node_modules/@scope/pkg': {
            version: '2.0.0',
            resolved: 'https://registry.npmjs.org/@scope/pkg/-/pkg-2.0.0.tgz',
          },
          'node_modules/workspace': { link: true, resolved: '../workspace' },
        }),
      ),
    )
    expect(entries).toEqual([
      { name: 'demo', version: '1.0.0', resolved: 'https://registry.npmjs.org/demo/-/demo-1.0.0.tgz' },
      { name: '@scope/pkg', version: '2.0.0', resolved: 'https://registry.npmjs.org/@scope/pkg/-/pkg-2.0.0.tgz' },
    ])
  })

  it('walks a v1 nested dependency tree', () => {
    const entries = collectLockEntries({
      dependencies: {
        demo: { version: '1.0.0', resolved: 'https://registry.npmjs.org/demo/-/demo-1.0.0.tgz' },
        nested: { dependencies: { inner: { version: '3.0.0', resolved: 'http://localhost:4873/inner.tgz' } } },
      },
    })
    expect(entries.map(entry => entry.name)).toEqual(['demo', 'inner'])
  })
})

describe('lockfileIssues', () => {
  it('reports an entry that resolves from a local registry', () => {
    const root = fixture({
      'package-lock.json': lockfile({
        'node_modules/@codepg/ui-lib': {
          version: '0.4.11',
          resolved: 'http://localhost:4873/@codepg/ui-lib/-/ui-lib-0.4.11.tgz',
        },
      }),
    })
    const issues = lockfileIssues(root)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ package: '@codepg/ui-lib', version: '0.4.11' })
    expect(issues[0].reason).toMatch(/local\/private registry/)
  })

  it('passes a lockfile that resolves from public npm', () => {
    const root = fixture({
      'package-lock.json': lockfile({
        'node_modules/@codepg/ui-lib': {
          version: '0.4.11',
          resolved: 'https://registry.npmjs.org/@codepg/ui-lib/-/ui-lib-0.4.11.tgz',
        },
      }),
    })
    expect(lockfileIssues(root)).toEqual([])
  })

  it('reports a local .npmrc registry even without a lockfile entry', () => {
    const root = fixture({ '.npmrc': 'registry=http://localhost:4873/\n' })
    expect(configuredRegistries(root)).toEqual(['http://localhost:4873/'])
    expect(lockfileIssues(root)).toEqual([
      { reason: '.npmrc registry points at a local/private host', url: 'http://localhost:4873/' },
    ])
  })

  it('reads a scoped .npmrc registry line', () => {
    const root = fixture({ '.npmrc': '@codepg:registry=http://127.0.0.1:4873/\n' })
    expect(configuredRegistries(root)).toEqual(['http://127.0.0.1:4873/'])
  })

  it('checks every registry line so a public default cannot hide a local scoped registry', () => {
    const root = fixture({
      '.npmrc': 'registry=https://registry.npmjs.org/\n@codepg:registry=http://127.0.0.1:4873/\n',
    })
    expect(configuredRegistries(root)).toEqual([
      'https://registry.npmjs.org/',
      'http://127.0.0.1:4873/',
    ])
    expect(lockfileIssues(root)).toEqual([
      { reason: '.npmrc registry points at a local/private host', url: 'http://127.0.0.1:4873/' },
    ])
  })

  it('honors inline comments and quoted .npmrc values', () => {
    const root = fixture({
      '.npmrc': [
        '; comment',
        'registry = "https://registry.npmjs.org/" # public',
        "@codepg:registry='http://127.0.0.1:4873/' ; local",
        '//registry.npmjs.org/:_authToken=secret',
      ].join('\n'),
    })
    expect(configuredRegistries(root)).toEqual([
      'https://registry.npmjs.org/',
      'http://127.0.0.1:4873/',
    ])
  })

  it('fails fast with file:line on a malformed .npmrc line or quote', () => {
    const root = fixture({ '.npmrc': 'registry=https://registry.npmjs.org/\nnot-an-assignment\n' })
    expect(() => configuredRegistries(root)).toThrow(new RegExp(`${join(root, '.npmrc')}:2`))
    const unclosed = fixture({ '.npmrc': 'registry="http://127.0.0.1:4873/\n' })
    expect(() => configuredRegistries(unclosed)).toThrow(/:1:.*unterminated quoted/)
  })

  it('redacts credentials and tokens from reported registry URLs', () => {
    const root = fixture({
      '.npmrc': 'registry=http://user:secret@localhost:4873/?token=abc\n',
      'package-lock.json': lockfile({
        'node_modules/demo': {
          version: '1.0.0',
          resolved: 'http://token:pw@localhost:4873/demo.tgz?token=abc',
        },
      }),
    })
    const issues = lockfileIssues(root)
    expect(issues).toHaveLength(2)
    expect(JSON.stringify(issues)).not.toContain('secret')
    expect(JSON.stringify(issues)).not.toContain('token=abc')
    expect(JSON.stringify(issues)).not.toContain('pw')
    expect(issues.map(issue => issue.url)).toEqual([
      'http://localhost:4873/demo.tgz',
      'http://localhost:4873/',
    ])
  })

  it('reports an unparseable lockfile', () => {
    const root = fixture({ 'package-lock.json': '{ not json' })
    expect(lockfileIssues(root)[0].reason).toMatch(/unreadable/)
  })
})

describe('runLockfileCheck', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('passes a clean lockfile', () => {
    const root = fixture({
      'package-lock.json': lockfile({
        'node_modules/demo': { version: '1.0.0', resolved: 'https://registry.npmjs.org/demo/-/demo-1.0.0.tgz' },
      }),
    })
    expect(() => runLockfileCheck(root)).not.toThrow()
  })

  it('names the offending package and promises no deploy ran', () => {
    const root = fixture({
      'package-lock.json': lockfile({
        'node_modules/demo': { version: '1.0.0', resolved: 'http://localhost:4873/demo.tgz' },
      }),
    })
    expect(() => runLockfileCheck(root)).toThrow(/demo@1\.0\.0.*no deploy has run/s)
  })
})

describe('runBuildCheck', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('passes when the build exits 0 and echoes the command first', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const spawn = vi.fn(() => ({ status: 0 }))
    expect(() => runBuildCheck({ spawn })).not.toThrow()
    expect(spawn).toHaveBeenCalledWith('npm', ['run', 'build'], expect.objectContaining({ stdio: 'inherit' }))
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toContain('npm run build')
  })

  it('fails when the build exits non-zero', () => {
    const spawn = vi.fn(() => ({ status: 2 }))
    expect(() => runBuildCheck({ spawn })).toThrow(/build failed \(exit 2\)/)
  })

  it('overlays the caller env onto the process env', () => {
    const spawn = vi.fn(() => ({ status: 0 }))
    runBuildCheck({ spawn, env: { CF_WORKERS: '1' } })
    expect(spawn.mock.calls[0][2].env.CF_WORKERS).toBe('1')
  })
})

describe('probeNeonDatabase', () => {
  it('skips when no database URL resolves', async () => {
    await expect(probeNeonDatabase({}, { resolveUrl: () => '' })).resolves.toEqual({
      status: 'skipped',
      reason: 'no database configured',
    })
  })

  it('runs select 1 and releases the pool', async () => {
    const pool = { query: vi.fn().mockResolvedValue({ rows: [] }), end: vi.fn().mockResolvedValue(undefined) }
    const createPool = vi.fn(() => pool)
    await expect(
      probeNeonDatabase({}, { resolveUrl: () => 'postgres://example', createPool }),
    ).resolves.toEqual({ status: 'ok' })
    expect(pool.query).toHaveBeenCalledWith('select 1')
    expect(pool.end).toHaveBeenCalled()
  })

  it('surfaces the database error and still releases the pool', async () => {
    const pool = {
      query: vi.fn().mockRejectedValue(new Error('Your account or project has exceeded the quota')),
      end: vi.fn().mockResolvedValue(undefined),
    }
    await expect(
      probeNeonDatabase({}, { resolveUrl: () => 'postgres://example', createPool: () => pool }),
    ).rejects.toThrow(/exceeded the quota/)
    expect(pool.end).toHaveBeenCalled()
  })

  it('attaches an error listener and normalizes a non-Error rejection', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const pool = {
      on: vi.fn(),
      query: vi.fn().mockRejectedValue({ type: 'error', message: '' }),
      end: vi.fn().mockResolvedValue(undefined),
    }
    await expect(
      probeNeonDatabase({}, { resolveUrl: () => 'postgres://example', createPool: () => pool }),
    ).rejects.toThrow(/database probe failed/)
    expect(pool.on).toHaveBeenCalledWith('error', expect.any(Function))
    const listener = pool.on.mock.calls.find(call => call[0] === 'error')[1]
    listener(new Error('background teardown failure'))
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toMatch(/db_probe_pool_error/)
    expect(pool.end).toHaveBeenCalled()
  })

  it('times out a hanging query', async () => {
    const pool = { query: vi.fn(() => new Promise(() => {})), end: vi.fn().mockResolvedValue(undefined) }
    await expect(
      probeNeonDatabase({}, { resolveUrl: () => 'postgres://example', createPool: () => pool, timeoutMs: 10 }),
    ).rejects.toThrow(/timed out/)
    expect(pool.end).toHaveBeenCalled()
  })

  it('bounds teardown when pool.end hangs after a successful query', async () => {
    const pool = { query: vi.fn().mockResolvedValue({ rows: [] }), end: vi.fn(() => new Promise(() => {})) }
    await expect(
      probeNeonDatabase({}, { resolveUrl: () => 'postgres://example', createPool: () => pool, timeoutMs: 10 }),
    ).rejects.toThrow(/timed out/)
    expect(pool.end).toHaveBeenCalled()
  })
})

describe('preverifyTarget', () => {
  it('reads the D1 account id from the synced target layer', async () => {
    const root = fixture({
      '.env.cloudflare': 'CLOUDFLARE_ACCOUNT_ID=acct-from-file\n',
      '.env.local': 'CLOUDFLARE_API_TOKEN=tok-from-local\n',
    })
    const calls = []
    const fetchImpl = vi.fn(async url => {
      calls.push(url)
      return { ok: true, status: 200, json: async () => ({ success: true, result: [] }) }
    })
    const savedFetch = globalThis.fetch
    const savedToken = process.env.CLOUDFLARE_API_TOKEN
    const savedAccount = process.env.CLOUDFLARE_ACCOUNT_ID
    delete process.env.CLOUDFLARE_API_TOKEN
    delete process.env.CLOUDFLARE_ACCOUNT_ID
    globalThis.fetch = fetchImpl
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await preverifyTarget('cloudflare', {
        backend: 'd1',
        root,
        env: { CLOUDFLARE_D1_DATABASE: 'demo' },
      })
    } finally {
      logSpy.mockRestore()
      globalThis.fetch = savedFetch
      if (savedToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN
      else process.env.CLOUDFLARE_API_TOKEN = savedToken
      if (savedAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID
      else process.env.CLOUDFLARE_ACCOUNT_ID = savedAccount
    }
    expect(calls).toEqual([
      'https://api.cloudflare.com/client/v4/accounts/acct-from-file/d1/database?name=demo',
    ])
  })

  it('aborts on a lockfile issue before probing the database', async () => {
    const root = fixture({
      'package-lock.json': lockfile({
        'node_modules/demo': { version: '1.0.0', resolved: 'http://localhost:4873/demo.tgz' },
      }),
    })
    await expect(
      preverifyTarget('cloudflare', {
        backend: 'd1',
        root,
        env: { CLOUDFLARE_D1_DATABASE: 'demo' },
      }),
    ).rejects.toThrow(/no deploy has run/)
  })

  it('does not let an empty operator account id hide the synced value', async () => {
    const root = fixture({
      '.env.cloudflare': 'CLOUDFLARE_ACCOUNT_ID=acct-from-file\n',
      '.env.local': 'CLOUDFLARE_API_TOKEN=tok-from-local\nCLOUDFLARE_ACCOUNT_ID=\n',
    })
    const calls = []
    const fetchImpl = vi.fn(async url => {
      calls.push(url)
      return { ok: true, status: 200, json: async () => ({ success: true, result: [] }) }
    })
    const savedFetch = globalThis.fetch
    const savedToken = process.env.CLOUDFLARE_API_TOKEN
    const savedAccount = process.env.CLOUDFLARE_ACCOUNT_ID
    delete process.env.CLOUDFLARE_API_TOKEN
    delete process.env.CLOUDFLARE_ACCOUNT_ID
    globalThis.fetch = fetchImpl
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await preverifyTarget('cloudflare', {
        backend: 'd1',
        root,
        env: { CLOUDFLARE_D1_DATABASE: 'demo' },
      })
    } finally {
      logSpy.mockRestore()
      globalThis.fetch = savedFetch
      if (savedToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN
      else process.env.CLOUDFLARE_API_TOKEN = savedToken
      if (savedAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID
      else process.env.CLOUDFLARE_ACCOUNT_ID = savedAccount
    }
    expect(calls).toEqual([
      'https://api.cloudflare.com/client/v4/accounts/acct-from-file/d1/database?name=demo',
    ])
  })
})

describe('probeD1Database', () => {
  it('skips when no D1 database is configured', async () => {
    await expect(probeD1Database({})).resolves.toEqual({
      status: 'skipped',
      reason: 'no D1 database configured',
    })
  })

  it('skips a database the first deploy has not created yet', async () => {
    const list = vi.fn().mockResolvedValue([])
    await expect(
      probeD1Database({ CLOUDFLARE_D1_DATABASE: 'demo' }, { list, findId: () => '', query: vi.fn() }),
    ).resolves.toEqual({ status: 'skipped', reason: 'D1 database demo does not exist yet' })
  })

  it('runs select 1 against the resolved database id', async () => {
    const query = vi.fn().mockResolvedValue({})
    await expect(
      probeD1Database(
        { CLOUDFLARE_D1_DATABASE: 'demo' },
        { list: vi.fn().mockResolvedValue([{ name: 'demo' }]), findId: () => 'db-id', query },
      ),
    ).resolves.toEqual({ status: 'ok' })
    expect(query).toHaveBeenCalledWith('db-id', 'select 1', expect.any(Object))
  })
})
