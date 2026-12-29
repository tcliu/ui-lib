#!/usr/bin/env node

// Fail `npm publish` before the long publish:check gate when the target registry
// has no usable credentials. npm contacts the registry only at the final PUT, so
// without this a missing or expired token surfaces after check, build, tests and
// the scratch-consumer run, and npm reports the PUT as a 404 ("could not be found
// or you do not have permission"), which reads like a package error rather than
// an account problem.
//
// The target is the one `npm publish` resolves: a manifest `publishConfig.registry`
// wins over the `.npmrc`/flag value npm exports as `npm_config_registry`, and the
// lifecycle env carries the same value whether `--registry` was explicit or not.
// Probing the config registry alone therefore passes while the publish target's
// token is dead. An explicit `--registry` for the local path is declared through
// `PUBLISH_REGISTRY`.
//
// A dry run uploads nothing, so the probe is skipped there. A publish-only
// granular token that cannot answer `whoami` can skip it with
// SKIP_PUBLISH_AUTH_CHECK=1 (the publish itself still needs the write scope).

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { echoCommand } from '../scripts/_run.mjs'

function npmInvocation() {
  if (process.platform !== 'win32') return { command: 'npm', prefixArgs: [], shell: false }
  const candidates = [
    process.env.npm_execpath,
    resolve(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    resolve(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(
    candidate =>
      typeof candidate === 'string' &&
      candidate &&
      /\.(?:m?js|cjs)$/.test(candidate),
  )
  const cli = candidates.find(candidate => existsSync(candidate))
  if (cli) return { command: process.execPath, prefixArgs: [cli], shell: false }
  return { command: 'npm', prefixArgs: [], shell: true }
}

function run(args) {
  const { command, prefixArgs, shell } = npmInvocation()
  const fullArgs = [...prefixArgs, ...args]
  echoCommand(command, fullArgs)
  return execFileSync(command, fullArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell })
}

/**
 * The registry `npm publish` PUTs to. The manifest's `publishConfig.registry`
 * outranks the config registry npm exports to lifecycle scripts, so it is
 * checked even when `.npmrc` points elsewhere (a local registry, say).
 * `PUBLISH_REGISTRY` declares an explicit `--registry` the env cannot express.
 */
export function resolvePublishRegistry({ env = {}, publishConfig, configRegistry = '' } = {}) {
  const target =
    env.PUBLISH_REGISTRY?.trim() ||
    publishConfig?.registry?.trim() ||
    env.npm_config_registry?.trim() ||
    configRegistry.trim()
  return target || 'https://registry.npmjs.org/'
}

export function readPublishConfig(root) {
  const file = resolve(root, 'package.json')
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    throw new Error(`publish-auth: cannot read ${file}: ${error.message}`, { cause: error })
  }
  try {
    return JSON.parse(text)?.publishConfig ?? {}
  } catch (error) {
    throw new Error(`publish-auth: cannot parse ${file}: ${error.message}`, { cause: error })
  }
}

const SHELL_META_RE = /[\s"'`$&|;<>\\^!]/

export function validatePublishRegistry(registry) {
  let url
  try {
    url = new URL(registry)
  } catch {
    throw new Error(`publish-auth: registry is not a valid URL: ${registry}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`publish-auth: registry must be an http(s) URL: ${registry}`)
  }
  if (SHELL_META_RE.test(registry)) {
    throw new Error(`publish-auth: registry contains an unsafe character: ${registry}`)
  }
  return registry
}

/** npm's own reason for the failed probe, without the log-file tail. */
export function rejectionReason(error) {
  const text = `${error?.stderr ?? ''}\n${error?.stdout ?? ''}`
  const lines = text
    .split('\n')
    .map(line => line.trim())
    .filter(line => /^npm error\s+/.test(line))
    .map(line => line.replace(/^npm error\s+/, ''))
    .filter(line => !/^code\s/.test(line) && !/^(A complete log|You can also)/.test(line))
  return lines.find(line => /\b(401|403|404)\b/.test(line)) ?? lines[0] ?? error?.message ?? 'unknown error'
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  let configRegistry
  let registry
  try {
    configRegistry = run(['config', 'get', 'registry']).trim()
    registry = validatePublishRegistry(
      resolvePublishRegistry({
        env: process.env,
        publishConfig: readPublishConfig(root),
        configRegistry,
      }),
    )
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
    return
  }

  if (process.env.npm_config_dry_run === 'true' || process.env.SKIP_PUBLISH_AUTH_CHECK === '1') {
    console.log(`publish-auth: skipped for ${registry} (dry run or explicit skip)`)
    return
  }

  let user
  try {
    user = run(['whoami', '--registry', registry]).trim()
  } catch (error) {
    console.error(`publish-auth: no usable credentials for ${registry}`)
    console.error(`  npm said: ${rejectionReason(error)}`)
    console.error('  a scoped registry reports the unauthorized PUT as a 404, not a 401')
    if (configRegistry && configRegistry !== registry) {
      console.error(`  that is the publish target; the configured default is ${configRegistry}`)
    }
    console.error(`  log in for that registry: npm login --registry=${registry}`)
    console.error('  a plain `npm login` targets the configured default, not the publish target')
    process.exitCode = 1
    return
  }

  if (configRegistry && configRegistry !== registry) {
    console.log(`publish-auth: ${user} at ${registry} (publish target; configured default ${configRegistry})`)
    return
  }
  console.log(`publish-auth: ${user} at ${registry}`)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main()
}
