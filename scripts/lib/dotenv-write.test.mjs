import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { parseEnvFile } from '../env-file.mjs'
import { formatEnvValue, writeEnvLine } from './dotenv-write.mjs'

function parseWritten(content) {
  const dir = mkdtempSync(join(tmpdir(), 'dotenv-write-'))
  const path = join(dir, '.env')
  writeFileSync(path, content)
  return parseEnvFile(path)
}

function roundTrip(value) {
  return parseWritten(writeEnvLine('OTHER=one\n', 'VALUE', value)).VALUE
}

describe('formatEnvValue', () => {
  it('keeps safe values bare', () => {
    expect(formatEnvValue('ui-lib')).toBe('ui-lib')
    expect(formatEnvValue('https://example.com/path?x=1')).toBe('https://example.com/path?x=1')
    expect(formatEnvValue('')).toBe('')
  })

  it('quotes and escapes values that would corrupt a dotenv line', () => {
    expect(formatEnvValue('two words')).toBe('"two words"')
    expect(formatEnvValue('line1\nline2')).toBe('"line1\\nline2"')
    expect(formatEnvValue('say "hi"')).toBe('"say \\"hi\\""')
    expect(formatEnvValue('a\\b')).toBe('"a\\\\b"')
    expect(formatEnvValue('value # comment')).toBe('"value # comment"')
  })
})

describe('writeEnvLine round-trip', () => {
  it('round-trips tricky values through parseEnvFile', () => {
    for (const value of [
      'ui-lib',
      'two words',
      'line1\nline2',
      'carriage\rreturn',
      'tab\there',
      'say "hi" and \'bye\'',
      'back\\slash',
      'hash # stays',
      '  padded  ',
      '',
    ]) {
      expect(roundTrip(value), JSON.stringify(value)).toBe(value)
    }
  })

  it('replaces an existing entry with an escaped value', () => {
    const content = writeEnvLine('VALUE=old\n', 'VALUE', 'new\nline')
    expect(content).toBe('VALUE="new\\nline"\n')
  })

  it('updates an exported key with default options', () => {
    const content = writeEnvLine('# header\nexport VALUE=old\nOTHER=keep\n', 'VALUE', 'new\nline')
    expect(content).toBe('# header\nVALUE="new\\nline"\nOTHER=keep\n')
    const parsed = parseWritten(content)
    expect(parsed.VALUE).toBe('new\nline')
    expect(parsed.OTHER).toBe('keep')
  })

  it('collapses duplicate exported entries when dedupe is set', () => {
    const content = writeEnvLine(
      '# header\nexport VALUE=old\nOTHER=keep\nexport VALUE=duplicate\n',
      'VALUE',
      'new\nline',
      { dedupe: true },
    )
    expect(content).toBe('# header\nVALUE="new\\nline"\nOTHER=keep\n')
    const parsed = parseWritten(content)
    expect(parsed.VALUE).toBe('new\nline')
    expect(parsed.OTHER).toBe('keep')
  })

  it('removes exported entries when removeNull is set', () => {
    const content = writeEnvLine('# header\nexport VALUE=old\nOTHER=keep\nexport VALUE=duplicate\n', 'VALUE', null, {
      removeNull: true,
    })
    expect(content).toBe('# header\nOTHER=keep\n')
    const parsed = parseWritten(content)
    expect(parsed.VALUE).toBeUndefined()
    expect(parsed.OTHER).toBe('keep')
  })
})
