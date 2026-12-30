#!/usr/bin/env node
// _deploy/plugins/vercel-link.mjs — link the checkout to a Vercel project:
// resolve the name (--project, then $VERCEL_PROJECT / .env files, then an
// interactive prompt persisted to the overlay), confirm a switch, create the
// remote project when absent, and link. A matching link (or nothing requested
// on a linked checkout) keeps the existing link untouched.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnvFile, readJsonFile } from '../../env-file.mjs'
import { logEvent } from '../../log-event.mjs'
import { ask, c, promptYesNo } from '../../_terminal.mjs'
import { withPrompt } from '../../lib/prompt-queue.mjs'
import { loadTargetEnv } from '../../lib/target-env.mjs'
import { checkVercelAuth, runVercelCli } from '../../_vercel-cli.mjs'
import {
  decideLinkAction,
  defaultProjectName,
  normalizeProjectName,
  resolveProjectName,
} from '../../vercel-project.mjs'
import { ROOT_DIR, fail } from '../core.mjs'
import { persistEnvValue } from '../env-overlay.mjs'

function linkedProjectName(rootDir = ROOT_DIR) {
  const data = readJsonFile(join(rootDir, '.vercel', 'project.json'), {})
  return String(data?.projectName || '')
}

function mergedProjectEnv(rootDir = ROOT_DIR) {
  return loadTargetEnv('vercel', rootDir)
}

function packageDefaultProjectName(rootDir = ROOT_DIR) {
  const data = readJsonFile(join(rootDir, 'package.json'), {})
  return defaultProjectName(data?.name)
}

async function promptProjectName(rootDir = ROOT_DIR) {
  const fallback = packageDefaultProjectName(rootDir)
  const hint = fallback ? ` [${fallback}]` : ''
  for (;;) {
    const answer = await withPrompt(() => ask(`${c.cyan}Vercel project name${c.reset}${hint}: `, process.stderr))
    const raw = String(answer ?? '').trim()
    if (raw.toLowerCase() === 'q') {
      fail('Deploy cancelled.')
    }
    const name = normalizeProjectName(raw || fallback)
    if (name) {
      return name
    }
    console.error(`Invalid project name ${JSON.stringify(raw)}: use lowercase letters, numbers, and hyphens.`)
  }
}

function persistProjectName(name, rootDir = ROOT_DIR, { log = logEvent } = {}) {
  // Prefer the overlay that already carries VERCEL_PROJECT (.env.local in apps
  // that keep the link slug out of the synced env); default .env.vercel. All
  // syncs exclude the local-only link slug, so either file is safe.
  const vercelFile = join(rootDir, '.env.vercel')
  const localFile = join(rootDir, '.env.local')
  const hasKey = file => {
    try {
      return String(parseEnvFile(file).VERCEL_PROJECT || '').trim() !== ''
    } catch (error) {
      log({
        action: 'vercel_link_env_warn',
        details: { file, error: error?.message || String(error), level: 'WARN' },
      })
      return false
    }
  }
  const useLocal = hasKey(localFile) && !hasKey(vercelFile)
  persistEnvValue(useLocal ? localFile : vercelFile, useLocal ? '.env.local' : '.env.vercel', 'VERCEL_PROJECT', name)
}

export function isProjectNotFoundOutput(output) {
  const text = String(output ?? '')
  if (
    /\b(?:unauthori[sz]ed|forbidden|authentication|invalid\s+token|expired\s+token|rate\s+limit|too\s+many\s+requests|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|network\s+error)\b/i.test(
      text,
    )
  ) {
    return false
  }
  return /\b(?:404|not\s+found)\b|does\s+not\s+exist|could\s+not\s+find|no\s+such\s+project/i.test(text)
}

function cliErrorDetail(output, status) {
  return (
    String(output ?? '')
      .trim()
      .split('\n')
      .filter(Boolean)
      .slice(-1)[0] || `vercel exited ${status}`
  )
}

export function ensureRemoteProject(name, { runCli = runVercelCli, log = logEvent } = {}) {
  const inspect = runCli(['projects', 'inspect', name], { capture: true })
  if (inspect.status === 0) {
    return
  }
  if (!isProjectNotFoundOutput(inspect.output)) {
    const detail = cliErrorDetail(inspect.output, inspect.status)
    log({
      action: 'vercel_project_inspect_error',
      details: { project: name, exit_code: inspect.status, error: detail, level: 'ERROR' },
    })
    throw new Error(`Failed to inspect Vercel project ${name} (exit ${inspect.status}): ${detail}`)
  }
  const created = runCli(['projects', 'add', name], { capture: true })
  if (created.status !== 0) {
    const detail = cliErrorDetail(created.output, created.status)
    log({
      action: 'vercel_project_create_error',
      details: { project: name, exit_code: created.status, error: detail, level: 'ERROR' },
    })
    throw new Error(`Failed to create Vercel project ${name} (exit ${created.status}): ${detail}`)
  }
  log({ action: 'vercel_project_create', details: { project: name } })
}

export async function ensureVercelLink(projectFlag, deps = {}) {
  const rootDir = deps.rootDir ?? ROOT_DIR
  const runCli = deps.runVercelCli ?? runVercelCli
  const checkAuth = deps.checkVercelAuth ?? checkVercelAuth
  const log = deps.logEvent ?? logEvent
  const interactive = deps.interactive ?? Boolean(process.stdin.isTTY)
  const projectFile = join(rootDir, '.vercel', 'project.json')
  const linked = existsSync(projectFile) ? normalizeProjectName(linkedProjectName(rootDir)) : ''
  let requested = ''
  try {
    requested = resolveProjectName({ flag: projectFlag, env: mergedProjectEnv(rootDir) })
  } catch (error) {
    // A stale or malformed VERCEL_PROJECT must not block a checkout that is
    // already linked and was not explicitly targeted with --project.
    if (projectFlag || !linked) {
      throw new Error(error?.message || String(error))
    }
    log({ action: 'vercel_link_stale', details: { error: error?.message || error, linked, level: 'WARN' } })
  }
  const decision = decideLinkAction({ linked, requested })
  if (decision.action === 'keep') {
    return
  }
  checkAuth()
  if (decision.action === 'switch') {
    if (interactive) {
      const ok = await withPrompt(() =>
        promptYesNo(`Switch Vercel link from ${decision.from} to ${decision.name}`, true, process.stderr),
      )
      if (!ok) {
        fail('Deploy cancelled: Vercel link unchanged.')
      }
    } else if (!projectFlag) {
      // An env-only change must not silently re-point production for
      // non-interactive callers; the explicit flag is the opt-in.
      fail(
        `Refusing to switch the Vercel link from ${decision.from} to ${decision.name} non-interactively. Re-run with --project ${decision.name} to confirm.`,
      )
    }
  }
  let name = decision.name
  if (!name && interactive) {
    name = await promptProjectName(rootDir)
  }
  if (!name) {
    throw new Error(
      'Vercel project is not linked: pass --project <name>, set VERCEL_PROJECT in .env.vercel, or run interactively.',
    )
  }
  persistProjectName(name, rootDir, { log })
  ensureRemoteProject(name, { runCli, log })
  console.log(
    decision.action === 'switch'
      ? `-> Switching link to Vercel project ${name}...`
      : `-> Linking to Vercel project ${name}...`,
  )
  const linkedNow = runCli(['link', '--yes', '--project', name], { capture: true })
  if (linkedNow.status !== 0 || !existsSync(projectFile)) {
    const detail = cliErrorDetail(linkedNow.output, linkedNow.status)
    log({
      action: 'vercel_link_error',
      details: { project: name, exit_code: linkedNow.status, error: detail, level: 'ERROR' },
    })
    throw new Error(
      `Failed to link Vercel project ${name} (exit ${linkedNow.status}): ${detail}. ` +
        "Run 'vercel link' from the repo root and retry.",
    )
  }
  log({ action: 'vercel_link', details: { project: name, switched: decision.action === 'switch' } })
}

export const vercelLinkPlugin = {
  name: 'vercel-link',
  target: 'vercel',
  // Declares that a selected instance can link an unlinked checkout on demand,
  // which the preflight turns into interactive availability for `target`.
  providesLink: true,
  steps: ctx => [{ name: 'link', phase: 'link', run: () => ensureVercelLink(ctx.projectFlag) }],
}
