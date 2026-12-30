// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ensureRemoteProject, ensureVercelLink, isProjectNotFoundOutput } from './vercel-link.mjs'

function pluginRoot(files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'vercel-link-'))
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, content)
  }
  return root
}

describe('isProjectNotFoundOutput', () => {
  it('recognizes not-found output only', () => {
    expect(isProjectNotFoundOutput('Error: 404 Not Found')).toBe(true)
    expect(isProjectNotFoundOutput('Project "demo" does not exist')).toBe(true)
    expect(isProjectNotFoundOutput('Error: Project not found')).toBe(true)
  })

  it('does not classify auth, rate-limit, or transport errors as not found', () => {
    expect(isProjectNotFoundOutput('Error: Unauthorized')).toBe(false)
    expect(isProjectNotFoundOutput('Error: project not found (unauthorized)')).toBe(false)
    expect(isProjectNotFoundOutput('Error: rate limit exceeded')).toBe(false)
    expect(isProjectNotFoundOutput('getaddrinfo ENOTFOUND api.vercel.com')).toBe(false)
  })
})

describe('ensureRemoteProject', () => {
  it('creates a project only when inspect reports not found', () => {
    const calls = []
    const log = vi.fn()
    const runCli = (args, options) => {
      calls.push({ args, options })
      if (args[1] === 'inspect') {
        return { status: 1, output: 'Error: Project "demo" does not exist' }
      }
      return { status: 0, output: '' }
    }
    ensureRemoteProject('demo', { runCli, log })
    expect(calls.map(call => call.args)).toEqual([
      ['projects', 'inspect', 'demo'],
      ['projects', 'add', 'demo'],
    ])
    expect(calls.map(call => call.options)).toEqual([{ capture: true }, { capture: true }])
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ action: 'vercel_project_create' }))
  })

  it('propagates non-not-found inspect failures without creating anything', () => {
    const calls = []
    const log = vi.fn()
    const runCli = args => {
      calls.push(args)
      return { status: 1, output: 'Error: Unauthorized' }
    }
    expect(() => ensureRemoteProject('demo', { runCli, log })).toThrow(/Failed to inspect Vercel project demo/)
    expect(calls).toEqual([['projects', 'inspect', 'demo']])
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ action: 'vercel_project_inspect_error' }))
  })

  it('logs the last CLI output line when project creation fails', () => {
    const events = []
    const runCli = args =>
      args[1] === 'inspect'
        ? { status: 1, output: 'Error: Project not found' }
        : { status: 1, output: 'Error: quota exceeded\n\n' }
    expect(() => ensureRemoteProject('demo', { runCli, log: event => events.push(event) })).toThrow(
      /Failed to create Vercel project demo \(exit 1\): Error: quota exceeded/,
    )
    expect(events).toContainEqual(
      expect.objectContaining({
        action: 'vercel_project_create_error',
        details: expect.objectContaining({
          project: 'demo',
          exit_code: 1,
          error: 'Error: quota exceeded',
          level: 'ERROR',
        }),
      }),
    )
  })

  it('falls back to the exit status when project creation prints nothing', () => {
    const events = []
    const runCli = args =>
      args[1] === 'inspect' ? { status: 1, output: 'Error: Project not found' } : { status: 2, output: '' }
    expect(() => ensureRemoteProject('demo', { runCli, log: event => events.push(event) })).toThrow(
      /Failed to create Vercel project demo \(exit 2\): vercel exited 2/,
    )
    expect(events).toContainEqual(
      expect.objectContaining({
        action: 'vercel_project_create_error',
        details: expect.objectContaining({ error: 'vercel exited 2' }),
      }),
    )
  })

  it('leaves an existing project untouched', () => {
    const calls = []
    const runCli = args => {
      calls.push(args)
      return { status: 0, output: '{}' }
    }
    ensureRemoteProject('demo', { runCli, log: vi.fn() })
    expect(calls).toEqual([['projects', 'inspect', 'demo']])
  })
})

describe('ensureVercelLink', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('aborts before linking when auth fails', async () => {
    const rootDir = pluginRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const runCli = vi.fn()
    await expect(
      ensureVercelLink('demo', {
        rootDir,
        runVercelCli: runCli,
        interactive: false,
        checkVercelAuth: () => {
          throw new Error('Vercel CLI is not authenticated.')
        },
        logEvent: vi.fn(),
      }),
    ).rejects.toThrow(/not authenticated/)
    expect(runCli).not.toHaveBeenCalled()
    expect(existsSync(join(rootDir, '.env.vercel'))).toBe(false)
  })

  it('links an unlinked checkout, creating the remote project when missing', async () => {
    const rootDir = pluginRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const events = []
    const calls = []
    const runCli = (args, options) => {
      calls.push({ args, options })
      if (args[1] === 'inspect') {
        return { status: 1, output: 'Error: Project not found' }
      }
      if (args[1] === 'add') {
        return { status: 0, output: '' }
      }
      if (args[0] === 'link') {
        mkdirSync(join(rootDir, '.vercel'), { recursive: true })
        writeFileSync(
          join(rootDir, '.vercel', 'project.json'),
          JSON.stringify({ projectName: 'demo', projectId: 'prj_1' }),
        )
        return { status: 0, output: '' }
      }
      return { status: 1, output: 'unexpected' }
    }
    await ensureVercelLink('demo', {
      rootDir,
      runVercelCli: runCli,
      interactive: false,
      checkVercelAuth: () => {},
      logEvent: event => events.push(event),
    })
    expect(readFileSync(join(rootDir, '.env.vercel'), 'utf8')).toContain('VERCEL_PROJECT=demo')
    expect(existsSync(join(rootDir, '.vercel', 'project.json'))).toBe(true)
    expect(calls).toEqual([
      { args: ['projects', 'inspect', 'demo'], options: { capture: true } },
      { args: ['projects', 'add', 'demo'], options: { capture: true } },
      { args: ['link', '--yes', '--project', 'demo'], options: { capture: true } },
    ])
    expect(events.map(event => event.action)).toEqual(['vercel_project_create', 'vercel_link'])
  })

  it('surfaces a link command failure instead of reporting success', async () => {
    const rootDir = pluginRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const events = []
    const calls = []
    const runCli = (args, options) => {
      calls.push({ args, options })
      if (args[1] === 'inspect') {
        return { status: 0, output: '{}' }
      }
      return { status: 1, output: 'link failed' }
    }
    await expect(
      ensureVercelLink('demo', {
        rootDir,
        runVercelCli: runCli,
        interactive: false,
        checkVercelAuth: () => {},
        logEvent: event => events.push(event),
      }),
    ).rejects.toThrow(/Failed to link Vercel project demo \(exit 1\): link failed/)
    expect(calls[calls.length - 1]).toEqual({
      args: ['link', '--yes', '--project', 'demo'],
      options: { capture: true },
    })
    expect(events).toContainEqual(
      expect.objectContaining({
        action: 'vercel_link_error',
        details: expect.objectContaining({
          project: 'demo',
          exit_code: 1,
          error: 'link failed',
          level: 'ERROR',
        }),
      }),
    )
  })

  it('falls back to the exit status when the link command prints nothing', async () => {
    const rootDir = pluginRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const events = []
    const calls = []
    const runCli = (args, options) => {
      calls.push({ args, options })
      return args[1] === 'inspect' ? { status: 0, output: '{}' } : { status: 3, output: '' }
    }
    await expect(
      ensureVercelLink('demo', {
        rootDir,
        runVercelCli: runCli,
        interactive: false,
        checkVercelAuth: () => {},
        logEvent: event => events.push(event),
      }),
    ).rejects.toThrow(/Failed to link Vercel project demo \(exit 3\): vercel exited 3/)
    expect(calls[calls.length - 1]).toEqual({
      args: ['link', '--yes', '--project', 'demo'],
      options: { capture: true },
    })
    expect(events).toContainEqual(
      expect.objectContaining({
        action: 'vercel_link_error',
        details: expect.objectContaining({
          project: 'demo',
          exit_code: 3,
          error: 'vercel exited 3',
          level: 'ERROR',
        }),
      }),
    )
  })

  it('refuses an env-only switch non-interactively', async () => {
    const rootDir = pluginRoot({
      '.vercel/project.json': JSON.stringify({ projectName: 'old', projectId: 'prj_1' }),
      '.env.vercel': 'VERCEL_PROJECT=new\n',
    })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const runCli = vi.fn()
    await expect(
      ensureVercelLink('', {
        rootDir,
        runVercelCli: runCli,
        interactive: false,
        checkVercelAuth: () => {},
        logEvent: vi.fn(),
      }),
    ).rejects.toThrow(/Refusing to switch the Vercel link/)
    expect(runCli).not.toHaveBeenCalled()
  })
})
