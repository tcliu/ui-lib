// Show-code source for the Pagination demo section. Pure string building over
// the playground form state: the section regenerates the editor text from
// this, so the editor always shows the markup behind the demo above. The
// paging interaction state (total, pageSize, currentPage) reads from scope,
// so it has no sync write-back on the page.
import { enumAttrLine, escapeAttr, escapeText, sizeAttrLine, textAttrLine } from '#showcase/playground/snippet-build.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { PaginationRatioOverrides } from '#lib/components/Pagination.svelte'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import type { PaginationLabels } from '#lib/components/pagination-labels.js'
import {
  ALL_PAGE_SIZE_OPTION,
  DEFAULT_PAGE_SIZE_OPTIONS,
  type PageSizeOption,
  type PageSizeValue,
} from '#lib/components/pagination-options.js'

export { DEFAULT_PAGE_SIZE_OPTIONS }

export interface PaginationSnippetState {
  size: Staged<string>
  // The labels map applies only while its eye toggle is on, mirroring the
  // page (off omits the object prop, so each field falls back to i18n).
  labels: Staged<PaginationLabels>
  // The page-size choices read from scope; the eye omits the prop while off.
  pageSizeOptions: Staged<PageSizeOption[]>
  className: Staged<string>
  trailing: Staged<string>
  variant: Staged<string>
  ratios?: Staged<PaginationRatioOverrides>
}

export const STYLED_CLASS = 'rounded-lg border border-cyan-500/40 p-2'

// The preset label overrides behind the Labels control: selecting "Custom"
// fills every field, clearing removes them so each falls back to its i18n key.
export const CUSTOM_LABELS: PaginationLabels = {
  previous: 'Go back',
  next: 'Go forward',
  pageSize: 'Rows',
  current: 'Page number',
  nav: 'Results',
  all: 'All rows',
  pageOf: 'Page {page} of {total}',
}

// The label fields in declaration order, so the emitted object literal reads
// like the prop and a parse-back can round-trip every facet.
export const LABEL_FIELDS: (keyof PaginationLabels)[] = [
  'previous',
  'next',
  'pageSize',
  'current',
  'nav',
  'all',
  'pageOf',
]

// Validate unknown data into page-size options: a non-empty array of positive
// integers and/or the `'all'` choice. Anything else returns null, so the
// dialog applies only shapes the builder reproduces exactly.
export function parsePageSizeOptionsValue(value: unknown): PageSizeOption[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null
  }
  const out: PageSizeOption[] = []
  for (const entry of value) {
    if (entry === ALL_PAGE_SIZE_OPTION) {
      out.push(entry)
      continue
    }
    if (typeof entry !== 'number' || !Number.isInteger(entry) || entry <= 0) {
      return null
    }
    out.push(entry)
  }
  return out
}

// Parse a page-size options editor draft (a JSON array of positive integers
// and/or "all"). Returns null for anything else, so the dialog can block OK
// and explain instead of applying a half-shaped list.
export function parsePageSizeOptionsJson(text: string): PageSizeOption[] | null {
  try {
    return parsePageSizeOptionsValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Parse the pageSize Value cell: a positive integer or the case-sensitive
// `'all'` choice. Anything else returns null, so the row ignores invalid input
// like the other live interaction rows.
export function parsePageSizeValue(text: string): PageSizeValue | null {
  const trimmed = text.trim()
  if (trimmed === ALL_PAGE_SIZE_OPTION) {
    return ALL_PAGE_SIZE_OPTION
  }
  if (!/^\d+$/.test(trimmed)) {
    return null
  }
  const parsed = Number.parseInt(trimmed, 10)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

// Validate unknown data into label overrides: known fields with non-empty
// string values only. Unknown keys, non-string values, or empty strings return
// null, so the dialog and the snippet write-back apply only shapes the builder
// reproduces exactly. An empty object is valid and means unset (every field
// falls back to i18n).
export function parseLabelsValue(value: unknown): PaginationLabels | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }
  const out: PaginationLabels = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (
      !(LABEL_FIELDS as readonly string[]).includes(key) ||
      typeof entry !== 'string' ||
      entry.length === 0
    ) {
      return null
    }
    ;(out as Record<string, string>)[key] = entry
  }
  return out
}

// Parse a labels editor draft (a JSON object with non-empty string previous,
// next, pageSize, current, nav, all, and pageOf keys). Returns null for anything
// else, so the dialog can block OK and explain instead of applying half-shaped
// data.
export function parseLabelsJson(text: string): PaginationLabels | null {
  try {
    return parseLabelsValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Element text for the trailing span below.

// The labels object literal, omitting unset fields (an applied empty label
// stays, matching the demo); absent while its eye is off or no override is set,
// so the cleared form applies nothing.
function labelsLine(pair: Staged<PaginationLabels>): string[] {
  if (!pair.on) return []
  const entries = LABEL_FIELDS.filter(field => pair.value[field] !== undefined).map(
    field => `${field}: ${JSON.stringify(pair.value[field] as string)}`,
  )
  return entries.length ? [`  labels={{ ${entries.join(', ')} }}`] : []
}

// The page-size options attribute, reading the playground scope value; omitted
// while the eye is off or the demo holds the defaults, so the cleared form
// applies nothing.
function pageSizeOptionsLine(pair: Staged<PageSizeOption[]>): string[] {
  if (!pair.on) return []
  if (
    pair.value.length === DEFAULT_PAGE_SIZE_OPTIONS.length &&
    pair.value.every((entry, index) => entry === DEFAULT_PAGE_SIZE_OPTIONS[index])
  ) {
    return []
  }
  return ['  pageSizeOptions={pageSizeOptions}']
}

export function buildPaginationSnippet({
  size,
  labels,
  pageSizeOptions,
  className,
  trailing,
  variant,
  ratios,
}: PaginationSnippetState): string {
  const hasTrailing = trailing.on && trailing.value !== ''
  const lines = [
    '<Pagination',
    '  total={total}',
    '  pageSize={pageSize}',
    '  currentPage={currentPage}',
    ...pageSizeOptionsLine(pageSizeOptions),
    // The size prefills its component default in the Value column; the
    // builder omits the default so Show-code stays minimal.
    ...sizeAttrLine(size),
    ...(ratios ? ratiosAttrLine(ratios) : []),
    // The variant row prefills its `numbered` default; the builder omits it.
    ...enumAttrLine('variant', variant, 'numbered'),
    ...labelsLine(labels),
    ...textAttrLine('className', className),
    ...(hasTrailing ? ['  trailing={trailing}'] : []),
    '  onPageChange={page => (currentPage = page)}',
    ...(hasTrailing
      ? [
          '  onPageSizeChange={handlePageSizeChange}>',
          '  {#snippet trailing()}',
          `    <span>${escapeText(trailing.value)}</span>`,
          '  {/snippet}',
          '</Pagination>',
        ]
      : ['  onPageSizeChange={handlePageSizeChange} />']),
  ]
  return lines.join('\n')
}
