#!/usr/bin/env node
// _vercel-domains.mjs — reconcile the Vercel project's production domain with
// APP_BASE_URL: read the recorded managed domain, add the configured one, and
// remove stale *.vercel.app aliases. A hostname owned elsewhere is a warning
// (the deploy continues at the project's own URL), never a fatal error. Built
// on `_vercel-cli.mjs`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseEnvFile, readJsonFile } from './env-file.mjs'
import { logEvent } from './log-event.mjs'
import { ROOT_DIR, fail } from './_deploy/core.mjs'
import { runVercelApi } from './_vercel-cli.mjs'

const DOMAIN_STATE_FILE = join(ROOT_DIR, '.vercel', 'domain-state.json')

export function configuredBaseUrl() {
  if (process.env.APP_BASE_URL) {
    return process.env.APP_BASE_URL.trim()
  }
  const merged = {
    ...parseEnvFile(join(ROOT_DIR, '.env')),
    ...parseEnvFile(join(ROOT_DIR, '.env.vercel')),
  }
  return String(merged.APP_BASE_URL || '').trim()
}

function configuredDomain() {
  const baseUrl = configuredBaseUrl()
  if (!baseUrl) {
    fail('Missing APP_BASE_URL in shell env, .env, or .env.vercel.')
  }
  try {
    return new URL(baseUrl).hostname
  } catch {
    fail(`APP_BASE_URL must be a valid absolute URL. Received: ${baseUrl}`)
  }
}

function projectId() {
  const data = readJsonFile(join(ROOT_DIR, '.vercel', 'project.json'), {})
  return String(data?.projectId || '')
}

function readManagedDomainState() {
  if (!existsSync(DOMAIN_STATE_FILE)) {
    return ''
  }
  try {
    const state = JSON.parse(readFileSync(DOMAIN_STATE_FILE, 'utf8'))
    return String(state.managedDomain || '').trim()
  } catch (error) {
    console.error('Failed to read managed domain state:', error?.message || error)
    return ''
  }
}

function writeManagedDomainState(managedDomain) {
  mkdirSync(dirname(DOMAIN_STATE_FILE), { recursive: true })
  writeFileSync(DOMAIN_STATE_FILE, JSON.stringify({ managedDomain }, null, 2) + '\n')
}

function projectDomainsPath(projectIdValue, version = 'v9') {
  return `/${version}/projects/${encodeURIComponent(projectIdValue)}/domains`
}

export function projectDomainPath(projectIdValue, domain, version = 'v9') {
  return `${projectDomainsPath(projectIdValue, version)}/${encodeURIComponent(domain)}`
}

function listOtherVercelAppDomains(projectIdValue, currentDomain) {
  const { status, output } = runVercelApi(projectDomainsPath(projectIdValue))
  if (status !== 0) {
    fail('Failed to list Vercel project domains. Check `vercel whoami` auth and network, then retry.')
  }
  let payload = {}
  try {
    payload = JSON.parse(output || '{}')
  } catch {
    fail('Failed to parse Vercel project domains output. Re-run with a working `vercel` CLI and retry.')
  }
  const recordedDomain = readManagedDomainState()
  const domains = Array.isArray(payload) ? payload : Array.isArray(payload.domains) ? payload.domains : []
  const names = domains
    .map(entry => String(typeof entry === 'string' ? entry : entry?.name || '').trim())
    .filter(name => name && name.endsWith('.vercel.app') && name !== currentDomain)

  const prioritized =
    recordedDomain && names.includes(recordedDomain)
      ? [recordedDomain, ...names.filter(name => name !== recordedDomain)]
      : names

  return prioritized
}

// Attaches the production domain. Returns a discriminated status: 'attached'
// when the hostname is (or becomes) on the project, 'conflict' when the add
// was refused because the hostname is taken elsewhere (the caller retries with
// a fresh URL), 'error' for anything else (auth, network, rate limit) — a
// misclassified transport error must never masquerade as a taken hostname.
const DOMAIN_CONFLICT_CODES = new Set([
  'domain_already_in_use',
  'domain_already_exists',
  'domain_already_owned',
  'domain_not_available',
  'domain_taken',
  'domain_reserved',
  'domain_conflict',
])
const DOMAIN_CONFLICT_PATTERN =
  /\b(?:domain|hostname)\b[^\n]{0,120}\b(?:already\s+(?:in\s+use|used|exists?|owned|taken|claimed|assigned|registered|verified)|is\s+taken|is\s+unavailable|not\s+available|unavailable|reserved|used\s+by)\b/i
const TRANSPORT_AUTH_PATTERN =
  /\b(?:unauthori[sz]ed|forbidden|authentication|not\s+logged\s+in|invalid\s+token|expired\s+token|rate\s+limit|too\s+many\s+requests|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|getaddrinfo|network\s+error)\b/i

function extractJsonPayload(output) {
  const text = String(output ?? '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

// Only a domain-owned-elsewhere refusal is a conflict; auth/network/rate-limit
// failures must stay fatal errors.
export function isDomainConflictOutput(output) {
  const text = String(output ?? '')
  const parsed = extractJsonPayload(text)
  if (parsed && typeof parsed === 'object') {
    const error = parsed.error && typeof parsed.error === 'object' ? parsed.error : parsed
    const code = String(error.code || error.errorCode || '').trim().toLowerCase()
    if (code) {
      if (DOMAIN_CONFLICT_CODES.has(code)) return true
      if (/domain.*(?:conflict|taken|unavailable|in_use|exists|owned)/.test(code)) return true
      return false
    }
    const message = String(error.message || parsed.message || '')
    if (TRANSPORT_AUTH_PATTERN.test(message)) return false
    return DOMAIN_CONFLICT_PATTERN.test(message)
  }
  if (TRANSPORT_AUTH_PATTERN.test(text)) return false
  return DOMAIN_CONFLICT_PATTERN.test(text)
}

function ensureProjectDomain(projectIdValue, domain) {
  const { status } = runVercelApi(projectDomainPath(projectIdValue, domain))
  if (status === 0) {
    return { status: 'attached' }
  }
  const added = runVercelApi(projectDomainsPath(projectIdValue, 'v10'), ['-X', 'POST', '-f', `name=${domain}`], {
    capture: true,
  })
  if (added.status !== 0) {
    const detail = added.output.trim().split('\n').slice(-1)[0] || `vercel exited ${added.status}`
    if (isDomainConflictOutput(added.output)) {
      logEvent({ action: 'vercel_domain_conflict', details: { project_id: projectIdValue, domain } })
      return { status: 'conflict' }
    }
    logEvent({ action: 'vercel_domain_add_error', details: { project_id: projectIdValue, domain, error: detail } })
    return { status: 'error', message: detail }
  }
  if (runVercelApi(projectDomainPath(projectIdValue, domain)).status === 0) {
    logEvent({ action: 'vercel_domain_add', details: { project_id: projectIdValue, domain } })
    return { status: 'attached' }
  }
  return { status: 'error', message: 'added but not listed' }
}

function removeProjectDomain(projectIdValue, domain) {
  if (!domain) {
    return
  }
  const { status } = runVercelApi(projectDomainPath(projectIdValue, domain))
  if (status !== 0) {
    return
  }
  console.log(`-> Removing previous production domain ${domain}...`)
  const removed = runVercelApi(
    projectDomainPath(projectIdValue, domain),
    ['-X', 'DELETE', '--dangerously-skip-permissions'],
    { capture: false },
  )
  if (removed.status === 0) {
    logEvent({ action: 'vercel_domain_remove', details: { project_id: projectIdValue, domain } })
  }
}

// Reconcile the configured production domain. A hostname owned elsewhere is a
// warning, not a failure: the deploy still serves from the project's own
// *.vercel.app URL, so an unclaimable vanity domain must not block production.
// Any other failure (auth, network, rate limit) stays fatal so a transport
// error can never masquerade as an unavailable domain.
export async function syncProjectDomains() {
  const projectIdValue = projectId()
  if (!projectIdValue) {
    fail('Failed to determine the Vercel project ID from .vercel/project.json.')
  }

  const configuredDomainValue = configuredDomain()
  const claimed = ensureProjectDomain(projectIdValue, configuredDomainValue)
  if (claimed.status === 'attached') {
    for (const obsoleteDomain of listOtherVercelAppDomains(projectIdValue, configuredDomainValue)) {
      if (!obsoleteDomain) continue
      removeProjectDomain(projectIdValue, obsoleteDomain)
    }
    writeManagedDomainState(configuredDomainValue)
    return
  }
  if (claimed.status === 'error') {
    throw new Error(`Failed to attach domain ${configuredDomainValue}: ${claimed.message}`)
  }
  logEvent({
    action: 'vercel_domain_skip',
    details: { domain: configuredDomainValue, reason: 'unavailable', level: 'WARN' },
  })
  console.log(`-> WARN domain ${configuredDomainValue} is unavailable (owned elsewhere); deploying without it.`)
}
