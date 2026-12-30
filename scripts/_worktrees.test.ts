import { describe, expect, it, vi } from 'vitest'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  branchCommitRange,
  getFileDiff,
  getWorktreesRoot,
  listProtectedPids,
  parseNameStatusZ,
  removeWorktree,
  removeWorktreeAndBranch,
  terminateProcessesInPath,
} from './_worktrees.mjs'

type Entry = { code: string; path: string }
type Range = { range: string | null }

describe('parseNameStatusZ', () => {
  it('pairs status and path records from git output', () => {
    // Real `git diff --no-renames --name-status -z` output: every field is
    // NUL-terminated, with a trailing NUL after the last path.
    const entries = parseNameStatusZ('M\0AGENTS.md\0A\0scripts/new file.mjs\0') as Entry[]
    expect(entries).toEqual([
      { code: 'M', path: 'AGENTS.md' },
      { code: 'A', path: 'scripts/new file.mjs' },
    ])
  })

  it('keeps paths that need quoting intact', () => {
    const entries = parseNameStatusZ('M\0a\tb\\c "d".ts\0') as Entry[]
    expect(entries).toEqual([{ code: 'M', path: 'a\tb\\c "d".ts' }])
  })

  it('drops malformed records and an empty path', () => {
    // Porcelain dirty codes (`??`) are not branch status codes.
    expect(parseNameStatusZ('??\0notes.md\0')).toEqual([])
    expect(parseNameStatusZ('M\0')).toEqual([])
    expect(parseNameStatusZ('')).toEqual([])
  })
})

describe('branchCommitRange', () => {
  it('builds a merge-base range per direction', () => {
    expect(branchCommitRange({ base: 'master', branch: 'feat/x', direction: 'ahead' }) as Range).toEqual({
      range: 'master...feat/x',
    })
    expect(branchCommitRange({ base: 'master', branch: 'feat/x', direction: 'behind' }) as Range).toEqual({
      range: 'feat/x...master',
    })
  })

  it('treats a branch on the base as an empty comparison, not a failure', () => {
    expect(branchCommitRange({ base: 'master', branch: 'master', direction: 'ahead' }) as Range).toEqual({
      range: 'master...master',
    })
  })

  it('is unresolvable without a base, on detached HEAD, unregistered, or unknown direction', () => {
    expect((branchCommitRange({ base: null, branch: 'feat/x', direction: 'ahead' }) as Range).range).toBeNull()
    expect((branchCommitRange({ base: 'master', branch: 'HEAD', direction: 'ahead' }) as Range).range).toBeNull()
    expect(
      (branchCommitRange({ base: 'master', branch: 'feat/x', direction: 'ahead', registered: false }) as Range).range,
    ).toBeNull()
    expect((branchCommitRange({ base: 'master', branch: 'feat/x', direction: 'sideways' }) as Range).range).toBeNull()
  })
})

describe('listProtectedPids', () => {
  it('always contains the current process', () => {
    expect((listProtectedPids() as Set<number>).has(process.pid)).toBe(true)
  })
})

describe('getWorktreesRoot', () => {
  it('resolves relative and absolute paths inside the project root', () => {
    const root = '/repo'
    expect(getWorktreesRoot(root)).toBe('/repo/.worktrees')
    expect(getWorktreesRoot(root, '.trees')).toBe('/repo/.trees')
    expect(getWorktreesRoot(root, '/repo/custom')).toBe('/repo/custom')
  })

  it('rejects absolute paths and dot-dot traversal outside the project root', () => {
    expect(() => getWorktreesRoot('/repo', '/tmp/other')).toThrow(/stay inside the project root/)
    expect(() => getWorktreesRoot('/repo', '../outside')).toThrow(/\.\./)
    expect(() => getWorktreesRoot('/repo', 'nested/../../outside')).toThrow(/\.\./)
    expect(() => getWorktreesRoot('/repo', '.')).toThrow(/stay inside the project root/)
  })
})

describe('getFileDiff', () => {
  it('diffs an untracked leading-dash filename without parsing it as an option', () => {
    const dir = mkdtempSync(join(tmpdir(), 'worktree-diff-'))
    try {
      writeFileSync(join(dir, '-leading-dash.txt'), 'hello dash\n')
      const diff = getFileDiff({ worktreePath: dir, file: { code: '??', path: '-leading-dash.txt' } }) as {
        lines: string[]
      } | null
      expect(diff).not.toBeNull()
      expect(diff?.lines.join('\n')).toContain('hello dash')
      expect(diff?.lines.join('\n')).toContain('-leading-dash.txt')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('removeWorktree', () => {
  function tempRepo() {
    const root = mkdtempSync(join(tmpdir(), 'worktree-remove-'))
    execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'pipe' })
    return root
  }

  it('refuses a path outside the configured worktrees root', () => {
    const root = tempRepo()
    try {
      const outside = join(root, 'outside')
      mkdirSync(outside)
      writeFileSync(join(outside, 'marker.txt'), 'keep')
      expect(removeWorktree(root, { path: outside })).toBe(false)
      expect(existsSync(join(outside, 'marker.txt'))).toBe(true)
      expect(removeWorktree(root, { path: join(root, '.worktrees', '..', 'outside') })).toBe(false)
      expect(existsSync(join(outside, 'marker.txt'))).toBe(true)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('logs a structured success event for normal git worktree removal', () => {
    const root = tempRepo()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const target = join(root, '.worktrees', 'demo')
      mkdirSync(target, { recursive: true })
      const runGit = vi.fn((_cmd: string, _args: string[]) => '')
      expect(removeWorktree(root, { path: target, branch: 'demo' }, { runGit })).toBe(true)
      expect(runGit).toHaveBeenCalledWith('git', ['worktree', 'remove', '--force', target], expect.any(Object))
      const lines = log.mock.calls.map(call => String(call[0]))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(
        `INFO ip=unknown action=worktree_remove path=${JSON.stringify(target)} branch="demo" elapsed_ms=`,
      )
      expect(lines[0]).toMatch(/elapsed_ms=\d+$/)
    } finally {
      log.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('logs a structured error event when git worktree remove refuses without timing out', () => {
    const root = tempRepo()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const target = join(root, '.worktrees', 'demo')
      mkdirSync(target, { recursive: true })
      writeFileSync(join(target, 'marker.txt'), 'keep')
      const runGit = vi.fn(() => {
        throw new Error('fatal: worktree is locked')
      })
      expect(removeWorktree(root, { path: target, branch: 'demo' }, { runGit })).toBe(false)
      expect(runGit).toHaveBeenCalledTimes(1)
      expect(existsSync(join(target, 'marker.txt'))).toBe(true)
      const lines = log.mock.calls.map(call => String(call[0]))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(
        'ERROR ip=unknown action=worktree_remove_error ' +
          `path=${JSON.stringify(target)} branch="demo" error="fatal: worktree is locked" elapsed_ms=`,
      )
      expect(lines[0]).toMatch(/elapsed_ms=\d+$/)
    } finally {
      log.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('runs git worktree prune after the rmSync timeout fallback', () => {
    const root = tempRepo()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const target = join(root, '.worktrees', 'demo')
      mkdirSync(target, { recursive: true })
      writeFileSync(join(target, 'marker.txt'), 'remove me')
      const calls: string[][] = []
      const runGit = (_cmd: string, args: string[]) => {
        calls.push(args)
        if (args[0] === 'worktree' && args[1] === 'remove') {
          throw Object.assign(new Error('timed out'), { signal: 'SIGTERM' })
        }
        return ''
      }
      expect(removeWorktree(root, { path: target, branch: 'demo' }, { timeoutMs: 1, runGit })).toBe(true)
      expect(existsSync(target)).toBe(false)
      expect(calls).toEqual([
        ['worktree', 'remove', '--force', target],
        ['worktree', 'prune'],
      ])
      const lines = log.mock.calls.map(call => String(call[0]))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(
        `INFO ip=unknown action=worktree_remove_fallback path=${JSON.stringify(target)} branch="demo" elapsed_ms=`,
      )
      expect(lines[0]).toMatch(/elapsed_ms=\d+$/)
    } finally {
      log.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('logs the prune failure in the timeout fallback once before returning false', () => {
    const root = tempRepo()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const target = join(root, '.worktrees', 'demo')
      mkdirSync(target, { recursive: true })
      const runGit = (_cmd: string, args: string[]) => {
        if (args[0] === 'worktree' && args[1] === 'remove') {
          throw Object.assign(new Error('timed out'), { signal: 'SIGTERM' })
        }
        throw new Error('prune refused')
      }
      expect(removeWorktree(root, { path: target, branch: 'demo' }, { timeoutMs: 1, runGit })).toBe(false)
      const lines = log.mock.calls.map(call => String(call[0]))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(
        'ERROR ip=unknown action=worktree_remove_fallback_error ' +
          `path=${JSON.stringify(target)} branch="demo" error="prune refused" elapsed_ms=`,
      )
      expect(lines[0]).toMatch(/elapsed_ms=\d+$/)
    } finally {
      log.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('forwards branch through removeWorktreeAndBranch into the removal log', () => {
    const root = tempRepo()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root, stdio: 'pipe' })
      execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root, stdio: 'pipe' })
      writeFileSync(join(root, 'seed.txt'), 'seed')
      execFileSync('git', ['add', 'seed.txt'], { cwd: root, stdio: 'pipe' })
      execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: root, stdio: 'pipe' })
      const target = join(root, '.worktrees', 'demo')
      execFileSync('git', ['worktree', 'add', '-q', '-b', 'demo', target], { cwd: root, stdio: 'pipe' })
      expect(removeWorktreeAndBranch(root, target, 'demo')).toEqual({ removed: true, branchDeleted: true })
      const lines = log.mock.calls.map(call => String(call[0]))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(
        `INFO ip=unknown action=worktree_remove path=${JSON.stringify(target)} branch="demo" elapsed_ms=`,
      )
      expect(lines[0]).toMatch(/elapsed_ms=\d+$/)
    } finally {
      log.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

type TerminateResult = { killed: { pid: number }[]; skipped: { pid: number | null; reason: string }[] }

// /proc-gated: the terminate helper resolves process roots through /proc,
// which only exists on Linux. Elsewhere the scan is unreadable by design, so
// the whole group is skipped rather than each case marked individually —
// skipped cases are a documented coverage gap, not a silent pass.
describe.skipIf(!existsSync('/proc'))('terminateProcessesInPath', () => {
  it('terminates a spawned sleeper rooted in the target dir', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'terminate-probe-'))
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: dir })
    const pid = child.pid
    if (pid === undefined) {
      child.kill('SIGKILL')
      rmSync(dir, { recursive: true, force: true })
      throw new Error('sleeper failed to spawn')
    }
    try {
      const { killed, skipped } = (await terminateProcessesInPath(dir, { graceMs: 50 })) as TerminateResult
      expect(skipped).toEqual([])
      expect(killed.map(k => k.pid)).toContain(pid)
      let alive = true
      try {
        process.kill(pid, 0)
      } catch {
        alive = false
      }
      expect(alive).toBe(false)
    } finally {
      try {
        process.kill(pid, 'SIGKILL')
      } catch (error) {
        expect(['ESRCH', 'EPERM']).toContain((error as NodeJS.ErrnoException).code)
      }
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('is a no-op when nothing is rooted in the target dir', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'terminate-empty-'))
    try {
      const { killed, skipped } = (await terminateProcessesInPath(dir, { graceMs: 10 })) as TerminateResult
      expect(killed).toEqual([])
      expect(skipped).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('escalates to SIGKILL when a process ignores SIGTERM', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'terminate-ignore-'))
    const child = spawn(process.execPath, ['-e', "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"], {
      cwd: dir,
    })
    const pid = child.pid
    if (pid === undefined) {
      child.kill('SIGKILL')
      rmSync(dir, { recursive: true, force: true })
      throw new Error('sleeper failed to spawn')
    }
    try {
      // Let the child install its SIGTERM handler before the scan signals it.
      await new Promise(resolve => setTimeout(resolve, 100))
      const { killed, skipped } = (await terminateProcessesInPath(dir, { graceMs: 50 })) as TerminateResult
      expect(skipped).toEqual([])
      expect(killed.map(k => k.pid)).toContain(pid)
      let alive = true
      try {
        process.kill(pid, 0)
      } catch {
        alive = false
      }
      expect(alive).toBe(false)
    } finally {
      try {
        process.kill(pid, 'SIGKILL')
      } catch (error) {
        expect(['ESRCH', 'EPERM']).toContain((error as NodeJS.ErrnoException).code)
      }
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
