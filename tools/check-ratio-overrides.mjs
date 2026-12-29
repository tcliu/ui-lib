#!/usr/bin/env node

// Gate: every ratio-driven component exposes a partial `ratios` override and
// its showcase page offers the matching ratio control.
//
// A component participates when it derives size-scaled metrics from a shared
// ratio set (or calls one of the shared metric helpers). For those components:
// - the component source declares a `ratios?: ...` prop (or inherits the
//   shared `FieldChromeProps<R>` contract);
// - a registered showcase page exposes a `componentRatiosField` (or explicit
//   `ratios` row);
// - its demo-snippet builder emits the applied override through
//   `ratiosAttrLine` / `ratiosAttributeFragment`.
//
// Internal components with no registered page still need the prop; no page
// requirement applies without a page. Run from the project root:
//   node tools/check-ratio-overrides.mjs
// Exit 1 on any violation.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const COMPONENTS_ROOT = 'src/lib/components'
const SHOWCASE_INDEX = 'src/app/showcase/index/showcase-components.ts'
const PAGES_ROOT = 'src/routes/components'
const SKIP_COMPONENTS = new Set(['Icons'])

// A ratio-driven component computes at least one metric through a shared
// helper or declares/imports a ratio set. This stays intentionally broad so a
// new sized control cannot opt out of the override contract by accident.
const RATIO_USAGE =
  /\b(?:dimensionMetrics|resolveClearMetrics|editorMetrics|sizeVarStyle|structureStyle)\s*\(|\b[A-Z][A-Z0-9_]*_RATIOS\b/

const RATIOS_ROW = /componentRatiosField\s*\(|name:\s*ratios\b/
const RATIOS_NAMED_ROW = /name:\s*['"]ratios['"]/

const RATIOS_ATTR_CALL = /\b(?:ratiosAttrLine|ratiosAttributeFragment)\s*\(/g

// Remove comments and HTML comments while keeping string contents, for checks
// that must match a literal property key such as `name: 'ratios'`.
function stripComments(source) {
  let out = ''
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    const next = source[i + 1]
    if (c === '<' && source.startsWith('<!--', i)) {
      i += 4
      while (i < source.length && !(source[i] === '-' && source[i + 1] === '-' && source[i + 2] === '>')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i += 2
      continue
    }
    if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++
      out += '\n'
      continue
    }
    if (c === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i++
      continue
    }
    out += c
  }
  return out
}

// Remove comments, string contents, and regex literals so prose, notes, and
// markup cannot satisfy a source check meant for real declarations and calls.
export function stripCommentsAndStrings(source) {
  let out = ''
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    const next = source[i + 1]
    if (c === '<' && source.startsWith('<!--', i)) {
      i += 4
      while (i < source.length && !(source[i] === '-' && source[i + 1] === '-' && source[i + 2] === '>')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i += 2
      continue
    }
    if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++
      out += '\n'
      continue
    }
    if (c === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i++
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      const quote = c
      out += quote
      i++
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\') {
          i += 2
          continue
        }
        if (source[i] === '\n') out += '\n'
        i++
      }
      if (i < source.length) out += source[i]
      continue
    }
    if (c === '/' && startsRegex(source, i)) {
      i++
      let inClass = false
      while (i < source.length) {
        const ch = source[i]
        if (ch === '\\') {
          i += 2
          continue
        }
        if (ch === '\n') break
        if (ch === '[') inClass = true
        else if (ch === ']') inClass = false
        else if (ch === '/' && !inClass) break
        i++
      }
      while (i + 1 < source.length && /[a-z]/i.test(source[i + 1])) i++
      out += ' '
      continue
    }
    out += c
  }
  return out
}

function startsRegex(source, index) {
  let j = index - 1
  while (j >= 0 && /\s/.test(source[j])) j--
  if (j < 0) return true
  const prev = source[j]
  if ('([{,;:=!?&|+-*%^~'.includes(prev)) return true
  if (prev === '>') return source[j - 1] === '='
  if (/[\w$]/.test(prev)) {
    let k = j
    while (k >= 0 && /[\w$]/.test(source[k])) k--
    const word = source.slice(k + 1, j + 1)
    return [
      'return',
      'case',
      'throw',
      'typeof',
      'instanceof',
      'in',
      'of',
      'yield',
      'await',
      'delete',
      'void',
      'new',
      'else',
      'do',
    ].includes(word)
  }
  return false
}

// The ratio helper's result must reach emitted markup, not sit in a discarded
// call: accept a call inside a returned expression or one assigned to a
// variable/array later referenced by the emitted text.
export function emitsRatiosAttribute(source, rawSource = source) {
  const usedTwice = name => {
    const pattern = new RegExp(`\\b${name}\\b`, 'g')
    return (rawSource.match(pattern) ?? []).length > 1
  }
  RATIOS_ATTR_CALL.lastIndex = 0
  for (const match of source.matchAll(RATIOS_ATTR_CALL)) {
    const index = match.index ?? 0
    const before = source.slice(0, index)
    const lineStart = before.lastIndexOf('\n') + 1
    const line = before.slice(lineStart) + source.slice(index, source.indexOf('\n', index))
    if (/^\s*import\b/.test(line)) continue
    // Check every array literal enclosing the call (including ternary branches
    // like `...(ratios ? [fragment(ratios)] : [])`).
    let depth = 0
    for (let j = index - 1; j >= 0; j--) {
      const ch = source[j]
      if (ch === ']') depth++
      else if (ch === '[') {
        if (depth > 0) {
          depth--
          continue
        }
        const prefix = source.slice(0, j)
        if (/\breturn\s*$/.test(prefix.trimEnd())) return true
        const assign = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n;]+)?=\s*$/.exec(prefix)
        if (assign && usedTwice(assign[1])) return true
      }
    }
    // A fragment helper assigned to a variable and interpolated later in a
    // template is emitted even outside an array literal (the template text is
    // stripped from `source`, so check the raw source for a second reference).
    const statementStart = Math.max(before.lastIndexOf(';'), before.lastIndexOf('}'), before.lastIndexOf('{'))
    const segment = before.slice(statementStart + 1)
    const assignments = [...segment.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n;]+)?=[\s\S]*$/g)]
    const name = assignments.at(-1)?.[1]
    if (name && usedTwice(name)) return true
  }
  return false
}

// A destructured `ratios` from `$props()` (or a props object reading
// `.ratios`) is the actual prop declaration; helper parameters and generic
// wrapper types alone do not prove the component exposes `ratios`.
export function hasRatiosProp(source) {
  const code = stripCommentsAndStrings(source)
  const destructure = code.match(/let\s*\{([\s\S]*?)\}\s*(?::[^=]*)?=\s*\$props\(\)/)
  if (destructure) {
    const body = destructure[1]
    let depth = 0
    let start = 0
    const entries = []
    for (let i = 0; i < body.length; i++) {
      const c = body[i]
      if (c === '(' || c === '[' || c === '{') depth++
      else if (c === ')' || c === ']' || c === '}') depth--
      else if (c === ',' && depth === 0) {
        entries.push(body.slice(start, i))
        start = i + 1
      }
    }
    entries.push(body.slice(start))
    if (entries.some(entry => /^\s*ratios\s*(?:[:=]|$)/.test(entry))) return true
  }
  if (/interface\s+\w+[^{]*\{[\s\S]*?\bratios\s*\?:/.test(code)) return true
  if (/type\s+\w+[^=]*=\s*(?:[^{]*&\s*)?\{[\s\S]*?\bratios\s*\?:/.test(code)) return true
  if (/\bFieldChromeProps\s*</.test(code)) return true
  return /\b[A-Za-z_$][\w$]*\s*=\s*\$props\(\)/.test(code) && /\.ratios\b/.test(code)
}

export function readShowcaseComponents(source) {
  return [...source.matchAll(/\{\s*slug:\s*'([^']+)',\s*name:\s*'([^']+)'\s*\}/g)].map(match => ({
    slug: match[1],
    component: match[2],
  }))
}

export function componentFiles(root) {
  const dir = join(root, COMPONENTS_ROOT)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter(name => name.endsWith('.svelte') && !name.includes('.harness.'))
    .sort()
    .map(name => ({ name, path: join(dir, name), component: name.replace(/\.svelte$/, '') }))
}

export function collectViolations(root) {
  const indexPath = join(root, SHOWCASE_INDEX)
  const pagesByComponent = new Map()
  if (existsSync(indexPath)) {
    const entries = readShowcaseComponents(readFileSync(indexPath, 'utf8'))
    for (const entry of entries) {
      if (SKIP_COMPONENTS.has(entry.component)) continue
      pagesByComponent.set(entry.component, entry.slug)
    }
  }

  const violations = []
  let ratioComponents = 0
  let pages = 0

  for (const file of componentFiles(root)) {
    const source = readFileSync(file.path, 'utf8')
    const code = stripCommentsAndStrings(source)
    if (!RATIO_USAGE.test(code)) continue
    ratioComponents += 1
    if (!hasRatiosProp(source)) {
      violations.push({
        target: `components/${file.name}`,
        reason: 'ratio-driven component has no ratios prop',
      })
      continue
    }
    const slug = pagesByComponent.get(file.component)
    if (!slug) continue
    const pagePath = join(root, PAGES_ROOT, slug, '+page.svelte')
    if (!existsSync(pagePath)) {
      violations.push({ target: `components/${file.name}`, reason: `missing showcase page ${slug}` })
      continue
    }
    pages += 1
    const rawPageSource = readFileSync(pagePath, 'utf8')
    const pageSource = stripCommentsAndStrings(rawPageSource)
    // Imported page-local fields modules own the props rows on some pages.
    const fieldsSources = [rawPageSource]
    for (const [, names, specifier] of rawPageSource.matchAll(
      /import\s*\{([^}]+)\}\s*from\s*['"]\.\/([^'"]+)['"]/g,
    )) {
      if (!/\b\w*fields\w*\b/i.test(names)) continue
      for (const ext of ['.ts', '.js']) {
        const candidate = join(dirname(pagePath), `${specifier}${ext}`)
        if (existsSync(candidate)) fieldsSources.push(readFileSync(candidate, 'utf8'))
      }
    }
    const rowsSource = fieldsSources.map(stripCommentsAndStrings).join('\n')
    const rowsCommentsStripped = fieldsSources.map(stripComments).join('\n')
    if (!RATIOS_ROW.test(rowsSource) && !RATIOS_NAMED_ROW.test(rowsCommentsStripped)) {
      violations.push({ target: `routes/components/${slug}`, reason: 'ratio row is missing from the showcase page' })
    }
    if (!/\bratios\s*=/.test(pageSource)) {
      violations.push({ target: `routes/components/${slug}`, reason: 'ratio override is not wired into the demo' })
    }
    const snippetPath = join(root, PAGES_ROOT, slug, 'demo-snippet.ts')
    if (!existsSync(snippetPath)) {
      violations.push({
        target: `routes/components/${slug}`,
        reason: 'missing demo-snippet.ts',
      })
      continue
    }
    const snippetRaw = readFileSync(snippetPath, 'utf8')
    const snippetSource = stripCommentsAndStrings(snippetRaw)
    if (!emitsRatiosAttribute(snippetSource, snippetRaw)) {
      violations.push({
        target: `routes/components/${slug}`,
        reason: 'demo-snippet does not emit the ratio attribute',
      })
    }
  }

  return { ratioComponents, pages, violations }
}

export function formatReport({ ratioComponents, pages, violations }) {
  if (!violations.length) {
    return `ratio-overrides: ${ratioComponents} ratio surface(s), ${pages} showcase page(s) cover the ratios prop`
  }
  return [
    'ratio-overrides: ratio-driven components must expose and showcase their ratios:',
    ...violations.map(({ target, reason }) => `  - ${target}: ${reason}`),
  ].join('\n')
}

function main() {
  const root = process.argv[2] ?? process.cwd()
  let report
  try {
    report = collectViolations(root)
  } catch (error) {
    console.error(`ratio-overrides: ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
  const text = formatReport(report)
  if (report.violations.length) {
    console.error(text)
    process.exit(1)
  }
  console.log(text)
}

const isCli = process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href
if (isCli) main()
