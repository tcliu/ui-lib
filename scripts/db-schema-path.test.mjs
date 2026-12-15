import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { hasNeonSchema, neonSchemaPath, resolveSchemaApply } from './db-schema-path.mjs'

describe('resolveSchemaApply', () => {
  it('keeps a requested apply when the project ships a schema', () => {
    expect(resolveSchemaApply({ requested: 'yes', hasSchema: true })).toBe('yes')
  })

  it('skips a requested apply when the project ships no schema', () => {
    expect(resolveSchemaApply({ requested: 'yes', hasSchema: false })).toBe('skip')
  })

  it('passes a non-apply request through untouched', () => {
    expect(resolveSchemaApply({ requested: 'no', hasSchema: true })).toBe('no')
    expect(resolveSchemaApply({ requested: 'skip', hasSchema: false })).toBe('skip')
    expect(resolveSchemaApply({ requested: '', hasSchema: false })).toBe('')
  })
})

describe('neonSchemaPath', () => {
  it('points at sql/schema.sql under the root', () => {
    expect(neonSchemaPath('/repo')).toBe(join('/repo', 'sql', 'schema.sql'))
  })
})

describe('hasNeonSchema', () => {
  it('reports whether the project ships a schema file', () => {
    const root = mkdtempSync(join(tmpdir(), 'schema-path-'))
    expect(hasNeonSchema(root)).toBe(false)
    mkdirSync(join(root, 'sql'))
    writeFileSync(join(root, 'sql', 'schema.sql'), 'create table app_meta (key text);\n')
    expect(hasNeonSchema(root)).toBe(true)
  })
})
