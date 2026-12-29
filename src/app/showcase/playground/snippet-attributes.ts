// Shared snippet-tag attribute extractor for the showcase playground. A page
// whose Show-code seed renders a demo component tag uses this to write a
// compiled edit's recognized attributes back into playground state, so snippet
// edits surface in the props table's Value column. Pure string scanning (no
// compiler import), so it unit-tests without a browser.

import { unescapeAttr } from './snippet-build'

export type SnippetAttribute =
  { kind: 'string'; value: string } | { kind: 'expression'; value: string } | { kind: 'bare' }

// A quote inside an expression is escaped only by an odd run of backslashes
// immediately before it; an even run (`\\`) is a literal backslash and closes.
function isEscapedQuote(source: string, index: number): boolean {
  let backslashes = 0
  for (let k = index - 1; k >= 0 && source[k] === '\\'; k -= 1) {
    backslashes += 1
  }
  return backslashes % 2 === 1
}

// Find `<Tag` followed by a tag boundary, so `Chip` never matches
// `<ChipDropdown>` and the scan continues to a real later match.
function findTagStart(source: string, tag: string): number {
  const needle = `<${tag}`
  let from = 0
  while (from < source.length) {
    const start = source.indexOf(needle, from)
    if (start < 0) {
      return -1
    }
    const next = source[start + needle.length]
    if (next !== undefined && /[\s/>]/.test(next)) {
      return start
    }
    from = start + needle.length
  }
  return -1
}

// Extract the first `<Tag ... />` tag's attributes from snippet source.
// Returns null when no complete tag exists (a custom experiment the page must
// leave alone). The scan tracks quote/brace depth, so `=>` inside an expression
// never ends the tag early; a `bind:<name>={expr}` directive records its bound
// expression under the prop name, other directives are skipped, and spreads
// still bail out rather than syncing a partial picture.
export function extractComponentAttributes(source: string, tag: string): Map<string, SnippetAttribute> | null {
  const start = findTagStart(source, tag)
  if (start < 0) {
    return null
  }
  const attrs = new Map<string, SnippetAttribute>()
  const isWs = (ch: string): boolean => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r'
  const readValue = (index: number): { attr: SnippetAttribute; next: number } | null => {
    let k = index
    while (k < source.length && isWs(source[k]!)) {
      k += 1
    }
    const quote = source[k]
    if (quote === '"' || quote === "'") {
      // HTML attribute values carry their quotes as entities (`&quot;`), so
      // the next matching quote always closes the value even after a backslash.
      let end = k + 1
      while (end < source.length && source[end] !== quote) {
        end += 1
      }
      if (end >= source.length) {
        return null
      }
      return {
        attr: { kind: 'string', value: unescapeAttr(source.slice(k + 1, end)) },
        next: end + 1,
      }
    }
    if (source[k] === '{') {
      let depth = 0
      let m = k
      let openQuote: string | null = null
      while (m < source.length) {
        const ch = source[m]!
        if (openQuote) {
          if (ch === openQuote && !isEscapedQuote(source, m)) {
            openQuote = null
          }
        } else if (ch === '"' || ch === "'") {
          openQuote = ch
        } else if (ch === '{') {
          depth += 1
        } else if (ch === '}') {
          depth -= 1
          if (depth === 0) {
            break
          }
        }
        m += 1
      }
      if (depth !== 0) {
        return null
      }
      return {
        attr: { kind: 'expression', value: source.slice(k + 1, m).trim() },
        next: m + 1,
      }
    }
    return null
  }
  let i = start + 1 + tag.length
  while (i < source.length) {
    while (i < source.length && isWs(source[i]!)) {
      i += 1
    }
    if (source.startsWith('/>', i) || source[i] === '>') {
      return attrs
    }
    const name = /^[A-Za-z][A-Za-z0-9$]*/.exec(source.slice(i))?.[0]
    if (!name) {
      return null
    }
    i += name.length
    if (source[i] === ':') {
      // A Svelte directive (`bind:name={expr}`, `on:event|mod={handler}`, …).
      let k = i + 1
      const arg = /^[A-Za-z][A-Za-z0-9$-]*/.exec(source.slice(k))?.[0]
      if (!arg) {
        return null
      }
      k += arg.length
      while (source[k] === '|') {
        k += 1
        const modifier = /^[A-Za-z][A-Za-z0-9-]*/.exec(source.slice(k))?.[0]
        if (!modifier) {
          return null
        }
        k += modifier.length
      }
      let m = k
      while (m < source.length && isWs(source[m]!)) {
        m += 1
      }
      if (source[m] === '=') {
        const parsed = readValue(m + 1)
        if (!parsed) {
          return null
        }
        if (name === 'bind') {
          attrs.set(arg, parsed.attr)
        }
        i = parsed.next
        continue
      }
      // A valueless directive (e.g. `use:action`); `bind:name` is shorthand for
      // `bind:name={name}`.
      if (name === 'bind') {
        attrs.set(arg, { kind: 'expression', value: arg })
      }
      i = k
      continue
    }
    let j = i
    while (j < source.length && isWs(source[j]!)) {
      j += 1
    }
    if (source[j] !== '=') {
      // A bare attribute; the loop validates whatever follows.
      attrs.set(name, { kind: 'bare' })
      i = j
      continue
    }
    const parsed = readValue(j + 1)
    if (!parsed) {
      return null
    }
    attrs.set(name, parsed.attr)
    i = parsed.next
  }
  return null
}

// Read a script-local `let <name> = $state("...")` back out of snippet
// declarations (the shape demo builders emit via JSON.stringify). Returns null
// when absent or unparseable, so hand-written state the page did not author
// never syncs.
export function extractScriptValue(declarations: string, name = 'value'): string | null {
  const match = new RegExp(`let\\s+${name}\\s*=\\s*\\$state\\(\\s*("(?:[^"\\\\]|\\\\.)*")\\s*\\)`).exec(declarations)
  if (!match) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(match[1]!)
    return typeof parsed === 'string' ? parsed : null
  } catch {
    return null
  }
}

// Read a script-local `let <name> = $state(<number>)` back out of snippet
// declarations. Returns the literal source text so precision survives the
// round trip, or null when absent, non-numeric, or non-finite.
export function extractScriptNumber(declarations: string, name = 'value'): string | null {
  const match = new RegExp(
    `let\\s+${name}\\s*=\\s*\\$state\\(\\s*(-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?)\\s*\\)`,
    'i',
  ).exec(declarations)
  if (!match) {
    return null
  }
  return Number.isFinite(Number(match[1])) ? match[1]! : null
}

// Read a script-local `let <name> = $state(<const>)` JSON literal back out of
// snippet declarations (the shape demo builders emit for seeded collections and
// objects). `open` selects the literal's opening delimiter, so an array seed and
// an object seed share one quote/escape-aware balanced-bracket scan. Returns the
// parsed JSON (validate its shape at the call site), or null when absent,
// unbalanced, or unparseable, so hand-written state the page did not author
// never syncs.
export function extractScriptConst(
  declarations: string,
  name: string,
  open: '[' | '{' = '[',
): unknown | null {
  const close = open === '[' ? ']' : '}'
  const head = new RegExp(`let\\s+${name}\\s*=\\s*\\$state\\(\\s*\\${open}`).exec(declarations)
  if (!head) {
    return null
  }
  let depth = 0
  let openQuote: string | null = null
  let k = head.index + head[0].length - 1
  while (k < declarations.length) {
    const ch = declarations[k]!
    if (openQuote) {
      if (ch === '\\') {
        k += 2
        continue
      }
      if (ch === openQuote) {
        openQuote = null
      }
    } else if (ch === '"' || ch === "'") {
      openQuote = ch
    } else if (ch === open) {
      depth += 1
    } else if (ch === close) {
      depth -= 1
      if (depth === 0) {
        break
      }
    }
    k += 1
  }
  if (depth !== 0) {
    return null
  }
  try {
    return JSON.parse(declarations.slice(head.index + head[0].length - 1, k + 1))
  } catch {
    return null
  }
}

// An array seed: `let <name> = $state([...])`.
export function extractScriptJsonConst(declarations: string, name: string): unknown | null {
  return extractScriptConst(declarations, name, '[')
}
