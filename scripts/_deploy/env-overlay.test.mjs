// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { persistEnvValue } from './env-overlay.mjs'

const fsHooks = vi.hoisted(() => ({ nativeRead: null, onWrite: null, readFileSync: null }))
vi.mock('node:fs', async importOriginal => {
  const actual = await importOriginal()
  fsHooks.nativeRead = actual.readFileSync
  return {
    ...actual,
    readFileSync: (...args) => (fsHooks.readFileSync ? fsHooks.readFileSync(...args) : actual.readFileSync(...args)),
    writeFileSync: (...args) => {
      fsHooks.onWrite?.(...args)
      return actual.writeFileSync(...args)
    },
  }
})

describe('persistEnvValue', () => {
  afterEach(() => {
    fsHooks.onWrite = null
    fsHooks.readFileSync = null
    vi.restoreAllMocks()
  })

  it('upserts the key without rewriting surrounding lines', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = join(mkdtempSync(join(tmpdir(), 'env-overlay-')), '.env.vercel')
    const initial = '# comment\nOTHER=keep\nVERCEL_PROJECT=old\n'
    writeFileSync(file, initial)
    persistEnvValue(file, '.env.vercel', 'VERCEL_PROJECT', 'new')
    expect(readFileSync(file, 'utf8')).toBe('# comment\nOTHER=keep\nVERCEL_PROJECT=new\n')
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toContain('action=env_saved')
  })

  it('fails before mutating when the overlay has invalid dotenv syntax', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = join(mkdtempSync(join(tmpdir(), 'env-overlay-')), '.env.vercel')
    const initial = 'VERCEL_PROJECT=old\nBAD LINE\n'
    writeFileSync(file, initial)
    expect(() => persistEnvValue(file, '.env.vercel', 'VERCEL_PROJECT', 'new')).toThrow(
      `Invalid dotenv syntax at ${file}:2: expected KEY=value assignment`,
    )
    expect(readFileSync(file, 'utf8')).toBe(initial)
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toContain(
      'ERROR ip=unknown action=env_overlay_parse_error ' +
        `file=${JSON.stringify(file)} key="VERCEL_PROJECT" label=".env.vercel" ` +
        `error=${JSON.stringify(`Invalid dotenv syntax at ${file}:2: expected KEY=value assignment`)}`,
    )
  })

  it('does not rewrite the file or log a save when the value is unchanged', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = join(mkdtempSync(join(tmpdir(), 'env-overlay-')), '.env.vercel')
    const initial = '# comment\nOTHER=keep\nVERCEL_PROJECT=new\n'
    writeFileSync(file, initial)
    const onWrite = vi.fn()
    fsHooks.onWrite = onWrite
    persistEnvValue(file, '.env.vercel', 'VERCEL_PROJECT', 'new')
    expect(onWrite).not.toHaveBeenCalled()
    expect(readFileSync(file, 'utf8')).toBe(initial)
    expect(log).not.toHaveBeenCalled()
  })

  it('creates a missing overlay file with the key appended', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = join(mkdtempSync(join(tmpdir(), 'env-overlay-')), '.env.vercel')
    persistEnvValue(file, '.env.vercel', 'VERCEL_PROJECT', 'demo')
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file, 'utf8')).toBe('VERCEL_PROJECT=demo\n')
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toContain('action=env_saved')
  })

  it('logs and rethrows a non-ENOENT read failure without writing', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = join(mkdtempSync(join(tmpdir(), 'env-overlay-')), '.env.vercel')
    const initial = 'VERCEL_PROJECT=old\n'
    writeFileSync(file, initial)
    const readError = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
    let reads = 0
    fsHooks.readFileSync = (...args) => {
      reads += 1
      if (reads === 2) {
        throw readError
      }
      return fsHooks.nativeRead(...args)
    }
    const onWrite = vi.fn()
    fsHooks.onWrite = onWrite
    expect(() => persistEnvValue(file, '.env.vercel', 'VERCEL_PROJECT', 'new')).toThrow(readError)
    expect(reads).toBe(2)
    expect(onWrite).not.toHaveBeenCalled()
    expect(fsHooks.nativeRead(file, 'utf8')).toBe(initial)
    expect(log.mock.calls.map(call => String(call[0])).join('\n')).toContain(
      'ERROR ip=unknown action=env_overlay_read_error ' +
        `file=${JSON.stringify(file)} key="VERCEL_PROJECT" label=".env.vercel" ` +
        `error=${JSON.stringify('EACCES: permission denied')}`,
    )
  })
})
