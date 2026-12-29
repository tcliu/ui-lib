// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { applyPostgresDdl, splitSqlStatements } from './apply-schema.mjs'

describe('splitSqlStatements', () => {
  it('keeps semicolons inside comments, literals, and dollar-quoted bodies', () => {
    const sql = [
      "create table t (note text default 'a;b'); -- trailing; comment",
      'create function f() returns void language plpgsql as $$ begin perform 1; end $$;',
      'create index idx_t_note on t (note);',
    ].join('\n')
    expect(splitSqlStatements(sql)).toHaveLength(3)
  })
})

describe('applyPostgresDdl', () => {
  it('wraps schema setup and every statement in one transaction', async () => {
    const calls = []
    const client = {
      query: vi.fn(async sql => {
        calls.push(sql)
        return { rows: [] }
      }),
    }
    await applyPostgresDdl(client, ['create table a (id int)', 'create table b (id int)'], {
      schemaName: 'app',
    })
    expect(calls).toEqual([
      'begin',
      'create schema if not exists "app"',
      'set search_path to "app"',
      'create table a (id int)',
      'create table b (id int)',
      'commit',
    ])
  })

  it('rolls back the whole apply on a mid-script failure', async () => {
    const calls = []
    const failure = new Error('bad ddl')
    const client = {
      query: vi.fn(async sql => {
        calls.push(sql)
        if (sql === 'create table b (id int)') {
          throw failure
        }
        return { rows: [] }
      }),
    }
    await expect(
      applyPostgresDdl(client, ['create table a (id int)', 'create table b (id int)']),
    ).rejects.toThrow('bad ddl')
    expect(calls).toEqual([
      'begin',
      'create table a (id int)',
      'create table b (id int)',
      'rollback',
    ])
  })

  it('logs a rollback failure while preserving the original error', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const failure = new Error('bad ddl')
    const client = {
      query: vi.fn(async sql => {
        if (sql === 'bad statement') throw failure
        if (sql === 'rollback') throw new Error('rollback refused')
        return { rows: [] }
      }),
    }
    try {
      await expect(applyPostgresDdl(client, ['bad statement'])).rejects.toThrow('bad ddl')
      expect(log.mock.calls.map(call => String(call[0])).join('\n')).toMatch(/schema_apply_rollback_error/)
    } finally {
      log.mockRestore()
    }
  })
})
