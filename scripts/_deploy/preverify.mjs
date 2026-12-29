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
import { isIP } from 'node:net'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'

import { errorMessage, logEvent } from '../log-event.mjs'
import { formatCommand } from '../_run.mjs'
import { createDbPool, getDatabaseURL } from '../db-config.mjs'
import { loadTargetEnv, loadTargetFileEnv, loadTargetOperatorEnv } from '../lib/target-env.mjs'
import { findD1DatabaseId, listD1Databases, queryD1Database, resolveD1DatabaseName } from '../lib/cloudflare.mjs'
import { ROOT_DIR } from './core.mjs'
import { resolveDeployBackend } from './backend.mjs'

// Lockfiles npm installs from, newest source first (shrinkwrap wins).
const LOCKFILES = ['npm-shrinkwrap.json', 'package-lock.json']
const DB_PROBE_TIMEOUT_MS = 15_000

function ipv4ToNumber(ip) {
  const parts = String(ip).split('.')
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const octet = Number(part)
    if (octet > 255) return null
    value = ((value << 8) | octet) >>> 0
  }
  return value
}

function isLocalIpv4Number(value) {
  if (value === null) return false
  const first = value >>> 24
  const second = (value >>> 16) & 0xff
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  )
}

function parseIpv6(raw) {
  let text = String(raw).toLowerCase()
  const zone = text.indexOf('%')
  if (zone !== -1) text = text.slice(0, zone)
  const halves = text.split('::')
  if (halves.length > 2) return null
  const parseGroups = part =>
    part === ''
      ? []
      : part.split(':').map(group => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN))
  const left = parseGroups(halves[0])
  const right = halves.length === 2 ? parseGroups(halves[1]) : []
  if (left.some(Number.isNaN) || right.some(Number.isNaN)) return null
  if (halves.length === 2) {
    const missing = 8 - (left.length + right.length)
    if (missing < 1) return null
    return [...left, ...Array(missing).fill(0), ...right]
  }
  return left.length === 8 ? left : null
}

function isLocalIpv6(groups) {
  if (!groups) return false
  const allZero = groups.every(group => group === 0)
  if (allZero) return true
  if (groups.slice(0, 7).every(group => group === 0) && groups[7] === 1) return true
  // Unique local addresses fc00::/7 and link-local fe80::/10.
  if ((groups[0] & 0xfe00) === 0xfc00) return true
  if ((groups[0] & 0xffc0) === 0xfe80) return true
  // IPv4-mapped (::ffff:0:0/96) and deprecated IPv4-compatible (::/96).
  const prefixZero = groups.slice(0, 5).every(group => group === 0)
  if (prefixZero && (groups[5] === 0xffff || groups[5] === 0)) {
    const embedded = ((groups[6] << 16) | groups[7]) >>> 0
    if (isLocalIpv4Number(embedded)) return true
  }
  return false
}

// A resolved URL no remote builder can reach: loopback, RFC 1918, link-local,
// IPv6 loopback/ULA/IPv4-mapped private addresses, or an internal-only DNS
// suffix (`.localhost`, `.local`, `.internal`). `file:` tarballs stay out of
// scope because the repo itself carries them.
export function isLocalRegistryUrl(resolved) {
  let url
  try {
    url = new URL(String(resolved ?? ''))
  } catch {
    return false
  }
  if (url.protocol === 'file:') return false
  const host = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
  if (!host) return false
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === 'local' || host.endsWith('.local')) return true
  if (host === 'internal' || host.endsWith('.internal')) return true
  const family = isIP(host)
  if (family === 4) return isLocalIpv4Number(ipv4ToNumber(host))
  if (family === 6) return isLocalIpv6(parseIpv6(host))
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

function parseNpmrcValue(rawValue, filePath, lineNumber) {
  const trimmed = rawValue.trim()
  if (!trimmed) return ''
  const quote = trimmed[0]
  if (quote === '"' || quote === "'") {
    let value = ''
    for (let i = 1; i < trimmed.length; i++) {
      const char = trimmed[i]
      if (quote === '"' && char === '\\' && i + 1 < trimmed.length) {
        value += trimmed[i + 1]
        i += 1
        continue
      }
      if (char === quote) {
        const trailing = trimmed.slice(i + 1).trim()
        if (trailing && !trailing.startsWith('#') && !trailing.startsWith(';')) {
          throw new Error(`Invalid .npmrc at ${filePath}:${lineNumber}: unexpected characters after quoted value`)
        }
        return value
      }
      value += char
    }
    throw new Error(`Invalid .npmrc at ${filePath}:${lineNumber}: unterminated quoted value`)
  }
  let end = trimmed.length
  for (let i = 0; i < trimmed.length; i++) {
    if ((trimmed[i] === '#' || trimmed[i] === ';') && (i === 0 || /\s/.test(trimmed[i - 1]))) {
      end = i
      break
    }
  }
  return trimmed.slice(0, end).trim()
}

function parseNpmrcRegistries(text, filePath) {
  const registries = []
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index++) {
    const lineNumber = index + 1
    const raw = lines[index].trim()
    if (!raw || raw.startsWith('#') || raw.startsWith(';') || /^\[.*\]$/.test(raw)) continue
    const separator = raw.indexOf('=')
    if (separator === -1) {
      throw new Error(`Invalid .npmrc at ${filePath}:${lineNumber}: expected key=value`)
    }
    const key = raw.slice(0, separator).trim()
    if (!key || /\s/.test(key)) {
      throw new Error(`Invalid .npmrc at ${filePath}:${lineNumber}: invalid key ${JSON.stringify(key)}`)
    }
    const value = parseNpmrcValue(raw.slice(separator + 1), filePath, lineNumber)
    if (/^(?:@[^:=\s]+:)?registry$/i.test(key)) {
      registries.push(value)
    }
  }
  return registries
}

// Every `.npmrc` registry line (`registry=` or `@scope:registry=`) so a local
// scoped registry cannot hide behind a public default registry. Inline
// comments and quoted values are honored, and a malformed `.npmrc` fails fast
// with `file:line` rather than silently dropping the registry line.
export function configuredRegistries(root = ROOT_DIR) {
  const filePath = join(root, '.npmrc')
  if (!existsSync(filePath)) return []
  let text
  try {
    text = readFileSync(filePath, 'utf8')
  } catch (error) {
    logEvent({
      action: 'preverify_npmrc_read_error',
      details: { path: filePath, error: errorMessage(error), level: 'ERROR' },
    })
    throw new Error(`Failed to read ${filePath}: ${errorMessage(error)}`)
  }
  return parseNpmrcRegistries(text, filePath)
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
// reachable public registry. Malformed `.npmrc` syntax fails the gate before
// any deploy action; lockfile issues are returned for the caller to report.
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
  console.log(formatCommand('npm', ['run', 'build']))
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
  if (typeof pool?.on === 'function') {
    pool.on('error', error => {
      logEvent({
        action: 'db_probe_pool_error',
        details: { error: errorMessage(toProbeError(error)), level: 'WARN' },
      })
    })
  }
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
