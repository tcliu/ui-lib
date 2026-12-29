#!/usr/bin/env node
// parity: app-owned — project database configuration

import { Pool } from '@neondatabase/serverless'
import { readFileSync } from 'node:fs'
import { errorMessage, logEvent } from './log-event.mjs'
import { parseEnvFile } from './env-file.mjs'
import { quoteIdentifier, toSqliteSql } from '../src/lib/server/sql-rewrite.mjs'
import { hasNeonSchema, neonSchemaPath } from './db-schema-path.mjs'

export { parseEnvFile, quoteIdentifier, toSqliteSql }
// Schema-source path helpers live in the dependency-free db-schema-path.mjs so
// the deploy interview can import them without the Neon driver.
export { hasNeonSchema, neonSchemaPath }

export function loadScriptEnv(env = process.env) {
  return {
    ...parseEnvFile('.env'),
    ...parseEnvFile('.env.local'),
    ...parseEnvFile('.env.vercel'),
    ...env,
  }
}

export function getDatabaseURL(env = process.env) {
  const loadedEnv = loadScriptEnv(env)
  return (loadedEnv.DATABASE_URL || '').trim()
}

export function resolveScriptProfile(env = process.env) {
  const explicit = (env.PROFILE || '').trim().toLowerCase()
  if (explicit === 'dev' || explicit === 'prod') return explicit

  const mergedProfile = (loadScriptEnv(env).PROFILE || '').trim().toLowerCase()
  if (mergedProfile === 'dev' || mergedProfile === 'prod') return mergedProfile

  return 'dev'
}

export function getSqlitePath(env = process.env) {
  const loadedEnv = loadScriptEnv(env)
  return (loadedEnv.SQLITE_PATH || '.data/dev.sqlite').trim()
}
export function getSchemaName(env = process.env) {
  const loadedEnv = loadScriptEnv(env)
  return (loadedEnv.SCHEMA_NAME || '').trim()
}
// Tables the schema apply verifies. An explicit `SCHEMA_VERIFY_TABLES` wins;
// otherwise the app's own schema file is the source of truth, so the check
// always matches the tables that app ships (never one hardcoded table name
// that only fits a single app). An app with no schema file verifies nothing.
export function getVerifyTables(env = process.env, root = undefined) {
  const raw = (loadScriptEnv(env).SCHEMA_VERIFY_TABLES || '').trim()
  if (raw) {
    const tables = raw
      .split(',')
      .map(name => name.trim())
      .filter(Boolean)
    if (tables.length > 0) return tables
  }
  return schemaTables(root)
}

// Tokenize enough SQL to find `create table` identifiers without matching
// comments, string literals, or quoted identifiers that merely contain the
// keywords as text.
function tokenizeSql(sql) {
  const tokens = []
  let i = 0
  while (i < sql.length) {
    const char = sql[i]
    const next = sql[i + 1]
    if (/\s/.test(char)) {
      i += 1
      continue
    }
    if (char === '-' && next === '-') {
      i += 2
      while (i < sql.length && sql[i] !== '\n') i += 1
      continue
    }
    if (char === '/' && next === '*') {
      let depth = 1
      i += 2
      while (i < sql.length && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth += 1
          i += 2
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth -= 1
          i += 2
        } else {
          i += 1
        }
      }
      continue
    }
    if (char === "'") {
      i += 1
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2
        } else if (sql[i] === "'") {
          i += 1
          break
        } else {
          i += 1
        }
      }
      continue
    }
    if (char === '$') {
      const tag = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i))
      if (tag) {
        const close = sql.indexOf(tag[0], i + tag[0].length)
        i = close === -1 ? sql.length : close + tag[0].length
        continue
      }
    }
    if (char === '"' || char === '`' || char === '[') {
      const closeChar = char === '[' ? ']' : char
      let value = ''
      i += 1
      while (i < sql.length) {
        if (sql[i] === closeChar) {
          if (closeChar !== ']' && sql[i + 1] === closeChar) {
            value += closeChar
            i += 2
            continue
          }
          i += 1
          break
        }
        value += sql[i]
        i += 1
      }
      tokens.push({ type: 'ident', value })
      continue
    }
    if (/[A-Za-z_]/.test(char)) {
      let value = char
      i += 1
      while (i < sql.length && /[A-Za-z0-9_$]/.test(sql[i])) {
        value += sql[i]
        i += 1
      }
      tokens.push({ type: 'word', value })
      continue
    }
    tokens.push({ type: 'symbol', value: char })
    i += 1
  }
  return tokens
}

function isWord(token, word) {
  return token?.type === 'word' && token.value.toLowerCase() === word
}

function isIdentifier(token) {
  return token && (token.type === 'word' || token.type === 'ident')
}

// Table names declared by the app's schema file, lowercased. Only `create
// table` statements count; indexes, inserts, comments, and string literals are
// ignored, and schema-qualified or quoted names resolve to the table identifier.
function schemaTables(root) {
  const schemaPath = neonSchemaPath(root)
  let sql
  try {
    sql = readFileSync(schemaPath, 'utf8')
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      logEvent({
        action: 'schema_tables_read_error',
        details: { path: schemaPath, error: errorMessage(error), level: 'WARN' },
      })
    }
    return []
  }
  const tokens = tokenizeSql(sql)
  const tables = []
  for (let i = 0; i < tokens.length; i++) {
    if (!isWord(tokens[i], 'create')) continue
    let cursor = i + 1
    if (isWord(tokens[cursor], 'temp') || isWord(tokens[cursor], 'temporary')) cursor += 1
    if (!isWord(tokens[cursor], 'table')) continue
    cursor += 1
    if (
      isWord(tokens[cursor], 'if') &&
      isWord(tokens[cursor + 1], 'not') &&
      isWord(tokens[cursor + 2], 'exists')
    ) {
      cursor += 3
    }
    if (!isIdentifier(tokens[cursor])) continue
    let name = tokens[cursor].value
    cursor += 1
    while (tokens[cursor]?.type === 'symbol' && tokens[cursor].value === '.' && isIdentifier(tokens[cursor + 1])) {
      name = tokens[cursor + 1].value
      cursor += 2
    }
    if (name) {
      tables.push(name.toLowerCase())
    }
    i = cursor - 1
  }
  return tables
}

// Host/database identifiers for log lines. Never returns credentials —
// only the hostname and path the operator needs to find the database.
export function describeDatabaseTarget(databaseURL) {
  try {
    const url = new URL(databaseURL)
    return {
      host: url.hostname || 'unknown',
      database: url.pathname.replace(/^\//, '') || 'unknown',
    }
  } catch {
    return { host: 'unknown', database: 'unknown' }
  }
}

export function createDbPool(env = process.env) {
  const databaseURL = getDatabaseURL(env)

  if (!databaseURL) {
    throw new Error('Missing DATABASE_URL for database access')
  }

  return new Pool({
    connectionString: databaseURL,
    max: 10,
  })
}
