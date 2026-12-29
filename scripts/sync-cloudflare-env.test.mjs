// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { secretRemovalEvents } from './sync-cloudflare-env.mjs'

describe('secretRemovalEvents', () => {
  it('emits planned events without removed/pruned naming under dry-run', () => {
    const events = secretRemovalEvents({
      dryRun: true,
      forbidden: ['DATABASE_URL'],
      unmanaged: ['OLD_SECRET'],
      prune: true,
    })
    expect(events).toEqual([
      { action: 'cloudflare_env_forbidden_remove_planned', details: { key: 'DATABASE_URL' } },
      { action: 'cloudflare_env_prune_planned', details: { key: 'OLD_SECRET' } },
    ])
    expect(events.map(event => event.action)).not.toContain('cloudflare_env_forbidden_removed')
    expect(events.map(event => event.action)).not.toContain('cloudflare_env_pruned')
  })

  it('emits removed/pruned confirmations for a real sync', () => {
    expect(
      secretRemovalEvents({
        dryRun: false,
        forbidden: ['DATABASE_URL'],
        unmanaged: ['OLD_SECRET'],
        prune: true,
      }),
    ).toEqual([
      { action: 'cloudflare_env_forbidden_removed', details: { key: 'DATABASE_URL' } },
      { action: 'cloudflare_env_pruned', details: { key: 'OLD_SECRET' } },
    ])
  })

  it('does not plan unmanaged deletions without --prune', () => {
    expect(
      secretRemovalEvents({
        dryRun: true,
        forbidden: [],
        unmanaged: ['OLD_SECRET'],
        prune: false,
      }),
    ).toEqual([])
  })
})
