import { describe, expect, it } from 'vitest'

import {
  bulkEditWorkerSecrets,
  diffDesiredSecrets,
  findOrphanSecrets,
  parseWorkerSecretList,
  readWorkerSecretNames,
} from './cloudflare-worker-env.mjs'

describe('parseWorkerSecretList', () => {
  it('returns the names from a secret-list payload', () => {
    expect(parseWorkerSecretList('[{"name":"A","type":"secret_text"},{"name":"B"}]')).toEqual(['A', 'B'])
    expect(parseWorkerSecretList([{ name: 'A' }, { name: 'B' }])).toEqual(['A', 'B'])
  })

  it('returns null for non-JSON or non-array output', () => {
    expect(parseWorkerSecretList('not json')).toBeNull()
    expect(parseWorkerSecretList('{"name":"A"}')).toBeNull()
    expect(parseWorkerSecretList('')).toBeNull()
  })

  it('drops entries without a name', () => {
    expect(parseWorkerSecretList('[{"name":"A"},{"type":"secret_text"}]')).toEqual(['A'])
  })
})

describe('readWorkerSecretNames', () => {
  const creds = { accountId: 'acct', token: 'tok' }

  it('reads names through the injected fetch', async () => {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push({ url, headers: init.headers })
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, result: [{ name: 'SESSION_SECRET' }] }),
      }
    }
    expect(
      await readWorkerSecretNames({ worker: 'sample-app', ...creds, fetchImpl }),
    ).toEqual(['SESSION_SECRET'])
    expect(calls[0].url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/sample-app/secrets',
    )
    expect(calls[0].headers.authorization).toBe('Bearer tok')
  })

  it('returns null when the Worker is not deployed yet', async () => {
    const fetchImpl = async () => ({
      ok: false,
      status: 404,
      json: async () => ({ success: false, errors: [{ message: 'not found' }] }),
    })
    expect(await readWorkerSecretNames({ worker: 'missing', ...creds, fetchImpl })).toBeNull()
  })

  it('throws on auth and server failures instead of treating them as a missing Worker', async () => {
    for (const status of [401, 500]) {
      const fetchImpl = async () => ({
        ok: false,
        status,
        json: async () => ({ success: false, errors: [{ message: 'failure' }] }),
      })
      await expect(readWorkerSecretNames({ worker: 'sample-app', ...creds, fetchImpl })).rejects.toThrow(
        `Cloudflare API ${status}: failure`,
      )
    }
  })

  it('retries the idempotent secret read boundedly, then throws on a network failure', async () => {
    let calls = 0
    const fetchImpl = async () => {
      calls += 1
      throw new Error('offline')
    }
    await expect(readWorkerSecretNames({ worker: 'sample-app', ...creds, fetchImpl })).rejects.toThrow('offline')
    expect(calls).toBe(3)
  })
})

describe('bulkEditWorkerSecrets', () => {
  const creds = { accountId: 'acct', token: 'tok' }

  it('sends create/update and delete entries in one merge-patch request', async () => {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push({ url, method: init.method, headers: init.headers, body: init.body })
      return { ok: true, status: 200, json: async () => ({ success: true, result: {} }) }
    }
    expect(
      await bulkEditWorkerSecrets({
        worker: 'sample-app',
        secrets: { A: 'alpha' },
        deleteNames: ['OLD'],
        ...creds,
        fetchImpl,
      }),
    ).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/sample-app/secrets-bulk',
    )
    expect(calls[0].method).toBe('PATCH')
    expect(calls[0].headers['content-type']).toBe('application/merge-patch+json')
    expect(JSON.parse(calls[0].body)).toEqual({
      secrets: {
        A: { name: 'A', text: 'alpha', type: 'secret_text' },
        OLD: null,
      },
    })
  })

  it('skips the request when there is nothing to change', async () => {
    const fetchImpl = async () => {
      throw new Error('no request expected')
    }
    expect(await bulkEditWorkerSecrets({ worker: 'sample-app', ...creds, fetchImpl })).toBe(false)
  })
})

describe('diffDesiredSecrets', () => {
  it('separates missing from present names', () => {
    expect(diffDesiredSecrets({ A: 'a', B: 'b' }, ['B', 'C'])).toEqual({ missing: ['A'], present: ['B'] })
  })
})

describe('findOrphanSecrets', () => {
  it('lists deployed secrets outside the desired universe', () => {
    expect(findOrphanSecrets(['A', 'OLD'], ['A', 'B', 'C'])).toEqual(['OLD'])
  })
})
