import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { ROOT } from '../../scripts/lib/root.mjs'

// Config root: the `~/.agents` checkout that carries the project registry and
// the parser dependency.
const CONFIG_ROOT = process.env.AI_CONFIG_DIR ?? join(process.env.HOME ?? '', '.agents')
const REGISTRY = join(CONFIG_ROOT, '.metadata', 'projects.yml')

/** Report a fatal gate error and stop. */
export function fail(message) {
  console.error(`shared-parity: ${message}`)
  process.exit(2)
}

// The registry is YAML: parse it with the `yaml` package resolved from the
// config root (falling back to this project's install), and fail fast with the
// file and location on malformed content. Only an absent registry means "no
// data" and yields no siblings.
function readRegistry() {
  if (!existsSync(REGISTRY)) return null
  let parseYaml
  let resolveError
  for (const base of [CONFIG_ROOT, ROOT]) {
    try {
      parseYaml = createRequire(join(base, 'package.json'))('yaml').parse
      break
    } catch (error) {
      resolveError = error
    }
  }
  if (!parseYaml) {
    fail(
      `the \`yaml\` package is required to read ${REGISTRY}; install it beside the config root ` +
        `(cd ${CONFIG_ROOT} && npm install yaml)` +
        (resolveError ? ` (last error: ${resolveError.message})` : ''),
    )
  }
  let document
  try {
    document = parseYaml(readFileSync(REGISTRY, 'utf8'))
  } catch (error) {
    fail(`failed to parse ${REGISTRY}: ${error.message}`)
  }
  const entries = document?.projects
  if (!Array.isArray(entries)) fail(`${REGISTRY} must carry a top-level \`projects\` list`)
  return entries.map((entry, index) => {
    const name = entry?.name
    const path = entry?.path
    if (typeof name !== 'string' || !name || typeof path !== 'string' || !path) {
      fail(`${REGISTRY}:projects[${index}] must carry string \`name\` and \`path\``)
    }
    return { name, path }
  })
}

/** The repository's shared Git directory, so linked worktrees recognize each other. */
function gitCommonDir(dir) {
  try {
    return resolve(
      dir,
      execFileSync('git', ['-C', dir, 'rev-parse', '--git-common-dir'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim(),
    )
  } catch {
    return null
  }
}

/** The registered consumers, minus this repository's checkouts and non-apps. */
export function projectPaths(root = ROOT) {
  const entries = readRegistry()
  if (entries === null) return []
  const selfRepo = gitCommonDir(root)
  return entries.filter(entry => {
    const entryPath = resolve(entry.path)
    if (entryPath === resolve(root)) return false
    // A linked worktree is still the canonical project, never a consumer of itself.
    if (selfRepo && gitCommonDir(entryPath) === selfRepo) return false
    return existsSync(join(entryPath, 'src', 'lib'))
  })
}
