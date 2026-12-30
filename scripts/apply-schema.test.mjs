// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { applyPostgresDdl, logUncaughtSchemaApplyError, splitSqlStatements } from './apply-schema.mjs'
import { resolveScriptProfile } from './db-config.mjs'

const SCRIPT_PATH = fileURLToPath(new URL('./apply-schema.mjs', import.meta.url))
const ENV_KEYS = ['PROFILE', 'SQLITE_PATH', 'DATABASE_URL', 'SCHEMA_NAME', 'SCHEMA_VERIFY_TABLES']

function withEnv(env, fn) {
  const saved = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]))
  for (const key of ENV_KEYS) delete process.env[key]
  for (const [key, value] of Object.entries(env)) if (value !== undefined) process.env[key] = value
  try {
    return fn()
  } finally {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
  }
}

function withFixtureDotenv(content, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'apply-schema-'))
  writeFileSync(join(dir, '.env'), content)
  const previousCwd = process.cwd()
  process.chdir(dir)
  try {
    return fn(dir)
  } finally {
    process.chdir(previousCwd)
    rmSync(dir, { recursive: true, force: true })
  }
}

function captureUncaughtError(fn) {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const previousExitCode = process.exitCode
  try {
    fn()
    return { line: String(log.mock.calls[0]?.[0] ?? ''), exitCode: process.exitCode }
  } finally {
    process.exitCode = previousExitCode
    log.mockRestore()
  }
}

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

describe('logUncaughtSchemaApplyError', () => {
  it('emits a structured ERROR event with profile, source, elapsed_ms, and error before setting exitCode', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const previousExitCode = process.exitCode
    try {
      logUncaughtSchemaApplyError(new Error('unexpected failure'))
      expect(process.exitCode).toBe(1)
      const line = String(log.mock.calls[0]?.[0] ?? '')
      expect(line).toMatch(/^.+ ERROR ip=unknown action=schema_apply_error /)
      expect(line).toContain(`profile=${JSON.stringify(resolveScriptProfile())}`)
      expect(line).toContain('source="sql/schema.sql"')
      expect(line).toMatch(/elapsed_ms=\d+/)
      expect(line).toContain('error="unexpected failure"')
    } finally {
      process.exitCode = previousExitCode
      log.mockRestore()
    }
  })

  it('stays failure-safe when profile resolution throws on malformed dotenv', () => {
    withEnv({}, () => {
      withFixtureDotenv('NOT_AN_ASSIGNMENT\n', () => {
        const { line, exitCode } = captureUncaughtError(() =>
          logUncaughtSchemaApplyError(new Error('original failure')),
        )
        expect(exitCode).toBe(1)
        expect(line).toMatch(/^.+ ERROR ip=unknown action=schema_apply_error /)
        expect(line).toContain('profile="unknown"')
        expect(line).toContain('Invalid dotenv syntax at .env:1')
        expect(line).toContain('error="original failure"')
        expect(line).toMatch(/elapsed_ms=\d+/)
      })
    })
  })

  it('includes dev sqlite_path and prod target identifiers without logging secrets', () => {
    const dev = withEnv({ PROFILE: 'dev', SQLITE_PATH: '/tmp/ui-lib-fixture/app.sqlite' }, () =>
      withFixtureDotenv('', () => captureUncaughtError(() => logUncaughtSchemaApplyError(new Error('dev failure')))),
    )
    expect(dev.exitCode).toBe(1)
    expect(dev.line).toContain('profile="dev"')
    expect(dev.line).toContain('sqlite_path="/tmp/ui-lib-fixture/app.sqlite"')

    const prod = withEnv(
      {
        PROFILE: 'prod',
        DATABASE_URL: 'postgres://user:supersecret@db.example.com:5432/app',
        SCHEMA_NAME: 'myschema',
      },
      () =>
        withFixtureDotenv('', () => captureUncaughtError(() => logUncaughtSchemaApplyError(new Error('prod failure')))),
    )
    expect(prod.exitCode).toBe(1)
    expect(prod.line).toContain('profile="prod"')
    expect(prod.line).toContain('db_host="db.example.com"')
    expect(prod.line).toContain('db_name="app"')
    expect(prod.line).toContain('schema="myschema"')
    expect(prod.line).not.toContain('supersecret')
    expect(prod.line).not.toContain('postgres://')
  })
})

describe('apply-schema CLI', () => {
  it('logs schema_apply_error and exits 1 when main() rejects on malformed dotenv', () => {
    withFixtureDotenv('NOT_AN_ASSIGNMENT\n', dir => {
      const result = spawnSync(process.execPath, [SCRIPT_PATH], {
        cwd: dir,
        env: { PATH: process.env.PATH, DATABASE_URL: 'postgres://user:supersecret@db.example.com:5432/app' },
        encoding: 'utf8',
      })
      expect(result.status).toBe(1)
      expect(result.stderr).toBe('')
      expect(result.stdout).toMatch(/ERROR ip=unknown action=schema_apply_error /)
      expect(result.stdout).toContain('profile="unknown"')
      expect(result.stdout).toContain('error="Invalid dotenv syntax at .env:1')
      expect(result.stdout).toMatch(/elapsed_ms=\d+/)
      expect(result.stdout).not.toContain('supersecret')
      expect(result.stdout).not.toContain('db.example.com')
    })
  })
})
