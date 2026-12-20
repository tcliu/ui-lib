import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'

import { needsD1Bootstrap, parseD1TableNames, planD1Bootstrap, translateSchemaForD1 } from './d1-schema.mjs'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCHEMA_PATH = join(ROOT_DIR, 'sql', 'schema.sql')
// A project with no database ships no schema file: the assertions that read the
// app's own schema skip there instead of failing, so the shared suite runs in
// every app.
const hasSchema = existsSync(SCHEMA_PATH)
const schema = hasSchema ? readFileSync(SCHEMA_PATH, 'utf8') : ''

describe('translateSchemaForD1', () => {
  it('strips a caller-supplied schema qualifier and nothing otherwise', () => {
    const qualified = 'create table "myapp".widgets (id integer);\nselect "myapp".x;'
    expect(translateSchemaForD1(qualified, '"myapp".')).not.toContain('"myapp".')
    expect(translateSchemaForD1(qualified)).toContain('"myapp".')
  })
})

describe.skipIf(!hasSchema)('translateSchemaForD1 (app schema)', () => {
  it('strips Postgres-only types and defaults', () => {
    const ddl = translateSchemaForD1(schema)
    expect(ddl).not.toMatch(/timestamptz/i)
    expect(ddl).not.toMatch(/now\(\)/i)
    expect(ddl).toContain('create table if not exists app_meta (')
  })

  it('applies cleanly to SQLite with the app tables', () => {
    const db = new Database(':memory:')
    try {
      db.exec(translateSchemaForD1(schema))
      const tables = db
        .prepare(`select name from sqlite_master where type = 'table' order by name`)
        .all()
        .map(row => row.name)
        .sort()
      expect(tables).toEqual(['app_meta'])
    } finally {
      db.close()
    }
  })
})

describe('needsD1Bootstrap', () => {
  const required = ['app_meta']

  it('bootstraps a fresh or partial database', () => {
    expect(needsD1Bootstrap([], required)).toBe(true)
    expect(needsD1Bootstrap(['other'], required)).toBe(true)
  })

  it('skips a populated database', () => {
    expect(needsD1Bootstrap(['app_meta'], required)).toBe(false)
  })
})

describe.skipIf(!hasSchema)('planD1Bootstrap', () => {
  const requiredTables = ['app_meta']

  it('returns translated SQL only when bootstrapping', () => {
    const fresh = planD1Bootstrap({ schema, existingTables: [], requiredTables })
    expect(fresh.action).toBe('apply')
    expect(fresh.sql).toContain('create table')
    const populated = planD1Bootstrap({ schema, existingTables: ['app_meta'], requiredTables })
    expect(populated).toEqual({ action: 'skip', sql: '' })
  })
})

describe('parseD1TableNames', () => {
  it('reads table names from a D1 query result', () => {
    expect(
      parseD1TableNames(JSON.stringify([{ results: [{ name: 'app_meta' }, { name: 'other' }] }])),
    ).toEqual(['app_meta', 'other'])
    expect(parseD1TableNames([{ results: [{ name: 'app_meta' }] }])).toEqual(['app_meta'])
    expect(parseD1TableNames('[]')).toEqual([])
  })

  it('throws on non-JSON output', () => {
    expect(() => parseD1TableNames('not json')).toThrow(/parse/)
  })
})
