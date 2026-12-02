/** The normalized option shape: a bare string is its own label. */
export interface NormalizedOption {
  value: string
  label: string
}

/**
 * Normalize a surface's option list once per array: a bare string is its own
 * label, and a missing label falls back to the value, so every row and the
 * filter read one shape.
 */
export function normalizeOptions(
  options: readonly (string | { value: string; label?: string })[],
): NormalizedOption[] {
  return options.map(option =>
    typeof option === 'string'
      ? { value: option, label: option }
      : { value: option.value, label: option.label ?? option.value },
  )
}

/**
 * Resolve the label a committed value displays: the matching option's label,
 * or the value itself when nothing matches.
 */
export function optionLabel(
  options: readonly (string | { value: string; label?: string })[],
  value: string,
): string {
  for (const option of options) {
    if (typeof option === 'string') {
      if (option === value) return option
    } else if (option.value === value) {
      return option.label ?? option.value
    }
  }
  return value
}

/**
 * Lowercased label/value index over an options array. Build it inside a
 * `$derived` so it recomputes only when the array changes; a filter pass then
 * reads the index instead of calling `toLowerCase()` on every option on every
 * keystroke (which also allocates a string per option).
 */
export interface IndexedOption<T> {
  option: T
  label: string
  value: string
}

export function createOptionIndex<T extends { label: string; value: string }>(options: T[]): IndexedOption<T>[] {
  return options.map(option => ({
    option,
    label: option.label.toLowerCase(),
    value: option.value.toLowerCase(),
  }))
}

/** Whether an indexed option matches a lowercased `needle` by label or value. */
export function matchesOption<T>(entry: IndexedOption<T>, needle: string): boolean {
  return entry.label.includes(needle) || entry.value.includes(needle)
}

/** A label split around its matched span. */
export interface MatchedLabelParts {
  before: string
  match: string
  after: string
}

/**
 * Split a label around its first case-insensitive occurrence of a lowercased
 * `needle`, or return null when the needle is empty or the label has no match
 * (an option matched by value only). Lets a filterable list emphasize the typed
 * part of the rows it shows.
 */
export function matchLabelParts(label: string, needle: string): MatchedLabelParts | null {
  if (needle === '') {
    return null
  }
  const at = label.toLowerCase().indexOf(needle)
  if (at < 0) {
    return null
  }
  return {
    before: label.slice(0, at),
    match: label.slice(at, at + needle.length),
    after: label.slice(at + needle.length),
  }
}
