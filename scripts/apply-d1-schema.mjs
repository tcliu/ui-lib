#!/usr/bin/env node
// Bootstraps the Cloudflare D1 schema from the app's `sql/schema.sql`
// (translated to SQLite DDL by d1-schema.mjs). Guarded by `planD1Bootstrap`:
// applies only when a required table is missing — a populated database is
// never wiped. Required tables and the schema qualifier derive from
// schema.sql itself (CREATE TABLE names; CREATE SCHEMA name), and D1 mode is
// explicit (`CLOUDFLARE_D1_DATABASE` must be set), so this file is identical
// in every app. Run by the Cloudflare deploy flow, or directly:
//   CLOUDFLARE_D1_DATABASE=<name> node scripts/apply-d1-schema.mjs
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { parseD1TableNames, planD1Bootstrap, translateSchemaForD1 } from './d1-schema.mjs'
import { parseEnvFile } from './env-file.mjs'
import {
  findD1DatabaseId,
  listD1Databases,
  queryD1Database,
  resolveD1DatabaseName,
} from './lib/cloudflare.mjs'
import { loadTargetFileEnv, seedCloudflareCredentials } from './lib/target-env.mjs'
import { errorMessage, logEvent } from './log-event.mjs'
import { failExit } from './_deploy/core.mjs'
import { ROOT as ROOT_DIR } from './lib/root.mjs'

const LIST_TABLES_SQL = "select name from sqlite_master where type = 'table'"

// Schema qualifier from `CREATE SCHEMA "name"` (`"name".`, or '' when the
// schema is unqualified). Pure so tests can assert it without network calls.
export function parseSchemaQualifier(schema) {
  const match = /create\s+schema\s+(?:if\s+not\s+exists\s+)?(?:"([^"]+)"|([A-Za-z_][\w$]*))/i.exec(
    String(schema || ''),
  )
  const name = match ? match[1] ?? match[2] : ''
  return name ? `"${name}".` : ''
}

// Table names from translated (qualifier-free) DDL: `CREATE TABLE [IF NOT
// EXISTS] name (`. Pure so tests can assert it without network calls.
export function parseSchemaTableNames(translatedSchema) {
  const names = []
  const pattern = /create\s+table\s+(?:temp\s+|temporary\s+)?(?:if\s+not\s+exists\s+)?(?:"([^"]+)"|([A-Za-z_][\w$]*))\s*\(/gi
  let match
  while ((match = pattern.exec(translatedSchema)) !== null) {
    names.push(match[1] ?? match[2])
  }
  return [...new Set(names)]
}

async function resolveDatabaseId(database) {
  const databases = await listD1Databases({ name: database })
  const id = findD1DatabaseId(databases, database)
  if (!id) {
    throw new Error(`D1 database ${database} was not found in the account.`)
  }
  return id
}

async function listExistingTables(databaseId) {
  const result = await queryD1Database(databaseId, LIST_TABLES_SQL)
  return parseD1TableNames(result)
}

async function applySchema(databaseId, sql) {
  await queryD1Database(databaseId, sql)
}

const startedAt = Date.now()

async function main() {
  const database = resolveD1DatabaseName(process.env)
  if (!database) {
    failExit('CLOUDFLARE_D1_DATABASE is empty: set it to the D1 database name to bootstrap.')
  }
  // Seed the API credentials the same way the deploy target and env sync do,
  // so a direct invocation authenticates from `.env.local`/`.env.cloudflare`
  // as well as the shell.
  const local = parseEnvFile(join(ROOT_DIR, '.env.local'))
  const accountIdEnv = { ...loadTargetFileEnv('cloudflare', ROOT_DIR), ...local }
  seedCloudflareCredentials({ token: local, accountId: accountIdEnv })
  const failSchema = (stage, error) => {
    logEvent({
      action: 'd1_schema_error',
      details: { database, stage, elapsed_ms: Date.now() - startedAt, error: errorMessage(error) },
    })
    failExit(error?.message || String(error))
  }
  let databaseId
  let existingTables
  try {
    databaseId = await resolveDatabaseId(database)
    existingTables = await listExistingTables(databaseId)
  } catch (error) {
    failSchema('read', error)
  }
  let schema
  try {
    schema = readFileSync(join(ROOT_DIR, 'sql', 'schema.sql'), 'utf8')
  } catch (error) {
    failSchema('read-file', error)
  }
  const qualifier = parseSchemaQualifier(schema)
  const plan = planD1Bootstrap({
    schema,
    existingTables,
    requiredTables: parseSchemaTableNames(translateSchemaForD1(schema, qualifier)),
    qualifier,
  })
  if (plan.action === 'skip') {
    logEvent({ action: 'd1_schema_skip', details: { database, reason: 'tables already carry the required schema' } })
    return
  }
  logEvent({ action: 'd1_schema_apply', details: { database, source: 'sql/schema.sql' } })
  try {
    await applySchema(databaseId, plan.sql)
  } catch (error) {
    failSchema('apply', error)
  }
  logEvent({ action: 'd1_schema_end', details: { database, elapsed_ms: Date.now() - startedAt } })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    logEvent({
      action: 'd1_schema_error',
      details: { stage: 'unexpected', elapsed_ms: Date.now() - startedAt, error: errorMessage(error) },
    })
    failExit(error.message)
  })
}
