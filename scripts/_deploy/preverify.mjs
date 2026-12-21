#!/usr/bin/env node
// _deploy/preverify.mjs — the pre-deploy gate that runs before any remote
// mutation (env sync, schema apply, upload): every lockfile dependency must
// resolve from a public registry, the production build must succeed locally,
// and the target's configured database must answer a trivial query. A failure
// here aborts the deploy while the remote state is still untouched, so a broken
// checkout never becomes a failed remote build or a live app pointed at an
// unreachable database.
//
// The Cloudflare target skips the duplicate build check: its pipeline builds
// locally before `cf deploy`, so a build failure already stops the flow before
// any upload.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'

import { errorMessage, logEvent } from '../log-event.mjs'
import { createDbPool, getDatabaseURL } from '../db-config.mjs'
import { loadTargetEnv, loadTargetFileEnv, loadTargetOperatorEnv } from '../lib/target-env.mjs'
import { findD1DatabaseId, listD1Databases, queryD1Database, resolveD1DatabaseName } from '../lib/cloudflare.mjs'
import { ROOT_DIR } from './core.mjs'
import { resolveDeployBackend } from './backend.mjs'

// Lockfiles npm installs from, newest source first (shrinkwrap wins).
const LOCKFILES = ['npm-shrinkwrap.json', 'package-lock.json']
const DB_PROBE_TIMEOUT_MS = 15_000

// A resolved URL no remote builder can reach: loopback, an RFC 1918 address, a
// `.localhost` alias, or the IPv6 loopback. `file:` tarballs stay out of scope
// because the repo itself carries them.
export function isLocalRegistryUrl(resolved) {
  let url
  try {
    url = new URL(String(resolved ?? ''))
  } catch {
    return false
  }
  if (url.protocol === 'file:') return false
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host) return false
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::1' || host === '0.0.0.0') return true
  if (/^127\./.test(host)) return true
  if (/^10\./.test(host)) return true
  if (/^192\.168\./.test(host)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true
  return false
}

// Every `resolved` tarball URL in a lockfile, from the v2/v3 `packages` map or
// the v1 nested `dependencies` tree. Workspace links carry no tarball and are
// skipped.
export function collectLockEntries(lock) {
  const entries = []
  if (lock && typeof lock.packages === 'object' && lock.packages) {
    for (const [path, pkg] of Object.entries(lock.packages)) {
      if (!pkg || pkg.link || !pkg.resolved) continue
      entries.push({
        name: pkg.name || path.replace(/^.*node_modules\//, ''),
        version: pkg.version || '',
        resolved: pkg.resolved,
      })
    }
    return entries
  }
  const walk = dependencies => {
    for (const [name, dependency] of Object.entries(dependencies || {})) {
      if (dependency && dependency.resolved) {
        entries.push({ name, version: dependency.version || '', resolved: dependency.resolved })
      }
      if (dependency && dependency.dependencies) walk(dependency.dependencies)
    }
  }
  walk(lock?.dependencies)
  return entries
}

// Every `.npmrc` registry line (`registry=` or `@scope:registry=`) so a local
// scoped registry cannot hide behind a public default registry.
export function configuredRegistries(root = ROOT_DIR) {
  const registries = []
  try {
    const text = readFileSync(join(root, '.npmrc'), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*(?:@[^:=\s]+:)?registry\s*=\s*(.+?)\s*$/.exec(line)
      if (match) registries.push(match[1])
    }
  } catch {
    // No .npmrc: the lockfile is the only source.
  }
  return registries
}

// Strip credentials and query/hash tokens before a URL enters a log or error.
export function redactRegistryUrl(value) {
  try {
    const url = new URL(String(value ?? ''))
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return String(value ?? '')
      .replace(/\/\/[^/@\s]*@/, '//')
      .replace(/[?#].*$/, '')
  }
}

// Static lockfile findings; empty means every dependency resolves from a
// reachable public registry. Never logs or throws so tests can inspect it.
export function lockfileIssues(root = ROOT_DIR) {
  const issues = []
  const file = LOCKFILES.map(name => join(root, name)).find(existsSync)
  if (file) {
    let lock
    try {
      lock = JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      issues.push({ reason: `${basename(file)} is unreadable: ${errorMessage(error)}` })
    }
    if (lock) {
      for (const entry of collectLockEntries(lock)) {
        if (isLocalRegistryUrl(entry.resolved)) {
          issues.push({
            package: entry.name,
            version: entry.version,
            url: redactRegistryUrl(entry.resolved),
            reason: 'resolves from a local/private registry',
          })
        }
      }
    }
  }
  for (const registry of configuredRegistries(root)) {
    if (isLocalRegistryUrl(registry)) {
      issues.push({
        reason: '.npmrc registry points at a local/private host',
        url: redactRegistryUrl(registry),
      })
    }
  }
  return issues
}

function describeIssue(issue) {
  const subject = issue.package ? `${issue.package}@${issue.version} ` : ''
  return `${subject}${issue.url || ''} (${issue.reason})`
}

export function runLockfileCheck(root = ROOT_DIR) {
  const issues = lockfileIssues(root)
  if (issues.length === 0) {
    console.log('-> Preverify: lockfile resolves every dependency from a public registry.')
    return
  }
  throw new Error(
    `Preverify: ${issues.length} lockfile entr${issues.length === 1 ? 'y' : 'ies'} cannot install remotely: ` +
      `${issues.map(describeIssue).join('; ')}. ` +
      'Regenerate package-lock.json against the public registry and retry — no deploy has run.',
  )
}

// The local production build the remote builder would run. Vercel builds on its
// own machines, so this is where a broken checkout fails instead of turning into
// a failed deployment and an error email.
export function runBuildCheck({ root = ROOT_DIR, env = {}, spawn = spawnSync } = {}) {
  console.log('-> Preverify: local production build...')
  const result = spawn('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })
  if ((result?.status ?? 1) !== 0) {
    throw new Error(
      `Preverify: local production build failed (exit ${result?.status ?? 1}). ` +
        'Fix the build before deploying — no deploy has run.',
    )
  }
}

function withTimeout(promise, timeoutMs) {
  if (!timeoutMs || timeoutMs <= 0) return promise
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs}ms`)), timeoutMs)
    promise.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

// Neon surfaces transport failures as DOM-style events instead of Errors, so a
// caught rejection can still print as an unreadable object. Normalize it.
function toProbeError(error) {
  if (error instanceof Error) return error
  const message =
    error?.message || error?.error?.message || error?.context?.message || error?.type || String(error)
  return new Error(`database probe failed: ${message}`)
}

// `select 1` against the target's Neon database. No URL means the app keeps no
// database (or uses D1), so the check is a skip rather than a failure.
export async function probeNeonDatabase(
  env,
  { resolveUrl = getDatabaseURL, createPool = createDbPool, timeoutMs = DB_PROBE_TIMEOUT_MS } = {},
) {
  if (!resolveUrl(env)) return { status: 'skipped', reason: 'no database configured' }
  const pool = createPool(env)
  // The driver emits background `error` events while tearing down a failed
  // connection; without a listener Node turns that into an uncaught exception
  // after the real query error was already handled.
  if (typeof pool?.on === 'function') pool.on('error', () => {})
  let failure = null
  try {
    await withTimeout(pool.query('select 1'), timeoutMs)
  } catch (error) {
    failure = toProbeError(error)
  } finally {
    try {
      // Bound teardown too: a stalled connection can keep pool.end() pending
      // after the query timeout has already rejected.
      await withTimeout(Promise.resolve().then(() => pool.end()), timeoutMs)
    } catch (error) {
      failure ??= toProbeError(error)
    }
  }
  if (failure) throw failure
  return { status: 'ok' }
}

// `select 1` against the configured D1 database. A first deploy has no database
// yet (the pipeline's provisioning step creates it), so a missing one skips.
export async function probeD1Database(
  env,
  {
    list = listD1Databases,
    findId = findD1DatabaseId,
    query = queryD1Database,
    token = process.env.CLOUDFLARE_API_TOKEN,
    accountId = process.env.CLOUDFLARE_ACCOUNT_ID,
  } = {},
) {
  const name = resolveD1DatabaseName(env)
  if (!name) return { status: 'skipped', reason: 'no D1 database configured' }
  const databases = await list({ name, token, accountId })
  const id = findId(databases, name)
  if (!id) return { status: 'skipped', reason: `D1 database ${name} does not exist yet` }
  await query(id, 'select 1', { token, accountId })
  return { status: 'ok' }
}

async function preverifyDatabase(env, backend, root) {
  if (backend === 'd1') {
    const operator = loadTargetOperatorEnv(root)
    // Match the preflight's accepted account-id layers: the synced target
    // files plus the operator layer (a non-empty operator value wins). The
    // token stays operator-only.
    const targetAccountId = loadTargetFileEnv('cloudflare', root).CLOUDFLARE_ACCOUNT_ID
    return probeD1Database(env, {
      token: operator.CLOUDFLARE_API_TOKEN,
      accountId: String(operator.CLOUDFLARE_ACCOUNT_ID || targetAccountId || '').trim(),
    })
  }
  return probeNeonDatabase(env)
}

export async function preverifyTarget(target, { backend, root = ROOT_DIR, env } = {}) {
  const targetEnv = env ?? loadTargetEnv(target, root)
  runLockfileCheck(root)
  if (target === 'vercel') {
    runBuildCheck({ root })
  } else {
    console.log('-> Preverify: Cloudflare builds locally before `cf deploy`; build check covered by the deploy flow.')
  }
  const resolvedBackend = backend ?? resolveDeployBackend(target, targetEnv)
  let probe
  try {
    probe = await preverifyDatabase(targetEnv, resolvedBackend, root)
  } catch (error) {
    throw new Error(`Preverify: ${target} database check failed: ${errorMessage(error)}`)
  }
  if (probe.status === 'skipped') {
    console.log(`-> Preverify: ${target} database check skipped (${probe.reason}).`)
  } else {
    console.log(`-> Preverify: ${target} database reachable.`)
  }
}

// Run the gate for every selected target, sequentially, before any target flow
// starts. Sequential on purpose: a Vercel build and the Cloudflare build share
// `.svelte-kit/` and must never run at the same time.
export async function preverifyTargets(targets, { backends = new Map(), root = ROOT_DIR } = {}) {
  if (!targets || targets.length === 0) return
  const startedAt = Date.now()
  logEvent({ action: 'deploy_preverify_start', details: { targets } })
  try {
    for (const target of targets) {
      await preverifyTarget(target, { backend: backends.get(target), root })
    }
    logEvent({ action: 'deploy_preverify_end', details: { targets, elapsed_ms: Date.now() - startedAt } })
  } catch (error) {
    logEvent({
      action: 'deploy_preverify_error',
      details: { targets, elapsed_ms: Date.now() - startedAt, error: errorMessage(error) },
    })
    throw error
  }
}
