#!/usr/bin/env node
// db-schema-path.mjs — SQL schema-source path helpers, free of the Neon
// dependency so callers that are not DB clients (the deploy interview) can
// import them without installing `@neondatabase/serverless`.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { errorMessage, logEvent } from './log-event.mjs'
import { ROOT } from './lib/root.mjs'

// Absolute path of the schema source both apply flows read (apply-schema.mjs
// for Neon/SQLite, apply-d1-schema.mjs for D1). `root` is injectable so tests
// can point at a fixture dir; production callers omit it (repo root).
export function neonSchemaPath(root = ROOT) {
  return join(root, 'sql', 'schema.sql')
}

// Whether there is a schema file to apply: without one the deploy interview
// skips the apply-schema question instead of asking it.
export function hasNeonSchema(root) {
  try {
    return existsSync(neonSchemaPath(root))
  } catch (error) {
    logEvent({
      action: 'schema_path_check_error',
      details: { root, error: errorMessage(error), level: 'WARN' },
    })
    return false
  }
}

// Settle a requested schema apply against the project's own files. A project
// that ships no `sql/schema.sql` has no database to set up, so a requested yes
// becomes the same `skip` the interview records: the deploy continues and no
// apply script runs, instead of failing on the missing file.
export function resolveSchemaApply({ requested = '', hasSchema = false } = {}) {
  if (requested !== 'yes' || hasSchema) return requested
  return 'skip'
}
