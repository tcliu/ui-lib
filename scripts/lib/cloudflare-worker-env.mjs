#!/usr/bin/env node
// Worker secret state through the Cloudflare API: list the deployed secret
// names, then diff them against the desired set. Secret values are write-only,
// so only existence can be compared (that is why `--secrets=always` stays the
// default). Plain text bindings need no remote read: `cf deploy` replaces all
// vars with the generated cloudflare.config.ts, so omitting a key deletes it.
//
// The fetch implementation is injectable so unit tests never touch the network.
import { cfRequest } from './cloudflare.mjs'

// Parses a secret-list payload (array or JSON string); null when the value is
// not an array (the caller treats that as "remote state unavailable").
export function parseWorkerSecretList(value) {
  try {
    const parsed = Array.isArray(value) ? value : JSON.parse(String(value || ''))
    if (!Array.isArray(parsed)) {
      return null
    }
    return parsed.map(entry => String(entry?.name || '').trim()).filter(Boolean)
  } catch {
    return null
  }
}

// A Worker that was never deployed is a 404 (or Cloudflare's script-not-found
// code); every other failure is a real error the caller must fail closed on.
export function isMissingWorkerError(error) {
  return error?.status === 404 || (Array.isArray(error?.codes) && error.codes.includes(10007))
}

// Deployed secret names for `worker`, or null only when the Worker is missing
// (first deploy). Auth, network, and API errors throw so callers fail closed
// instead of mistaking a failed read for an empty Worker.
export async function readWorkerSecretNames({
  worker,
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
  token = process.env.CLOUDFLARE_API_TOKEN,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!worker) return null
  try {
    const result = await cfRequest({
      path: `/workers/scripts/${encodeURIComponent(worker)}/secrets`,
      accountId,
      token,
      fetchImpl,
    })
    return parseWorkerSecretList(result)
  } catch (error) {
    if (isMissingWorkerError(error)) {
      return null
    }
    throw error
  }
}

// Create/update `secrets` and delete `deleteNames` in one merge-patch request.
// Returns false when there is nothing to change.
export async function bulkEditWorkerSecrets({
  worker,
  secrets = {},
  deleteNames = [],
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
  token = process.env.CLOUDFLARE_API_TOKEN,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!worker) {
    throw new Error('bulkEditWorkerSecrets: worker is required.')
  }
  const entries = {}
  for (const [key, value] of Object.entries(secrets)) {
    entries[key] = { name: key, text: String(value), type: 'secret_text' }
  }
  for (const key of deleteNames) {
    entries[key] = null
  }
  if (Object.keys(entries).length === 0) {
    return false
  }
  await cfRequest({
    path: `/workers/scripts/${encodeURIComponent(worker)}/secrets-bulk`,
    method: 'PATCH',
    body: { secrets: entries },
    contentType: 'application/merge-patch+json',
    accountId,
    token,
    fetchImpl,
  })
  return true
}

// Secret drift by name only.
export function diffDesiredSecrets(desiredSecrets = {}, presentNames = []) {
  const present = new Set(presentNames)
  const missing = []
  const existing = []
  for (const key of Object.keys(desiredSecrets)) {
    if (present.has(key)) {
      existing.push(key)
    } else {
      missing.push(key)
    }
  }
  return { missing, present: existing }
}

// Deployed secret names absent from the desired universe. Prune candidates;
// the caller decides whether to delete them (opt-in, like the Vercel sync).
export function findOrphanSecrets(presentNames = [], desiredKeys = []) {
  const wanted = new Set(desiredKeys)
  return presentNames.filter(name => !wanted.has(name))
}
