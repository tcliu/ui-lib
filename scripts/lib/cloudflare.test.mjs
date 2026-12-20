import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  cfRequest,
  desiredWorkerVars,
  ensureD1Database,
  fetchWorkersSubdomain,
  findD1DatabaseId,
  generatedCloudflareProjectName,
  listWorkerScripts,
  queryD1Database,
  renderCloudflareConfig,
  resolveCloudflareAppUrl,
  resolveCloudflareProjectName,
  resolveD1DatabaseName,
  splitCloudflareEnv,
  workersHost,
} from './cloudflare.mjs'

function jsonFetch(payload, status = 200) {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  })
}

describe('listWorkerScripts', () => {
  it('returns the script list', async () => {
    const fetchImpl = jsonFetch({ success: true, result: [{ id: 'app' }, { id: 'other' }] })
    expect(await listWorkerScripts({ accountId: 'acct', token: 'tok', fetchImpl })).toEqual([
      { id: 'app' },
      { id: 'other' },
    ])
  })

  it('treats a non-array result as empty', async () => {
    const fetchImpl = jsonFetch({ success: true, result: null })
    expect(await listWorkerScripts({ accountId: 'acct', token: 'tok', fetchImpl })).toEqual([])
  })

  it('throws on an API error so the auth step fails loudly', async () => {
    const fetchImpl = jsonFetch({ success: false, errors: [{ message: 'Authentication error' }] }, 403)
    await expect(listWorkerScripts({ accountId: 'acct', token: 'tok', fetchImpl })).rejects.toThrow(
      'Cloudflare API 403: Authentication error',
    )
  })
})

describe('fetchWorkersSubdomain', () => {
  it('returns the account subdomain and empty when unset', async () => {
    expect(
      await fetchWorkersSubdomain({
        accountId: 'a',
        token: 't',
        fetchImpl: jsonFetch({ success: true, result: { subdomain: 'team' } }),
      }),
    ).toBe('team')
    expect(
      await fetchWorkersSubdomain({
        accountId: 'a',
        token: 't',
        fetchImpl: jsonFetch({ success: true, result: {} }),
      }),
    ).toBe('')
  })
})

describe('workersHost', () => {
  it('builds the Workers.dev hostname only from both parts', () => {
    expect(workersHost('sample-app', 'team')).toBe('sample-app.team.workers.dev')
    expect(workersHost('', 'team')).toBe('')
    expect(workersHost('sample-app', '')).toBe('')
  })
})

describe('resolveCloudflareProjectName', () => {
  it('prefers the overlay key over the generated file', () => {
    expect(resolveCloudflareProjectName({ CLOUDFLARE_PROJECT: 'sample-project' }, 'sample-app')).toBe(
      'sample-project',
    )
  })

  it('falls back to the generated name', () => {
    expect(resolveCloudflareProjectName({}, 'sample-app')).toBe('sample-app')
  })

  it('returns empty when neither is set', () => {
    expect(resolveCloudflareProjectName({}, '')).toBe('')
  })
})

describe('generatedCloudflareProjectName', () => {
  it('reads the name from the generated config', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cloudflare-name-'))
    writeFileSync(join(dir, 'cloudflare.config.ts'), renderCloudflareConfig({ project: 'my-app', vars: {} }))
    expect(generatedCloudflareProjectName(dir)).toBe('my-app')
  })

  it('returns empty without a config', () => {
    expect(generatedCloudflareProjectName(mkdtempSync(join(tmpdir(), 'cloudflare-empty-')))).toBe('')
  })
})

describe('resolveCloudflareAppUrl', () => {
  it('derives the live URL from the Workers.dev host', async () => {
    expect(
      await resolveCloudflareAppUrl({
        env: { CLOUDFLARE_PROJECT: 'sample-app', CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_API_TOKEN: 'tok' },
        fetchImpl: jsonFetch({ success: true, result: { subdomain: 'team' } }),
      }),
    ).toBe('https://sample-app.team.workers.dev')
  })

  it('falls back to APP_BASE_URL when the subdomain is unavailable', async () => {
    expect(
      await resolveCloudflareAppUrl({
        env: { CLOUDFLARE_PROJECT: 'sample-app', APP_BASE_URL: 'https://app.example.com/' },
        fetchImpl: async () => {
          throw new Error('offline')
        },
      }),
    ).toBe('https://app.example.com')
  })

  it('throws when the Worker name is missing', async () => {
    await expect(
      resolveCloudflareAppUrl({
        env: {},
        root: mkdtempSync(join(tmpdir(), 'cloudflare-noproj-')),
        fetchImpl: jsonFetch({ success: true, result: { subdomain: 'team' } }),
      }),
    ).rejects.toThrow('Missing CLOUDFLARE_PROJECT')
  })

  it('throws when neither the host nor APP_BASE_URL resolves', async () => {
    await expect(
      resolveCloudflareAppUrl({
        env: { CLOUDFLARE_PROJECT: 'missing', CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_API_TOKEN: 't' },
        fetchImpl: jsonFetch({ success: false, errors: [{ message: 'Authentication error' }] }, 403),
      }),
    ).rejects.toThrow('Could not resolve the Workers.dev host for missing')
  })
})

describe('renderCloudflareConfig', () => {
  it('renders name + static stanza + text bindings (the adapter sets the entry)', () => {
    expect(
      renderCloudflareConfig({ project: 'sample-project', vars: { ADMIN_USERNAME: 'admin' }, secrets: [] }),
    ).toBe(
      [
        '// Generated by scripts/sync-cloudflare-env.mjs and scripts/deploy.mjs; do not edit.',
        "import { bindings, defineConfig } from 'cf/config'",
        '',
        'export default defineConfig({',
        '  worker: {',
        '    name: "sample-project",',
        '    compatibilityDate: "2026-09-01",',
        '    compatibilityFlags: ["nodejs_compat"],',
        '    env: {',
        '      "ADMIN_USERNAME": bindings.text("admin"),',
        '    },',
        '  },',
        '})',
        '',
      ].join('\n'),
    )
  })

  it('declares secret bindings without embedding their values', () => {
    const config = renderCloudflareConfig({
      project: 'x',
      vars: {},
      secrets: { SESSION_SECRET: 's3cr3t' },
    })
    expect(config).toContain('"SESSION_SECRET": bindings.secret(),')
    expect(config).not.toContain('s3cr3t')
  })

  it('never emits an entrypoint, assets, or the retired Pages setting', () => {
    const config = renderCloudflareConfig({ project: 'x', vars: {} })
    expect(config).not.toContain('entrypoint')
    expect(config).not.toContain('assets')
    expect(config).not.toContain('pages_build_output_dir')
  })
})

describe('desiredWorkerVars', () => {
  it('appends the forced build vars', () => {
    expect(desiredWorkerVars({ ADMIN_USERNAME: 'admin' })).toEqual({
      ADMIN_USERNAME: 'admin',
      CF_WORKERS: '1',
      PROFILE: 'prod',
    })
  })

  it('forces CF_WORKERS and PROFILE even when the overlay disagrees', () => {
    expect(desiredWorkerVars({ CF_WORKERS: '0', PROFILE: 'dev' })).toEqual({
      CF_WORKERS: '1',
      PROFILE: 'prod',
    })
  })
})

describe('splitCloudflareEnv', () => {
  it('splits vars, secrets, and local-only keys; drops empties and forbidden keys', () => {
    expect(
      splitCloudflareEnv({
        CLOUDFLARE_PROJECT: 'sample-project',
        CLOUDFLARE_API_TOKEN: 'operator-token',
        APP_BASE_URL: 'https://x.pages.dev',
        ADMIN_USERNAME: 'admin',
        EMPTY: '',
        DATABASE_URL: 'postgres://x',
        VERCEL_TOKEN: 'v',
        CRON_SECRET: 's',
        CLOUDFLARE_SCAN_TOKEN: 't',
      }),
    ).toEqual({
      project: 'sample-project',
      vars: { ADMIN_USERNAME: 'admin' },
      secrets: { CRON_SECRET: 's', CLOUDFLARE_SCAN_TOKEN: 't' },
    })
  })

  it('returns an empty project when the overlay key is missing', () => {
    expect(splitCloudflareEnv({ ADMIN_USERNAME: 'admin' }).project).toBe('')
  })

  it('accepts a narrower forbidden set for Neon-backed apps', () => {
    const vercelOnly = new Set(['VERCEL_TOKEN'])
    expect(
      splitCloudflareEnv({ DATABASE_URL: 'postgres://x', VERCEL_TOKEN: 'v' }, { forbidden: vercelOnly }),
    ).toEqual({ project: '', vars: {}, secrets: { DATABASE_URL: 'postgres://x' } })
  })
})

describe('renderCloudflareConfig with D1', () => {
  it('adds a D1 binding when provided', () => {
    const config = renderCloudflareConfig({
      project: 'my-app',
      vars: { PROFILE: 'prod' },
      secrets: [],
      d1: { binding: 'MY_APP_D1', databaseName: 'my-app-d1', databaseId: 'abc-123' },
    })
    expect(config).toContain('"PROFILE": bindings.text("prod"),')
    expect(config).toContain(
      '"MY_APP_D1": bindings.d1({ id: "abc-123", name: "my-app-d1" }),',
    )
  })

  it('omits the D1 binding without a database', () => {
    expect(renderCloudflareConfig({ project: 'x', vars: {} })).not.toContain('bindings.d1')
  })

  it('fails closed on a partial D1 descriptor', () => {
    expect(() =>
      renderCloudflareConfig({ project: 'x', vars: {}, d1: { databaseName: 'd', databaseId: 'i' } }),
    ).toThrow('d1.binding is required')
    expect(() => renderCloudflareConfig({ project: 'x', vars: {}, d1: { binding: 'B' } })).toThrow(
      'd1.databaseName is required',
    )
  })
})

describe('resolveD1DatabaseName', () => {
  it('prefers the overlay value and returns empty when unset', () => {
    expect(resolveD1DatabaseName({ CLOUDFLARE_D1_DATABASE: 'custom-d1' })).toBe('custom-d1')
    expect(resolveD1DatabaseName({})).toBe('')
  })
})

describe('findD1DatabaseId', () => {
  const d1List = JSON.stringify([
    { uuid: 'id-1', name: 'my-app-d1' },
    { database_id: 'id-2', name: 'other-d1' },
  ])

  it('accepts uuid and database_id fields', () => {
    expect(findD1DatabaseId(d1List, 'my-app-d1')).toBe('id-1')
    expect(findD1DatabaseId(d1List, 'other-d1')).toBe('id-2')
    expect(findD1DatabaseId(d1List, 'missing-d1')).toBe('')
    expect(findD1DatabaseId('not json', 'my-app-d1')).toBe('')
  })
})

describe('ensureD1Database', () => {
  const creds = { accountId: 'acct', token: 'tok' }
  const fetchSequence = (responses) => {
    const calls = []
    let index = 0
    const fetchImpl = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body })
      const next = responses[Math.min(index++, responses.length - 1)]
      return { ok: true, status: 200, json: async () => next }
    }
    return { calls, fetchImpl }
  }

  it('returns the existing id without creating', async () => {
    const { calls, fetchImpl } = fetchSequence([
      { success: true, result: [{ uuid: 'id-1', name: 'my-app-d1' }] },
    ])
    expect(await ensureD1Database('my-app-d1', { ...creds, fetchImpl })).toEqual({
      status: 'exists',
      databaseId: 'id-1',
    })
    expect(calls).toEqual([
      {
        url: 'https://api.cloudflare.com/client/v4/accounts/acct/d1/database?name=my-app-d1',
        method: 'GET',
        body: undefined,
      },
    ])
  })

  it('creates and re-lists when missing', async () => {
    const { calls, fetchImpl } = fetchSequence([
      { success: true, result: [] },
      { success: true, result: { uuid: 'created-id', name: 'my-app-d1' } },
    ])
    expect(await ensureD1Database('my-app-d1', { ...creds, fetchImpl })).toEqual({
      status: 'created',
      databaseId: 'created-id',
    })
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      'GET https://api.cloudflare.com/client/v4/accounts/acct/d1/database?name=my-app-d1',
      'POST https://api.cloudflare.com/client/v4/accounts/acct/d1/database',
    ])
    expect(JSON.parse(calls[1].body)).toEqual({ name: 'my-app-d1' })
  })

  it('throws when listing fails', async () => {
    const fetchImpl = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ success: false, errors: [{ message: 'boom' }] }),
    })
    await expect(ensureD1Database('my-app-d1', { ...creds, fetchImpl })).rejects.toThrow(
      'Cloudflare API 500: boom',
    )
  })
})

describe('queryD1Database', () => {
  it('posts the sql to the database query endpoint', async () => {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body })
      return { ok: true, status: 200, json: async () => ({ success: true, result: [{ results: [] }] }) }
    }
    const result = await queryD1Database('db-1', 'select 1', {
      accountId: 'acct',
      token: 'tok',
      fetchImpl,
    })
    expect(result).toEqual([{ results: [] }])
    expect(calls).toEqual([
      {
        url: 'https://api.cloudflare.com/client/v4/accounts/acct/d1/database/db-1/query',
        method: 'POST',
        body: JSON.stringify({ sql: 'select 1' }),
      },
    ])
  })
})

describe('cfRequest reliability', () => {
  const creds = { accountId: 'acct', token: 'tok' }

  it('retries an idempotent GET on a transient 5xx response', async () => {
    const statuses = [503, 200]
    let calls = 0
    const fetchImpl = async () => {
      const status = statuses[calls++]
      return {
        ok: status === 200,
        status,
        json: async () => (status === 200 ? { success: true, result: { ok: true } } : { success: false, errors: [] }),
      }
    }
    expect(await cfRequest({ path: '/workers/scripts', ...creds, fetchImpl, retryDelayMs: 0 })).toEqual({
      ok: true,
    })
    expect(calls).toBe(2)
  })

  it('never retries a mutating method', async () => {
    let calls = 0
    const fetchImpl = async () => {
      calls += 1
      return { ok: false, status: 500, json: async () => ({ success: false, errors: [{ message: 'boom' }] }) }
    }
    await expect(
      cfRequest({ path: '/d1/database', method: 'POST', body: {}, ...creds, fetchImpl, retryDelayMs: 0 }),
    ).rejects.toThrow('Cloudflare API 500: boom')
    expect(calls).toBe(1)
  })

  it('aborts a stalled request with the configured timeout', async () => {
    const fetchImpl = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason ?? new Error('aborted')))
      })
    await expect(
      cfRequest({ path: '/workers/scripts', ...creds, fetchImpl, timeoutMs: 5, retries: 0 }),
    ).rejects.toThrow()
  })
})

describe('CLOUDFLARE_SECRET_KEYS', () => {
  // The set is built from the shared defaults plus the app's own credential
  // names, read from `secretKeys` in the ungated `deploy.config.json`. The
  // config is a module-level read, so the module is re-imported against a
  // mocked config to observe the union.
  async function loadWithConfig(secretKeys) {
    vi.resetModules()
    vi.doMock('../deploy.config.mjs', () => ({ secretKeys }))
    return import('./cloudflare.mjs')
  }

  afterEach(() => {
    vi.doUnmock('../deploy.config.mjs')
    vi.resetModules()
  })

  it('keeps the shared credential defaults when the app configures none', async () => {
    const { CLOUDFLARE_SECRET_KEYS } = await loadWithConfig(undefined)
    expect(CLOUDFLARE_SECRET_KEYS.has('SESSION_SECRET')).toBe(true)
    expect(CLOUDFLARE_SECRET_KEYS.has('CRON_SECRET')).toBe(true)
  })

  it("adds an app's configured credential names to the shared defaults", async () => {
    const { CLOUDFLARE_SECRET_KEYS } = await loadWithConfig(['APP_TOKEN'])
    expect(CLOUDFLARE_SECRET_KEYS.has('APP_TOKEN')).toBe(true)
    expect(CLOUDFLARE_SECRET_KEYS.has('SESSION_SECRET')).toBe(true)
  })

  it('routes a configured credential name to the secret store, not to plain vars', async () => {
    const { splitCloudflareEnv } = await loadWithConfig(['APP_TOKEN'])
    const { vars, secrets } = splitCloudflareEnv({ APP_TOKEN: 'token-value', SESSION_SECRET: 'secret-value', PLAIN: 'plain-value' })
    expect(secrets.APP_TOKEN).toBe('token-value')
    expect(vars.APP_TOKEN).toBeUndefined()
    expect(secrets.SESSION_SECRET).toBe('secret-value')
    expect(vars.PLAIN).toBe('plain-value')
  })

  it('ignores a malformed secretKeys value instead of failing the import', async () => {
    const { CLOUDFLARE_SECRET_KEYS } = await loadWithConfig('not-an-array')
    expect(CLOUDFLARE_SECRET_KEYS.has('SESSION_SECRET')).toBe(true)
    expect(CLOUDFLARE_SECRET_KEYS.has('not-an-array')).toBe(false)
  })
})
