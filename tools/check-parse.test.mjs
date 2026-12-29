import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { collectFailures, collectFiles } from './check-parse.mjs'

function scratch(files) {
  const root = mkdtempSync(join(tmpdir(), 'check-parse-'))
  for (const [path, contents] of Object.entries(files)) {
    const abs = join(root, path)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, contents)
  }
  return root
}

describe('parse gate', () => {
  it('walks mjs and js modules under scripts and tools', () => {
    const root = scratch({
      'scripts/ok.mjs': 'export const ok = 1\n',
      'tools/nested/also.js': 'export const also = 1\n',
      'tests/ignored.mjs': 'export const ignored = 1\n',
      'src/ignored.js': 'export const ignored = 1\n',
    })
    expect(collectFiles(root)).toEqual(['scripts/ok.mjs', 'tools/nested/also.js'])
  })

  it('accepts modules that parse', () => {
    const root = scratch({
      'scripts/ok.mjs': 'export const ok = 1\n',
      'tools/ok.js': 'export const ok = 2\n',
    })
    expect(collectFailures(root)).toEqual([])
  })

  it('reports a duplicate top-level declaration in a script', () => {
    const root = scratch({ 'scripts/broken.mjs': 'const value = 1\nconst value = 2\n' })
    const failures = collectFailures(root)
    expect(failures).toHaveLength(1)
    expect(failures[0]?.file).toBe('scripts/broken.mjs')
    expect(failures[0]?.error).toMatch(/Identifier 'value' has already been declared/)
  })

  it('fails fast on the first broken module', () => {
    const root = scratch({
      'scripts/a.mjs': 'const value = 1\nconst value = 2\n',
      'tools/b.mjs': 'const other = 1\nconst other = 2\n',
    })
    const failures = collectFailures(root)
    expect(failures).toHaveLength(1)
    expect(failures[0]?.file).toBe('scripts/a.mjs')
  })
})
