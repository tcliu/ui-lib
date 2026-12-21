import { describe, expect, it } from 'vitest'

import { renderCloudflareTargetConfig } from './cloudflare.mjs'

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
