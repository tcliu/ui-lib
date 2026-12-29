import { afterEach, describe, expect, it, vi } from 'vitest'

import { cloudflareTarget, renderCloudflareTargetConfig, runCloudflareFlow } from './cloudflare.mjs'

describe('renderCloudflareTargetConfig', () => {
  const raw = {
    CLOUDFLARE_PROJECT: 'demo',
    DATABASE_URL: 'postgres://example',
    ADMIN_PASSWORD: 'secret-password',
    VERCEL_TOKEN: 'vercel-token',
  }

  it('keeps DATABASE_URL as a Neon-backed secret binding', () => {
    const config = renderCloudflareTargetConfig({ project: 'demo', raw, d1Mode: false })
    expect(config).toContain('"DATABASE_URL": bindings.secret(),')
    expect(config).toContain('"ADMIN_PASSWORD": bindings.secret(),')
    expect(config).not.toContain('VERCEL_TOKEN')
    expect(config).not.toContain('postgres://example')
  })

  it('drops DATABASE_URL and renders the D1 binding in D1 mode', () => {
    const config = renderCloudflareTargetConfig({
      project: 'demo',
      raw,
      d1Mode: true,
      d1: { binding: 'DB', databaseName: 'demo-d1', databaseId: 'db-id' },
    })
    expect(config).not.toContain('DATABASE_URL')
    expect(config).toContain('"ADMIN_PASSWORD": bindings.secret(),')
    expect(config).toContain('"DB": bindings.d1({ id: "db-id", name: "demo-d1" }),')
  })
})

function flowDeps(overrides = {}) {
  return {
    ensureGeneratedConfig: () => {},
    ensureCloudflareAccess: async () => {},
    cloudflareProjectName: () => 'demo',
    resolveDeployHost: async () => 'demo.team.workers.dev',
    assertCloudflareIsolation: async () => {},
    pushSecrets: () => ({}),
    runCloudflareBuild: () => {},
    runCloudflareDeploy: () => 'https://demo.team.workers.dev',
    verifyCloudflareSecrets: async () => {},
    runScript: () => {},
    ...overrides,
  }
}

describe('runCloudflareFlow', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('completes a deploy and returns the production app URL', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const deploy = vi.fn(() => 'https://demo.team.workers.dev')
    const url = await runCloudflareFlow(
      { syncEnv: 'no', applySchema: 'no', backend: 'neon', heartbeat: 'skip' },
      flowDeps({ runCloudflareDeploy: deploy }),
    )
    expect(url).toBe('https://demo.team.workers.dev')
    expect(deploy).toHaveBeenCalledTimes(1)
  })

  it('aborts on a build failure before deploying', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const deploy = vi.fn()
    await expect(
      runCloudflareFlow(
        { syncEnv: 'no', applySchema: 'no', backend: 'neon', heartbeat: 'skip' },
        flowDeps({
          runCloudflareBuild: () => {
            throw new Error('build broke')
          },
          runCloudflareDeploy: deploy,
        }),
      ),
    ).rejects.toThrow(/build broke/)
    expect(deploy).not.toHaveBeenCalled()
  })

  it('aborts before build when the isolation gate fails', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const build = vi.fn()
    await expect(
      runCloudflareFlow(
        { syncEnv: 'no', applySchema: 'no', backend: 'neon', heartbeat: 'skip' },
        flowDeps({
          assertCloudflareIsolation: async () => {
            throw new Error('forbidden secret survives')
          },
          runCloudflareBuild: build,
        }),
      ),
    ).rejects.toThrow(/forbidden secret survives/)
    expect(build).not.toHaveBeenCalled()
  })
})

describe('cloudflare D1 schema step', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function schemaStep(ctx) {
    return cloudflareTarget.steps({ state: { appUrl: '', deploymentUrl: '', productionHost: '', d1: null }, ...ctx })
      .find(step => step.name === 'schema')
  }

  it('throws an explicit error when D1 provisioning did not resolve a database', () => {
    const runScript = vi.fn()
    const step = schemaStep({ backend: 'd1', applySchema: 'yes', d1: null, deps: { runScript } })
    expect(() => step.run()).toThrow(/did not produce a database binding/)
    expect(runScript).not.toHaveBeenCalled()
  })

  it('passes the provisioned database name to the D1 schema script', () => {
    const runScript = vi.fn()
    const step = schemaStep({
      backend: 'd1',
      applySchema: 'yes',
      state: { d1: { databaseName: 'demo-d1' } },
      deps: { runScript },
    })
    step.run()
    expect(runScript).toHaveBeenCalledWith(
      'apply-d1-schema.mjs',
      expect.objectContaining({ CLOUDFLARE_D1_DATABASE: 'demo-d1' }),
    )
  })
})
