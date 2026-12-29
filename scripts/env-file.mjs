#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs'

// Keys that are local tooling config and must never be synced to a deploy
// target: VERCEL_PROJECT is the CLI link slug (deploy.mjs only),
// CLOUDFLARE_PROJECT owns the Worker name (generator input only),
// CLOUDFLARE_API_TOKEN is the operator credential (read from `.env.local`/shell
// only, never a Worker var or secret), and APP_BASE_URL is read by local
// scripts only (deploy domain sync, heartbeat job URL) — no server module reads
// any of them at runtime.
export const LOCAL_ONLY_ENV_KEYS = new Set([
  'APP_BASE_URL',
  'VERCEL_PROJECT',
  'CLOUDFLARE_PROJECT',
  'CLOUDFLARE_API_TOKEN',
])

function envParseError(filePath, line, message) {
  const error = new Error(`Invalid dotenv syntax at ${filePath}:${line}: ${message}`)
  error.filePath = filePath
  error.line = line
  return error
}

function decodeDoubleQuotedEscape(char) {
  switch (char) {
    case 'n':
      return '\n'
    case 'r':
      return '\r'
    case 't':
      return '\t'
    case '"':
      return '"'
    case "'":
      return "'"
    case '\\':
      return '\\'
    case '$':
      return '$'
    default:
      return char
  }
}

function unquotedCommentIndex(value) {
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '#' && (i === 0 || /\s/.test(value[i - 1]))) {
      return i
    }
  }
  return -1
}

// Dependency-free dotenv parser shared by CLI scripts. db-config.mjs pulls in
// the Neon driver at import time, which deploy-only scripts must not pay for.
// Supports comments, `export KEY=value`, inline comments on unquoted values,
// double-quote escapes, and multiline quoted values; malformed assignments fail
// with `file:line` instead of being silently dropped.
export function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {}

  const content = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')
  const lines = content.split(/\r?\n/)
  const values = {}
  let index = 0
  while (index < lines.length) {
    const lineNumber = index + 1
    const rawLine = lines[index]
    index += 1
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    // A shell-style `export FOO=bar` is valid dotenv syntax; the prefix is
    // syntax, not part of the key, so a key would otherwise be stored as
    // "export FOO" and synced under a name no server reads.
    const assignment = trimmed.replace(/^export\s+/, '')
    const separatorIndex = assignment.indexOf('=')
    if (separatorIndex === -1) {
      throw envParseError(filePath, lineNumber, 'expected KEY=value assignment')
    }
    const key = assignment.slice(0, separatorIndex).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw envParseError(filePath, lineNumber, `invalid variable name ${JSON.stringify(key)}`)
    }
    const rest = assignment.slice(separatorIndex + 1).trimStart()
    let parsed
    if (rest.startsWith('"') || rest.startsWith("'")) {
      const quote = rest[0]
      let current = rest
      let position = 1
      let closed = false
      let value = ''
      while (true) {
        while (position < current.length) {
          const char = current[position]
          if (quote === '"' && char === '\\') {
            if (position + 1 >= current.length) {
              value += '\\'
              position += 1
              continue
            }
            value += decodeDoubleQuotedEscape(current[position + 1])
            position += 2
            continue
          }
          if (char === quote) {
            closed = true
            position += 1
            break
          }
          value += char
          position += 1
        }
        if (closed) break
        if (index >= lines.length) {
          const label = quote === '"' ? 'double' : 'single'
          throw envParseError(filePath, lineNumber, `unterminated ${label}-quoted value`)
        }
        value += '\n'
        current = lines[index]
        index += 1
        position = 0
      }
      const trailing = current.slice(position).trim()
      if (trailing && !trailing.startsWith('#')) {
        throw envParseError(filePath, lineNumber, 'unexpected characters after quoted value')
      }
      parsed = value
    } else {
      const commentIndex = unquotedCommentIndex(rest)
      parsed = (commentIndex === -1 ? rest : rest.slice(0, commentIndex)).trim()
    }
    values[key] = parsed
  }
  return values
}

// Parse a JSON file, returning `fallback` only when it is missing. A file that
// is present but malformed stops the run with the path and the parser message:
// silently degrading to "no data" turns a typo'd `package.json` or
// `.vercel/project.json` into a misleading "not linked" state.
export function readJsonFile(filePath, fallback = null) {
  let content
  try {
    content = readFileSync(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw error
  }
  try {
    return JSON.parse(content)
  } catch (error) {
    throw new Error(`Invalid JSON in ${filePath}: ${error.message}`)
  }
}
