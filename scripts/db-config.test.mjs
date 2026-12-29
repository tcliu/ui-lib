import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { hasNeonSchema, neonSchemaPath, getVerifyTables, quoteIdentifier, toSqliteSql } from './db-config.mjs'

describe('neonSchemaPath', () => {
  it('points at sql/schema.sql under the root', () => {
    expect(neonSchemaPath('/repo')).toBe(join('/repo', 'sql', 'schema.sql'))
  })
})

describe('hasNeonSchema', () => {
  it('detects a present schema file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'schema-present-'))
    mkdirSync(join(dir, 'sql'), { recursive: true })
    writeFileSync(join(dir, 'sql', 'schema.sql'), 'create table t (id integer);\n')
    expect(hasNeonSchema(dir)).toBe(true)
  })

  it('reports a missing schema file', () => {
    expect(hasNeonSchema(mkdtempSync(join(tmpdir(), 'schema-missing-')))).toBe(false)
  })
})

describe('getVerifyTables', () => {
  function schemaDir(sql) {
    const dir = mkdtempSync(join(tmpdir(), 'verify-tables-'))
    mkdirSync(join(dir, 'sql'), { recursive: true })
    writeFileSync(join(dir, 'sql', 'schema.sql'), sql)
    return dir
  }

  it('derives the tables from the app schema file', () => {
    const dir = schemaDir(
      [
        'create table if not exists users (id bigserial primary key);',
        'create table if not exists user_documents (id text not null);',
        'create index if not exists idx_users on users (id);',
      ].join('\n'),
    )
    expect(getVerifyTables({}, dir)).toEqual(['users', 'user_documents'])
  })

  it('lets an explicit list win over the schema file', () => {
    const dir = schemaDir('create table if not exists users (id bigserial primary key);')
    expect(getVerifyTables({ SCHEMA_VERIFY_TABLES: 'one, two' }, dir)).toEqual(['one', 'two'])
  })

  it('verifies nothing when the app has no schema file', () => {
    expect(getVerifyTables({}, mkdtempSync(join(tmpdir(), 'verify-empty-')))).toEqual([])
  })

  it('ignores commented/string/identifier text and resolves quoted schema-qualified tables', () => {
    const dir = schemaDir(
      [
        '-- create table commented_out (id int);',
        '/* create table block_fake (id int); */',
        "comment on table users is 'create table string_fake (id int)';",
        'alter table users add column "create table quoted_fake" text;',
        'create table "project-catalog".projects (id text primary key);',
        'create table if not exists users (id int);',
      ].join('\n'),
    )
    expect(getVerifyTables({}, dir)).toEqual(['projects', 'users'])
  })

  it('logs a read failure other than a missing schema file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'verify-unreadable-'))
    mkdirSync(join(dir, 'sql', 'schema.sql'), { recursive: true })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      expect(getVerifyTables({}, dir)).toEqual([])
      expect(log.mock.calls.map(call => String(call[0])).join('\n')).toMatch(/schema_tables_read_error/)
    } finally {
      log.mockRestore()
    }
  })
})

describe('quoteIdentifier', () => {
  it('quotes a regular identifier', () => {
    expect(quoteIdentifier('public')).toBe('"public"')
  })

  it('escapes an embedded double quote by doubling it', () => {
    expect(quoteIdentifier('we"ird')).toBe('"we""ird"')
  })

  it('rejects an empty or NUL-containing identifier', () => {
    expect(() => quoteIdentifier('')).toThrow()
    expect(() => quoteIdentifier('a\u0000b')).toThrow()
  })
})

describe('toSqliteSql', () => {
  // Regression guard: the Postgres-token rewrite must not touch string
  // literals, quoted identifiers or comments that merely contain those words.
  it('rewrites postgres tokens but leaves literals, identifiers and comments intact', () => {
    const sql = [
      '-- bigserial in a line comment survives',
      "create table t (id bigserial primary key, note text default 'bigserial here');",
      '/* current_timestamp in a block comment survives */',
      'alter table t alter column a set default current_timestamp;',
      'comment on column t."bigserial" is \'quoted identifier\';',
    ].join('\n')
    const out = toSqliteSql(sql)
    expect(out).toContain('-- bigserial in a line comment survives')
    expect(out).toContain("'bigserial here'")
    expect(out).toContain('/* current_timestamp in a block comment survives */')
    expect(out).toContain('"bigserial"')
    expect(out).toContain('id integer primary key')
    expect(out).toContain("strftime('%Y-%m-%dT%H:%M:%fZ','now')")
  })
})
