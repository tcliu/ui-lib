// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runVercelFlow } from './vercel.mjs'

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'vercel-target-'))
  mkdirSync(join(root, '.vercel'))
  writeFileSync(
    join(root, '.vercel', 'project.json'),
    JSON.stringify({ projectId: 'prj_1', orgId: 'team_1', projectName: 'demo' }),
  )
  return root
}

function baseDeps(rootDir, overrides = {}) {
  return {
    rootDir,
    spawnSync: () => ({ status: 0, stdout: 'abc123\n' }),
    checkVercelAuth: () => {},
    configuredBaseUrl: () => 'https://app.example.com',
    syncProjectDomains: async () => {},
    runDeployWithRetry: async () => JSON.stringify({ url: 'https://demo.vercel.app', id: 'dpl_abc' }),
    waitForReadyDeployment: async () => {},
    runScript: () => {},
    ...overrides,
  }
}

function loggedActions(log) {
  return log.mock.calls.map(call => String(call[0])).join('\n')
}

describe('runVercelFlow', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs the flow and returns the live URL without emitting duplicate deploy_end/deploy_error', async () => {
    const rootDir = fixtureRoot()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const domains = vi.fn(async () => {})
    const url = await runVercelFlow(
      { profile: 'prod', syncEnv: 'no', applySchema: 'no', heartbeat: 'skip' },
      baseDeps(rootDir, { syncProjectDomains: domains }),
    )
    expect(url).toBe('https://app.example.com')
    expect(domains).toHaveBeenCalledTimes(1)
    const actions = loggedActions(log)
    expect(actions).toMatch(/action=deploy_version/)
    expect(actions).not.toMatch(/action=deploy_end/)
    expect(actions).not.toMatch(/action=deploy_error/)
  })

  it('propagates a deploy failure and leaves deploy_error to the orchestrator', async () => {
    const rootDir = fixtureRoot()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      runVercelFlow(
        { profile: 'prod', syncEnv: 'no', applySchema: 'no', heartbeat: 'skip' },
        baseDeps(rootDir, {
          runDeployWithRetry: async () => {
            throw new Error('deploy exploded')
          },
        }),
      ),
    ).rejects.toThrow(/deploy exploded/)
    const actions = loggedActions(log)
    expect(actions).toMatch(/action=deploy_version/)
    expect(actions).not.toMatch(/action=deploy_error/)
    expect(actions).not.toMatch(/action=deploy_end/)
  })

  it('aborts before deploy when auth fails', async () => {
    const rootDir = fixtureRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const runDeploy = vi.fn()
    await expect(
      runVercelFlow(
        { profile: 'prod', syncEnv: 'no', applySchema: 'no', heartbeat: 'skip' },
        baseDeps(rootDir, {
          checkVercelAuth: () => {
            throw new Error('not authenticated')
          },
          runDeployWithRetry: runDeploy,
        }),
      ),
    ).rejects.toThrow(/not authenticated/)
    expect(runDeploy).not.toHaveBeenCalled()
  })

  it('skips the domains reconciler when APP_BASE_URL is unset and falls back to the deployment URL', async () => {
    const rootDir = fixtureRoot()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const domains = vi.fn(async () => {})
    const url = await runVercelFlow(
      { profile: 'prod', syncEnv: 'no', applySchema: 'no', heartbeat: 'skip' },
      baseDeps(rootDir, { configuredBaseUrl: () => '', syncProjectDomains: domains }),
    )
    expect(domains).not.toHaveBeenCalled()
    expect(url).toBe('https://demo.vercel.app')
    expect(warn).toHaveBeenCalled()
  })
})
