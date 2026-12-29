#!/usr/bin/env node
// Shared Cloudflare Workers helpers: the generated root Cloudflare config, the
// Cloudflare API calls (Workers, secrets, D1), the Workers.dev host resolution,
// and D1 provisioning. The generated config sits at the project root as
// `cloudflare.config.ts` so the Cloudflare Vite plugin and `cf deploy` both
// read it; the adapter writes Build Output Specification files under
// `.cloudflare/output/`.
//
// The fetch implementation is injectable so tests stay hermetic.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LOCAL_ONLY_ENV_KEYS } from '../env-file.mjs'
// Namespace import: `deploy.config.mjs` is app-owned, so an app whose copy
// predates the `secretKeys` export must still load; the set below then carries
// the shared defaults only.
import * as deployConfig from '../deploy.config.mjs'
import { logEvent } from '../log-event.mjs'
import { loadTargetEnv } from './target-env.mjs'

export const GENERATED_CLOUDFLARE_CONFIG = 'cloudflare.config.ts'
export const CF_API_BASE = 'https://api.cloudflare.com/client/v4'

// Static Worker settings: compatibility only. Bindings and vars are rendered
// from the target overlay, never hardcoded here. No entrypoint/assets: the
// adapter-cloudflare 10 Vite plugin supplies the Worker entrypoint and asset
// routing and writes the Build Output Specification consumed by `cf deploy`.
const CLOUDFLARE_STATIC_STANZA = {
  compatibilityDate: '2026-09-01',
  compatibilityFlags: ['nodejs_compat'],
}

// `npx cf` pays package resolution on every invocation; a PATH cf skips it.
// Resolved once per process (every caller is short-lived, so no staleness
// concern); falls back to npx when absent.
let resolvedCfBin = null
export function cfBin() {
  if (!resolvedCfBin) {
    const probe = spawnSync('command -v cf', { shell: true, encoding: 'utf8' })
    resolvedCfBin = probe.status === 0 && probe.stdout.trim() ? 'cf' : 'npx'
  }
  return resolvedCfBin
}

// Full argv for the resolved cf binary: `npx` needs the shim name prepended, a
// PATH `cf` does not. Shared so every spawn site agrees.
export function cfArgs(args, bin = cfBin()) {
  return bin === 'npx' ? ['cf', ...args] : args
}

const CF_TIMEOUT_MS = 30_000
const CF_RETRIES = 2
const CF_RETRY_DELAY_MS = 250
const CF_RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504])

function apiError(status, payload) {
  const errors = payload?.errors || []
  const detail = errors
    .map(error => error?.message)
    .filter(Boolean)
    .join('; ')
  const error = new Error(`Cloudflare API ${status}${detail ? `: ${detail}` : ''}`)
  // Callers distinguish a missing Worker (404) from auth/network failure, so
  // the HTTP status and Cloudflare error codes ride the thrown error.
  error.status = status
  error.codes = errors.map(entry => entry?.code).filter(code => code !== undefined)
  return error
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function cfRequest({
  path,
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
  token = process.env.CLOUDFLARE_API_TOKEN,
  method = 'GET',
  body,
  contentType = 'application/json',
  fetchImpl = globalThis.fetch,
  timeoutMs = CF_TIMEOUT_MS,
  retries = CF_RETRIES,
  retryDelayMs = CF_RETRY_DELAY_MS,
}) {
  if (!String(token || '').trim()) {
    throw new Error('CLOUDFLARE_API_TOKEN is empty: cannot manage the Workers deployment.')
  }
  if (!String(accountId || '').trim()) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID is empty: cannot manage the Workers deployment.')
  }
  const headers = { authorization: `Bearer ${token}` }
  if (body !== undefined) {
    headers['content-type'] = contentType
  }
  const url = `${CF_API_BASE}/accounts/${accountId}${path}`
  // Only idempotent reads retry: a POST (D1 create/query) or PATCH (secrets)
  // must never replay after an ambiguous failure.
  const canRetry = method === 'GET'
  for (let attempt = 0; ; attempt += 1) {
    let response
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : undefined,
      })
    } catch (error) {
      if (canRetry && attempt < retries) {
        await sleep(retryDelayMs * 2 ** attempt)
        continue
      }
      throw error
    }
    const payload = await response.json().catch(() => ({}))
    if (!response.ok || payload.success === false) {
      const error = apiError(response.status, payload)
      if (canRetry && attempt < retries && CF_RETRYABLE_STATUS.has(response.status)) {
        await sleep(retryDelayMs * 2 ** attempt)
        continue
      }
      throw error
    }
    return payload.result
  }
}

// Workers in the account. Doubles as the auth check: a bad token or account id
// fails here, before any deploy CLI runs.
export async function listWorkerScripts({ accountId, token, fetchImpl } = {}) {
  const result = await cfRequest({ path: '/workers/scripts', accountId, token, fetchImpl })
  return Array.isArray(result) ? result : []
}

// Account's workers.dev subdomain (`''` when the API is unavailable).
export async function fetchWorkersSubdomain({ accountId, token, fetchImpl } = {}) {
  const result = await cfRequest({ path: '/workers/subdomain', accountId, token, fetchImpl })
  return String(result?.subdomain || '').trim()
}

// Stable hostname for a Worker: `<worker>.<account-subdomain>.workers.dev`.
export function workersHost(project, subdomain) {
  const name = String(project || '').trim()
  const zone = String(subdomain || '').trim()
  if (!name || !zone) {
    return ''
  }
  return `${name}.${zone}.workers.dev`
}

// Name from the last generated config: fallback so a checkout that predates
// CLOUDFLARE_PROJECT keeps working. Shared by the env sync and the
// deploy/heartbeat flows so the fallback cannot drift.
export function generatedCloudflareProjectName(root = process.cwd()) {
  try {
    const content = readFileSync(join(root, GENERATED_CLOUDFLARE_CONFIG), 'utf8')
    return /name:\s*"([^"]+)"/.exec(content)?.[1] || ''
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      logEvent({
        action: 'cloudflare_config_read_warn',
        details: { root, error: error?.message || String(error), level: 'WARN' },
      })
    }
    return ''
  }
}

// Worker name: the `CLOUDFLARE_PROJECT` overlay key owns it (mirrors
// VERCEL_PROJECT for Vercel); a stale generated config is the fallback so a
// checkout that predates the key keeps working. `merged` is the unified target
// env (loadTargetEnv('cloudflare')); `generatedName` lets tests inject the file
// value without touching disk.
export function resolveCloudflareProjectName(merged = {}, generatedName = '') {
  const fromOverlay = String(merged?.CLOUDFLARE_PROJECT || '').trim()
  if (fromOverlay) {
    return fromOverlay
  }
  return String(generatedName || '').trim()
}

// Production app URL for the Cloudflare target: the Worker's Workers.dev host,
// with `APP_BASE_URL` as the fallback for a custom domain. Throws when neither
// resolves. `env` and `fetchImpl` are injectable so tests stay hermetic (the
// default reads the real target env).
export async function resolveCloudflareAppUrl({ root = process.cwd(), env, fetchImpl } = {}) {
  const merged = env ?? loadTargetEnv('cloudflare', root)
  const project = resolveCloudflareProjectName(merged, generatedCloudflareProjectName(root))
  if (!project) {
    throw new Error('Missing CLOUDFLARE_PROJECT in .env.cloudflare: set it to the Worker name.')
  }
  const subdomain = await fetchWorkersSubdomain({
    accountId: merged.CLOUDFLARE_ACCOUNT_ID,
    token: merged.CLOUDFLARE_API_TOKEN,
    fetchImpl,
  }).catch(error => {
    logEvent({ action: 'cloudflare_subdomain_warn', details: { error: error?.message || error, level: 'WARN' } })
    return ''
  })
  const host = workersHost(project, subdomain)
  if (host) {
    return `https://${host}`
  }
  const configured = String(merged.APP_BASE_URL || '').trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  throw new Error(
    `Could not resolve the Workers.dev host for ${project}: set a Workers Metadata Read token or APP_BASE_URL in .env.cloudflare.`,
  )
}

// Splits a file-env merge into the generator inputs: `project` from the
// overlay, `vars` (plain text bindings, forced CF_WORKERS/PROFILE applied at
// render), `secrets` (secret bindings only). Local-only keys never sync; empty
// values keep the remote value. Shared by sync-cloudflare-env.mjs and
// deploy.mjs (auth-step generation) so the split cannot drift.
// Credential key names uploaded as Worker secrets instead of a plaintext text
// binding. The defaults cover the shared surface; an app adds its own
// database/credential names through `secretKeys` in the ungated
// `deploy.config.json`, so a project-owned key never has to be hardcoded here.
export const CLOUDFLARE_SECRET_KEYS = new Set([
  'DATABASE_URL',
  'ADMIN_PASSWORD',
  'ADMIN_PASSWORD_HASH',
  'SESSION_SECRET',
  'CRON_SECRET',
  'CLOUDFLARE_SCAN_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'VERCEL_TOKEN',
  'VERCEL_ACCOUNTS',
  'VERCEL_ACCOUNT_NAME',
  'VERCEL_TEAM_ID',
  'VERCEL_TEAM_SLUG',
  ...(Array.isArray(deployConfig.secretKeys) ? deployConfig.secretKeys : []),
])

// Keys that must never exist on the Worker, whatever the app: a synced Neon URL
// silently wins over the D1 binding, and synced Vercel credentials would
// re-couple the Cloudflare target to Vercel. The env sync removes secrets; the
// deploy's config replaces plain vars.
export const CLOUDFLARE_FORBIDDEN_KEYS = new Set([
  'DATABASE_URL',
  'VERCEL_TOKEN',
  'VERCEL_ACCOUNTS',
  'VERCEL_ACCOUNT_NAME',
  'VERCEL_TEAM_ID',
  'VERCEL_TEAM_SLUG',
])

// Forbidden keys outside D1 mode: Vercel credentials must never exist on the
// Worker, but the Neon URL is the backend there. Derived by suffix so no
// per-app database key name lives in shared code.
export const NEON_MODE_FORBIDDEN_KEYS = new Set(
  [...CLOUDFLARE_FORBIDDEN_KEYS].filter(key => !key.endsWith('DATABASE_URL')),
)

// Isolation policy for the Cloudflare target, by backend: a D1-backed app must
// never carry the Neon URL (it silently wins over the D1 binding), so the full
// set applies; a Neon-backed app keeps DATABASE_URL in sync and forbids only
// Vercel credentials. Shared by the deploy flow and the env sync so both agree.
export function cloudflareForbiddenKeys(d1Mode) {
  return d1Mode ? CLOUDFLARE_FORBIDDEN_KEYS : NEON_MODE_FORBIDDEN_KEYS
}

export const CLOUDFLARE_LOCAL_ONLY_KEYS = LOCAL_ONLY_ENV_KEYS

export function splitCloudflareEnv(raw = {}, { forbidden = CLOUDFLARE_FORBIDDEN_KEYS } = {}) {
  const project = String(raw?.CLOUDFLARE_PROJECT || '').trim()
  const vars = {}
  const secrets = {}
  for (const [key, value] of Object.entries(raw)) {
    // Forbidden keys are neither vars nor secrets: a Neon URL or Vercel
    // credential left in the overlay must never be written to the Worker.
    // The set is injectable so Neon-backed apps (no D1) can forbid only
    // Vercel credentials; the default is the full isolation set.
    if (!value || CLOUDFLARE_LOCAL_ONLY_KEYS.has(key) || forbidden.has(key)) continue
    if (CLOUDFLARE_SECRET_KEYS.has(key)) {
      secrets[key] = value
    } else {
      vars[key] = value
    }
  }
  return { project, vars, secrets }
}

// Runtime vars forced into every Workers deploy, placed last so the overlay can
// never set a dev profile or hide the Cloudflare runtime flag. Single source of
// truth for the renderer and the env-var log. `CF_WORKERS=1` is also the
// build-time adapter switch in `vite.config.ts`, so one flag marks the target
// at both build and runtime.
export const FORCED_WORKER_VARS = { CF_WORKERS: '1', PROFILE: 'prod' }

// Desired text bindings for a Workers deploy: overlay vars with the forced
// build vars last. Callers pass the result to renderCloudflareConfig, so the
// deployed set and the rendered set cannot drift.
export function desiredWorkerVars(vars = {}) {
  return { ...vars, ...FORCED_WORKER_VARS }
}

// Renders the generated Cloudflare config: `name` from the overlay, the static
// Worker settings, and env bindings pruned to exactly `vars` (text), `secrets`
// (secret), plus the optional D1 binding. Local-only keys must already be
// excluded by the caller, and the forced build vars come from
// desiredWorkerVars. Pure (string in, string out) so tests assert it without
// disk.
export function renderCloudflareConfig({ project, vars = {}, secrets = [], d1 = null }) {
  const secretKeys = Array.isArray(secrets) ? secrets : Object.keys(secrets ?? {})
  const envLines = []
  for (const [key, value] of Object.entries(vars)) {
    envLines.push(`      ${JSON.stringify(key)}: bindings.text(${JSON.stringify(String(value))}),`)
  }
  for (const key of secretKeys) {
    envLines.push(`      ${JSON.stringify(key)}: bindings.secret(),`)
  }
  if (d1) {
    // The binding name is per-app (callers pass it explicitly); no default
    // lives in shared code. Fail closed on a partial descriptor rather than
    // rendering `id: undefined` into a config cf would push.
    for (const key of ['binding', 'databaseName', 'databaseId']) {
      if (!d1[key]) {
        throw new Error(`renderCloudflareConfig: d1.${key} is required.`)
      }
    }
    envLines.push(
      `      ${JSON.stringify(d1.binding)}: bindings.d1({ id: ${JSON.stringify(d1.databaseId)}, name: ${JSON.stringify(d1.databaseName)} }),`,
    )
  }
  const lines = [
    '// Generated by scripts/sync-cloudflare-env.mjs and scripts/deploy.mjs; do not edit.',
    "import { bindings, defineConfig } from 'cf/config'",
    '',
    'export default defineConfig({',
    '  worker: {',
    `    name: ${JSON.stringify(project)},`,
    `    compatibilityDate: ${JSON.stringify(CLOUDFLARE_STATIC_STANZA.compatibilityDate)},`,
    `    compatibilityFlags: [${CLOUDFLARE_STATIC_STANZA.compatibilityFlags.map(flag => JSON.stringify(flag)).join(', ')}],`,
    '    env: {',
    ...envLines,
    '    },',
    '  },',
    '})',
  ]
  return `${lines.join('\n')}\n`
}

// D1 database name for the target overlay: CLOUDFLARE_D1_DATABASE, or '' when
// unset (callers fail loudly or apply their own default; shared code owns no
// per-app database name).
export function resolveD1DatabaseName(merged = {}) {
  return String(merged?.CLOUDFLARE_D1_DATABASE || '').trim()
}

// D1 database id from a list response or JSON string; '' when absent. Field
// names vary across Cloudflare responses (uuid vs database_id vs id), so accept
// all three.
export function findD1DatabaseId(listOutput, name) {
  const parsed = (() => {
    if (Array.isArray(listOutput)) return listOutput
    if (typeof listOutput === 'string') {
      try {
        const value = JSON.parse(listOutput)
        return Array.isArray(value) ? value : []
      } catch {
        return []
      }
    }
    if (listOutput && typeof listOutput === 'object') return [listOutput]
    return []
  })()
  const entry = parsed.find(db => String(db?.name || '').trim() === name)
  return entry ? String(entry.uuid || entry.database_id || entry.id || '').trim() : ''
}

// D1 databases in the account, optionally filtered by name.
export async function listD1Databases({
  name = '',
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
  token = process.env.CLOUDFLARE_API_TOKEN,
  fetchImpl = globalThis.fetch,
} = {}) {
  const path = name ? `/d1/database?name=${encodeURIComponent(name)}` : '/d1/database'
  const result = await cfRequest({ path, accountId, token, fetchImpl })
  return Array.isArray(result) ? result : []
}

// Idempotent D1 provisioning: list, create when missing, re-list for the id.
export async function ensureD1Database(
  name,
  {
    accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
    token = process.env.CLOUDFLARE_API_TOKEN,
    fetchImpl = globalThis.fetch,
  } = {},
) {
  const listed = await listD1Databases({ name, accountId, token, fetchImpl })
  const existing = findD1DatabaseId(listed, name)
  if (existing) {
    return { status: 'exists', databaseId: existing }
  }
  console.log(`-> Creating Cloudflare D1 database ${name}...`)
  const created = await cfRequest({
    path: '/d1/database',
    method: 'POST',
    body: { name },
    accountId,
    token,
    fetchImpl,
  })
  const createdId = findD1DatabaseId(created, name)
  if (createdId) {
    return { status: 'created', databaseId: createdId }
  }
  const relisted = await listD1Databases({ name, accountId, token, fetchImpl })
  const id = findD1DatabaseId(relisted, name)
  if (!id) {
    throw new Error(`Created D1 database ${name} but could not resolve its id; run \`cf d1 list\` and retry.`)
  }
  return { status: 'created', databaseId: id }
}

// Execute one or more semicolon-separated SQL statements against a D1 database.
export async function queryD1Database(
  databaseId,
  sql,
  {
    accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
    token = process.env.CLOUDFLARE_API_TOKEN,
    fetchImpl = globalThis.fetch,
  } = {},
) {
  return cfRequest({
    path: `/d1/database/${encodeURIComponent(databaseId)}/query`,
    method: 'POST',
    body: { sql },
    accountId,
    token,
    fetchImpl,
  })
}
