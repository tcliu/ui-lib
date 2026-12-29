// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { assembleSteps, pluginSteps } from './core.mjs'
import { heartbeatPlugin } from './plugins/heartbeat.mjs'
import { resolvePlugins } from './registry.mjs'
import { cloudflareTarget } from './targets/cloudflare.mjs'
import { runVercelDomains, vercelTarget } from './targets/vercel.mjs'

// The assembled sequence is the contract: it must match the historical
// hard-coded step order so the plugin pipeline stays behavior-preserving.
const EXPECTED_CF = ['auth', 'env-sync', 'isolation', 'd1', 'schema', 'build', 'deploy']
const EXPECTED_CF_NO_SYNC = ['auth', 'isolation', 'd1', 'schema', 'build', 'deploy']
const EXPECTED_VERCEL = ['auth', 'env-sync', 'schema', 'domains', 'deploy', 'ready']
const EXPECTED_VERCEL_NO_SYNC = ['auth', 'schema', 'domains', 'deploy', 'ready']

function cfCtx(overrides = {}) {
  return {
    target: cloudflareTarget,
    syncEnv: 'no',
    applySchema: 'no',
    backend: 'neon',
    heartbeat: 'skip',
    state: { appUrl: '', deploymentUrl: '', productionHost: '', d1: null },
    ...overrides,
  }
}

function vercelCtx(overrides = {}) {
  return {
    target: vercelTarget,
    profile: 'prod',
    syncEnv: 'no',
    applySchema: 'no',
    heartbeat: 'skip',
    state: { appVersion: 'abc', deploymentUrl: '' },
    ...overrides,
  }
}

function stepNames(target, ctx, pluginNames) {
  return assembleSteps(target.slots, [...target.steps(ctx), ...pluginSteps(resolvePlugins(pluginNames), ctx)]).map(
    step => step.name,
  )
}

describe('cloudflare pipeline', () => {
  it('orders the intrinsic steps with env-sync in the env slot', () => {
    expect(stepNames(cloudflareTarget, cfCtx({ syncEnv: 'yes' }), ['env-sync'])).toEqual(EXPECTED_CF)
  })

  it('omits env-sync when the plugin is not selected', () => {
    expect(stepNames(cloudflareTarget, cfCtx(), [])).toEqual(EXPECTED_CF_NO_SYNC)
  })
})

describe('vercel pipeline', () => {
  it('orders the intrinsic steps with env-sync in the env slot', () => {
    expect(stepNames(vercelTarget, vercelCtx({ syncEnv: 'yes' }), ['env-sync'])).toEqual(EXPECTED_VERCEL)
  })

  it('omits env-sync when the plugin is not selected', () => {
    expect(stepNames(vercelTarget, vercelCtx(), [])).toEqual(EXPECTED_VERCEL_NO_SYNC)
  })

  it('places the link step before auth when the plugin is selected', () => {
    expect(stepNames(vercelTarget, vercelCtx({ syncEnv: 'yes' }), ['env-sync', 'vercel-link'])).toEqual([
      'link',
      'auth',
      'env-sync',
      'schema',
      'domains',
      'deploy',
      'ready',
    ])
  })

  it('inserts the protection step after auth when configured', () => {
    expect(
      stepNames(vercelTarget, vercelCtx({ syncEnv: 'yes', vercelProtection: 'preview' }), ['env-sync']),
    ).toEqual(['auth', 'protection', 'env-sync', 'schema', 'domains', 'deploy', 'ready'])
  })

  it('rejects an unknown protection mode', () => {
    expect(() => stepNames(vercelTarget, vercelCtx({ vercelProtection: 'sometimes' }), [])).toThrow(
      /vercelProtection must be/,
    )
  })
})

describe('vercel domain step', () => {
  it('skips with a warning when APP_BASE_URL is unset', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const sync = vi.fn()
    try {
      expect(runVercelDomains({ configuredBaseUrl: () => '', syncDomains: sync })).toBeUndefined()
      expect(sync).not.toHaveBeenCalled()
      expect(warn.mock.calls.map(call => String(call[0])).join('\n')).toContain('APP_BASE_URL')
      expect(log.mock.calls.map(call => String(call[0])).join('\n')).toMatch(/action=vercel_domain_skip/)
    } finally {
      warn.mockRestore()
      log.mockRestore()
    }
  })

  it('hands the async reconciler to runSteps so its promise is not dropped', async () => {
    const sync = vi.fn(async () => undefined)
    const domains = vercelTarget
      .steps(vercelCtx({ deps: { configuredBaseUrl: () => 'https://app.example', syncProjectDomains: sync } }))
      .find(step => step.name === 'domains')
    await expect(Promise.resolve(domains.run())).resolves.toBeUndefined()
    expect(sync).toHaveBeenCalledTimes(1)
  })
})

describe('plugin selection', () => {
  it('rejects an unknown plugin name', () => {
    expect(() => resolvePlugins(['nope'])).toThrow(/Unknown deploy plugin/)
  })

  it('drops steps from a disabled plugin', () => {
    const gated = { name: 'gated', enabled: () => false, steps: () => [{ name: 'gated', phase: 'schema', run: () => {} }] }
    expect(pluginSteps([gated], cfCtx())).toEqual([])
  })
})

describe('heartbeat placement', () => {
  it('sits before build on Cloudflare and after domains on Vercel', () => {
    const cf = cfCtx({ syncEnv: 'yes' })
    const cfNames = assembleSteps(cloudflareTarget.slots, [
      ...cloudflareTarget.steps(cf),
      ...pluginSteps(resolvePlugins(['env-sync']), cf),
      ...heartbeatPlugin.steps(cf),
    ]).map(step => step.name)
    expect(cfNames).toEqual(['auth', 'env-sync', 'isolation', 'd1', 'schema', 'heartbeat', 'build', 'deploy'])

    const vercel = vercelCtx({ syncEnv: 'yes' })
    const vercelNames = assembleSteps(vercelTarget.slots, [
      ...vercelTarget.steps(vercel),
      ...pluginSteps(resolvePlugins(['env-sync']), vercel),
      ...heartbeatPlugin.steps(vercel),
    ]).map(step => step.name)
    expect(vercelNames).toEqual(['auth', 'env-sync', 'schema', 'domains', 'heartbeat', 'deploy', 'ready'])
  })
})
