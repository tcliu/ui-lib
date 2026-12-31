import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

let fixture = null
let previousConfigDir = null

function runGit(dir, args) {
  execFileSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', ...args], {
    stdio: 'ignore',
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  })
}

function makeApp(path) {
  mkdirSync(join(path, 'src', 'lib'), { recursive: true })
}

afterEach(() => {
  if (previousConfigDir === null) delete process.env.AI_CONFIG_DIR
  else process.env.AI_CONFIG_DIR = previousConfigDir
  previousConfigDir = null
  vi.resetModules()
  if (fixture) {
    rmSync(fixture, { recursive: true, force: true })
    fixture = null
  }
})

describe('projectPaths', () => {
  it('excludes the canonical checkout and linked worktrees of the same repository', async () => {
    fixture = mkdtempSync(join(tmpdir(), 'project-registry-'))
    const repo = join(fixture, 'repo')
    const linked = join(fixture, 'linked')
    const external = join(fixture, 'external')
    const configRoot = join(fixture, 'config')
    mkdirSync(repo)
    mkdirSync(join(configRoot, '.metadata'), { recursive: true })
    makeApp(repo)
    makeApp(external)
    writeFileSync(join(repo, 'index.txt'), '')
    writeFileSync(join(external, 'index.txt'), '')

    runGit(fixture, ['init', repo])
    runGit(repo, ['config', 'user.email', 'test@example.com'])
    runGit(repo, ['config', 'user.name', 'Test'])
    runGit(repo, ['add', '.'])
    runGit(repo, ['commit', '-m', 'init'])
    runGit(repo, ['worktree', 'add', '-b', 'linked', linked])
    runGit(fixture, ['init', external])
    runGit(external, ['config', 'user.email', 'test@example.com'])
    runGit(external, ['config', 'user.name', 'Test'])
    runGit(external, ['add', '.'])
    runGit(external, ['commit', '-m', 'init'])

    writeFileSync(
      join(configRoot, '.metadata', 'projects.yml'),
      [
        'projects:',
        '  - name: canonical',
        `    path: ${repo}`,
        '  - name: linked',
        `    path: ${linked}`,
        '  - name: external',
        `    path: ${external}`,
        '',
      ].join('\n'),
    )

    previousConfigDir = process.env.AI_CONFIG_DIR ?? null
    process.env.AI_CONFIG_DIR = configRoot
    vi.resetModules()

    const { projectPaths } = await import('./project-registry.mjs')
    expect(projectPaths(repo).map(entry => entry.name)).toEqual(['external'])
  })
})
