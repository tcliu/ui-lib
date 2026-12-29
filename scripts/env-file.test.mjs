import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { readJsonFile, parseEnvFile } from './env-file.mjs'

function scratchFile(name, contents) {
  const dir = mkdtempSync(join(tmpdir(), 'env-file-'))
  const path = join(dir, name)
  writeFileSync(path, contents)
  return path
}

describe('readJsonFile', () => {
  it('parses a present JSON file', () => {
    expect(readJsonFile(scratchFile('package.json', '{"name":"x"}'))).toEqual({ name: 'x' })
  })

  it('returns the fallback when the file is absent', () => {
    expect(readJsonFile(join(tmpdir(), 'definitely-absent.json'), {})).toEqual({})
    expect(readJsonFile(join(tmpdir(), 'definitely-absent.json'))).toBeNull()
  })

  it('stops the run on a present but malformed file, naming the path', () => {
    const path = scratchFile('broken.json', '{"name":')
    expect(() => readJsonFile(path)).toThrow(/Invalid JSON in /)
    expect(() => readJsonFile(path)).toThrow(path)
  })
})

describe('parseEnvFile', () => {
  it('reads plain, quoted, and commented entries', () => {
    const path = scratchFile(
      '.env',
      ['# comment', '', 'PLAIN=value', 'DQUOTED="two words"', "SQUOTED='single'", 'EMPTY='].join('\n'),
    )
    expect(parseEnvFile(path)).toEqual({
      PLAIN: 'value',
      DQUOTED: 'two words',
      SQUOTED: 'single',
      EMPTY: '',
    })
  })

  it('drops the shell-style export prefix from the key', () => {
    // `export FOO=bar` is valid dotenv syntax; keeping the prefix would sync a
    // variable named "export FOO" that no runtime reads.
    expect(parseEnvFile(scratchFile('.env', 'export TOKEN=abc\n'))).toEqual({ TOKEN: 'abc' })
  })

  it('accepts inline comments, escapes, and multiline quoted values', () => {
    const path = scratchFile(
      '.env',
      [
        'PLAIN=value # trailing comment',
        'HASH=value#kept',
        'DQUOTED="line1\\nline2\\t\\"quoted\\" \\\\ end" # comment',
        'SQUOTED=\'literal\\n#kept\' # comment',
        'MULTI="first',
        'second"',
        'EMPTY_COMMENT= # only a comment',
      ].join('\n'),
    )
    expect(parseEnvFile(path)).toEqual({
      PLAIN: 'value',
      HASH: 'value#kept',
      DQUOTED: 'line1\nline2\t"quoted" \\ end',
      SQUOTED: 'literal\\n#kept',
      MULTI: 'first\nsecond',
      EMPTY_COMMENT: '',
    })
  })

  it('fails fast with file:line on malformed assignments and unclosed quotes', () => {
    const badLine = scratchFile('.env', 'GOOD=1\nnot-an-assignment\n')
    expect(() => parseEnvFile(badLine)).toThrow(new RegExp(`${badLine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:2`))
    const badKey = scratchFile('.env', '=orphan\n')
    expect(() => parseEnvFile(badKey)).toThrow(/:1:/)
    const unclosed = scratchFile('.env', 'GOOD=1\nBAD="unterminated\n')
    expect(() => parseEnvFile(unclosed)).toThrow(/:2:.*unterminated double-quoted/)
    const trailing = scratchFile('.env', 'BAD="value" extra\n')
    expect(() => parseEnvFile(trailing)).toThrow(/:1:.*unexpected characters/)
  })

  it('returns empty for comments/blank lines and a missing file', () => {
    expect(parseEnvFile(scratchFile('.env', '# comment\n\n  # another\n'))).toEqual({})
    expect(parseEnvFile(join(tmpdir(), 'definitely-absent.env'))).toEqual({})
  })
})
