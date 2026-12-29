#!/usr/bin/env node
// Parse gate. `scripts/` and `tools/` sit outside the TypeScript project, so a
// duplicate top-level declaration or another link-time syntax error there
// passes svelte-check and unit tests while breaking every entry point that
// imports the module. Run Node's own parser over every module in both trees.
//
// Run from the project root:
//   node tools/check-parse.mjs
// Exits non-zero on the first module Node rejects, naming the file.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOTS = ['scripts', 'tools']
const EXTENSIONS = ['.mjs', '.js']
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.svelte-kit',
  '.worktrees',
  '.tmp',
  'coverage',
  'build',
  'dist',
])

function listFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const abs = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) listFiles(abs, out)
    } else if (EXTENSIONS.some(ext => entry.name.endsWith(ext))) {
      out.push(abs)
    }
  }
  return out
}

// Project-relative module paths, in a stable order so the fail-fast report
// names the same file across runs.
export function collectFiles(root) {
  return ROOTS.flatMap(dir => listFiles(join(root, dir)))
    .map(file => relative(root, file).split('\\').join('/'))
    .sort()
}

function parseFailure(root, relativeFile) {
  const result = spawnSync(process.execPath, ['--check', join(root, relativeFile)], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.status === 0) return null
  return (result.stderr || result.stdout || `node --check exited with ${result.status}`).trim()
}

export function collectFailures(root, files = collectFiles(root)) {
  const failures = []
  for (const relativeFile of files) {
    const error = parseFailure(root, relativeFile)
    if (error) {
      failures.push({ file: relativeFile, error })
      break
    }
  }
  return failures
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const files = collectFiles(root)
  const failures = collectFailures(root, files)
  if (failures.length === 0) {
    console.log(`parse: ${files.length} script module(s), every one parses`)
    return
  }
  for (const { file, error } of failures) {
    console.error(`parse: ${file} failed node --check`)
    console.error(error)
  }
  process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main()
}
