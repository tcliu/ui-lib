import type { DataTableColumn } from './DataTable.svelte'
import type { SelectOption } from './SelectDropdown.svelte'
import { normalizeOptions } from '#lib/actions/option-index.js'

// A numeric range filter: either end optional, inclusive, and stored as plain
// numbers so a caller can serialize or seed it without parsing field text.
export interface NumberRangeFilter {
  min?: number
  max?: number
}

// A date range filter: either end optional, inclusive, and stored as ISO
// `YYYY-MM-DD` strings so it compares chronologically and serializes cleanly.
export interface DateRangeFilter {
  from?: string
  to?: string
}

// One column's filter value: free text for a single-value filter, selected
// distinct values for a `filterMultiple` column, a numeric range for a
// `filterRange` column, or a date range for a `filterDateRange` /
// `filterDateTimeRange` column.
export type ColumnFilterValue = string | string[] | NumberRangeFilter | DateRangeFilter

// A date-time range filter shares the date range's `{ from?, to? }` shape, with
// ISO `YYYY-MM-DDTHH:mm:ss` instants instead of days.
export type DateTimeRangeFilter = DateRangeFilter

// Per-column filter values, keyed by column key. One shared shape so the model,
// the table, and the showcase's demo pipeline read the same values.
export type ColumnFilters = Record<string, ColumnFilterValue>

export type ColumnFilterMode = 'text' | 'multiple' | 'number' | 'date' | 'datetime'

/** The filter mode a column opts into; range modes win over multi-value. */
export function columnFilterMode<T>(
  column: Pick<
    DataTableColumn<T>,
    'filterMultiple' | 'filterRange' | 'filterDateRange' | 'filterDateTimeRange'
  >,
): ColumnFilterMode {
  if (column.filterDateTimeRange) {
    return 'datetime'
  }
  if (column.filterDateRange) {
    return 'date'
  }
  if (column.filterRange) {
    return 'number'
  }
  return column.filterMultiple ? 'multiple' : 'text'
}

/** Whether a column's filter mode derives and shows an option list. */
export function columnFilterHasOptions<T>(
  column: Pick<
    DataTableColumn<T>,
    'filterMultiple' | 'filterRange' | 'filterDateRange' | 'filterDateTimeRange'
  >,
): boolean {
  const mode = columnFilterMode(column)
  return mode === 'text' || mode === 'multiple'
}

/** The blank filter value matching a column's filter mode. */
export function defaultColumnFilter<T>(
  column: Pick<
    DataTableColumn<T>,
    'filterMultiple' | 'filterRange' | 'filterDateRange' | 'filterDateTimeRange'
  >,
): ColumnFilterValue {
  switch (columnFilterMode(column)) {
    case 'number':
    case 'date':
    case 'datetime':
      return {}
    case 'multiple':
      return []
    default:
      return ''
  }
}

function isPlainFilterObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function hasOnlyKeys(record: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(record).every(key => allowed.includes(key))
}

/** Whether a filter value carries the numeric range shape `{ min?, max? }`. */
export function isNumberRangeFilter(value: ColumnFilterValue | undefined): value is NumberRangeFilter {
  if (!isPlainFilterObject(value) || !hasOnlyKeys(value, ['min', 'max'])) {
    return false
  }
  return (
    (value.min === undefined ||
      (typeof value.min === 'number' && Number.isFinite(value.min))) &&
    (value.max === undefined ||
      (typeof value.max === 'number' && Number.isFinite(value.max)))
  )
}

/** Whether a filter value carries the date-range shape `{ from?, to? }`. */
export function isDateRangeFilter(value: ColumnFilterValue | undefined): value is DateRangeFilter {
  if (!isPlainFilterObject(value) || !hasOnlyKeys(value, ['from', 'to'])) {
    return false
  }
  return (
    (value.from === undefined || typeof value.from === 'string') &&
    (value.to === undefined || typeof value.to === 'string')
  )
}

/** Date-time ranges share the date-range object shape; mode comes from the column. */
export function isDateTimeRangeFilter(
  value: ColumnFilterValue | undefined,
): value is DateTimeRangeFilter {
  return isDateRangeFilter(value)
}

/** Copy a filter value so callers and models never share mutable arrays/objects. */
export function cloneColumnFilterValue(value: ColumnFilterValue): ColumnFilterValue {
  if (Array.isArray(value)) {
    return [...value]
  }
  if (isPlainFilterObject(value)) {
    return { ...value } as ColumnFilterValue
  }
  return value
}

function finiteBound(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined
}

function dateBound(value: string | undefined): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/

function validCalendarDay(year: string, month: string, day: string): boolean {
  // `Date.UTC` maps years 0-99 to 1900-1999; set the year explicitly so the
  // strict calendar validation covers the whole four-digit ISO year range.
  const date = new Date(0)
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  )
}

// Normalize a strict ISO calendar day (`YYYY-MM-DD`) to itself. A malformed
// calendar date reads as undefined so it never matches an active filter.
export function canonicalDate(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const match = ISO_DAY.exec(value.trim())
  if (!match) {
    return undefined
  }
  const [, year, month, day] = match
  return validCalendarDay(year, month, day) ? `${year}-${month}-${day}` : undefined
}

// Normalize a date or date-time cell/bound to the canonical ISO value format
// (`YYYY-MM-DDTHH:mm:ss`), so a space-separated display cell, a missing seconds
// part, and a DateRange bound compare chronologically. The pattern is anchored
// and rejects fractional seconds, `Z`, and numeric offsets; a malformed
// date/time reads as undefined so it never matches an active filter.
export function canonicalDateTime(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const match = ISO_DATE_TIME.exec(value.trim())
  if (!match) {
    return undefined
  }
  const [, year, month, day, hour = '00', minute = '00', second = '00'] = match
  if (
    !validCalendarDay(year, month, day) ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  ) {
    return undefined
  }
  return `${year}-${month}-${day}T${hour}:${minute}:${second}`
}

// Whether a filter narrows anything: a single value is blank when it trims to
// nothing, a multi-value filter is blank when no selected entry does, and a
// range filter is blank when neither end is set.
export function isColumnFilterActive(value: ColumnFilterValue | undefined): boolean {
  if (Array.isArray(value)) {
    return value.some(entry => entry.trim() !== '')
  }
  if (typeof value === 'object' && value !== null) {
    return (
      ('min' in value && finiteBound(value.min) !== undefined) ||
      ('max' in value && finiteBound(value.max) !== undefined) ||
      ('from' in value && dateBound(value.from) !== undefined) ||
      ('to' in value && dateBound(value.to) !== undefined)
    )
  }
  return (value ?? '').trim() !== ''
}

// The text a column's filter matches against: the column's `searchValue` when
// it carries one, else the row property under its key. Missing values read as
// empty so a filter never matches `null`/`undefined` by accident.
export function columnFilterText<T>(column: DataTableColumn<T>, row: T): string {
  const value = column.searchValue
    ? column.searchValue(row)
    : (row as Record<string, unknown>)[column.key]
  return value === null || value === undefined ? '' : String(value)
}

// The numeric value a range filter compares: the column's `filterNumber`
// accessor when supplied, else the cell text parsed as a number. Non-finite
// and missing values read as absent, so an active range never matches them.
export function columnFilterNumber<T>(column: DataTableColumn<T>, row: T): number | undefined {
  if (column.filterNumber) {
    const raw = column.filterNumber(row)
    return raw !== null && raw !== undefined && Number.isFinite(raw) ? raw : undefined
  }
  const text = columnFilterText(column, row).trim()
  if (text === '') {
    return undefined
  }
  const raw = Number(text)
  return Number.isFinite(raw) ? raw : undefined
}

// The day a date-range filter compares: the column's `filterDate` accessor
// when supplied, else the cell text. A strict ISO `YYYY-MM-DD` day is kept so
// a date-time cell still compares by its day; missing or malformed values read
// as absent and never match an active range.
export function columnFilterDate<T>(column: DataTableColumn<T>, row: T): string | undefined {
  const raw = column.filterDate
    ? column.filterDate(row)
    : columnFilterText(column, row)
  if (typeof raw !== 'string') {
    return undefined
  }
  const text = raw.trim()
  if (text === '') {
    return undefined
  }
  const day = canonicalDate(text)
  if (day !== undefined) {
    return day
  }
  return canonicalDateTime(text)?.slice(0, 10)
}

// The instant a date-time-range filter compares: the column's `filterDateTime`
// accessor when supplied, else the cell text, normalized to ISO
// `YYYY-MM-DDTHH:mm:ss`. Missing or malformed values read as absent.
export function columnFilterDateTime<T>(
  column: DataTableColumn<T>,
  row: T,
): string | undefined {
  const raw = column.filterDateTime
    ? column.filterDateTime(row)
    : columnFilterText(column, row)
  return canonicalDateTime(raw)
}

// A blank filter matches everything. A single-value filter matches a trimmed
// case-insensitive substring; a multi-value filter matches when the cell text
// equals any selected value (the values come from the column's own options),
// case-insensitively; a range filter includes a numeric cell between its finite
// ends and a date-range filter includes an ISO day between its bounds. Columns
// still AND with each other.
export function matchesColumnFilter<T>(
  column: DataTableColumn<T>,
  row: T,
  query: ColumnFilterValue | undefined,
): boolean {
  if (Array.isArray(query)) {
    const selected = query.map(entry => entry.trim().toLowerCase()).filter(entry => entry !== '')
    if (selected.length === 0) {
      return true
    }
    return selected.includes(columnFilterText(column, row).trim().toLowerCase())
  }
  if (typeof query === 'object' && query !== null) {
    if (column.filterDateTimeRange) {
      const rawFrom = 'from' in query ? query.from : undefined
      const rawTo = 'to' in query ? query.to : undefined
      const fromText = typeof rawFrom === 'string' ? rawFrom.trim() : rawFrom == null ? '' : '\u0000'
      const toText = typeof rawTo === 'string' ? rawTo.trim() : rawTo == null ? '' : '\u0000'
      if (fromText === '' && toText === '') {
        return true
      }
      const from = fromText === '' ? undefined : canonicalDateTime(fromText)
      const to = toText === '' ? undefined : canonicalDateTime(toText)
      if ((fromText !== '' && from === undefined) || (toText !== '' && to === undefined)) {
        return false
      }
      const value = columnFilterDateTime(column, row)
      if (value === undefined) {
        return false
      }
      return (from === undefined || value >= from) && (to === undefined || value <= to)
    }
    if (column.filterDateRange) {
      const rawFrom = 'from' in query ? query.from : undefined
      const rawTo = 'to' in query ? query.to : undefined
      const fromText = typeof rawFrom === 'string' ? rawFrom.trim() : rawFrom == null ? '' : '\u0000'
      const toText = typeof rawTo === 'string' ? rawTo.trim() : rawTo == null ? '' : '\u0000'
      if (fromText === '' && toText === '') {
        return true
      }
      const from = fromText === '' ? undefined : canonicalDate(fromText)
      const to = toText === '' ? undefined : canonicalDate(toText)
      if ((fromText !== '' && from === undefined) || (toText !== '' && to === undefined)) {
        return false
      }
      const value = columnFilterDate(column, row)
      if (value === undefined) {
        return false
      }
      return (from === undefined || value >= from) && (to === undefined || value <= to)
    }
    const min = 'min' in query ? finiteBound(query.min) : undefined
    const max = 'max' in query ? finiteBound(query.max) : undefined
    if (min === undefined && max === undefined) {
      return true
    }
    const value = columnFilterNumber(column, row)
    if (value === undefined) {
      return false
    }
    return (min === undefined || value >= min) && (max === undefined || value <= max)
  }
  const needle = (query ?? '').trim().toLowerCase()
  if (needle === '') {
    return true
  }
  return columnFilterText(column, row).toLowerCase().includes(needle)
}

// Applies every active filterable column's filter (AND across columns). Columns
// without `filterable` and columns whose filter is blank are ignored, so a
// caller can keep filter state for a hidden/locked column without narrowing rows.
export function applyColumnFilters<T>(
  rows: T[],
  columns: DataTableColumn<T>[],
  filters: ColumnFilters,
): T[] {
  const active = columns.filter(column => column.filterable && isColumnFilterActive(filters[column.key]))
  if (active.length === 0) {
    return rows
  }
  return rows.filter(row => active.every(column => matchesColumnFilter(column, row, filters[column.key])))
}

// The suggestion list for a column's filter field: its distinct non-empty cell
// values, locale-sorted with numeric collation, capped so a wide table's panel
// stays light. A caller can override the list with `filterOptions`.
export function collectFilterOptions<T>(
  rows: T[],
  column: DataTableColumn<T>,
  limit = 50,
): SelectOption[] {
  const seen = new Set<string>()
  for (const row of rows) {
    const text = columnFilterText(column, row)
    if (text !== '') {
      seen.add(text)
    }
  }
  return [...seen]
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
    .slice(0, limit)
}

// The display label for a filter option value: match the option's label or
// canonical value case-insensitively, falling back to the text itself when no
// option matches. The value stays the canonical match key for both single- and
// multi-value filters.
export function filterOptionLabel(options: SelectOption[], value: string): string {
  const normalized = normalizeOptions(options)
  const needle = value.trim().toLowerCase()
  const match =
    normalized.find(option => option.value.trim().toLowerCase() === needle) ??
    normalized.find(option => option.label.trim().toLowerCase() === needle)
  return match ? match.label : value
}

function resolveFilterOption(
  normalized: ReturnType<typeof normalizeOptions>,
  text: string,
): { value: string; label: string } | undefined {
  const needle = text.trim().toLowerCase()
  return (
    normalized.find(option => option.label.trim().toLowerCase() === needle) ??
    normalized.find(option => option.value.trim().toLowerCase() === needle)
  )
}

// Resolve a field/tag text back to the canonical option value: a label or
// value match, case-insensitively, wins (label first), and free text stays as
// typed.
export function filterOptionValue(options: SelectOption[], text: string): string {
  const match = resolveFilterOption(normalizeOptions(options), text)
  return match ? match.value : text
}

// Resolve multi-value tag labels to canonical option values, case-insensitively,
// dropping duplicates so two labels for one option (or a raw canonical value
// and its label) emit one selected value.
export function filterOptionValues(options: SelectOption[], texts: readonly string[]): string[] {
  const normalized = normalizeOptions(options)
  const seen = new Set<string>()
  const values: string[] = []
  for (const text of texts) {
    const value = resolveFilterOption(normalized, text)?.value ?? text
    const key = value.trim().toLowerCase()
    if (key === '' || seen.has(key)) {
      continue
    }
    seen.add(key)
    values.push(value)
  }
  return values
}

// The display labels for a filter's option list, in order.
export function filterOptionLabels(options: SelectOption[]): string[] {
  return normalizeOptions(options).map(option => option.label)
}
