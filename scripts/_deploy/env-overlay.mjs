#!/usr/bin/env node
// _deploy/env-overlay.mjs — persist a single key into a gitignored env overlay
// file (line-preserving upsert), logging the save. Shared by the Vercel link
// prompt and the domain-conflict retry.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseEnvFile } from '../env-file.mjs'
import { logEvent } from '../log-event.mjs'
import { upsertEnvLine } from '../vercel-project.mjs'

export function persistEnvValue(file, label, key, value) {
  let current = ''
  try {
    current = String(parseEnvFile(file)[key] || '').trim()
  } catch (error) {
    logEvent({
      action: 'env_overlay_parse_error',
      details: { file, key, label, error: error?.message || String(error), level: 'ERROR' },
    })
    throw error
  }
  if (current === value) {
    return
  }
  let content = ''
  if (existsSync(file)) {
    try {
      content = readFileSync(file, 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        logEvent({
          action: 'env_overlay_read_error',
          details: { file, key, label, error: error?.message || String(error), level: 'ERROR' },
        })
        throw error
      }
    }
  }
  writeFileSync(file, upsertEnvLine(content, key, value))
  logEvent({ action: 'env_saved', details: { key, label } })
}
