// Pure TagInput helpers shared by its controller and appearance composables.

/** Element-wise, in-order comparison: additions, removals, reorder, and case changes differ. */
export function tagsEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index])
}

/** Split a raw draft into trimmed, non-empty tag names. */
export function draftNames(raw: string): string[] {
  return raw
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
}

/** Append names to a tag list, skipping case-insensitive duplicates. */
export function appendNames(base: readonly string[], names: readonly string[]): string[] {
  const seen = new Set(base.map(tag => tag.toLowerCase()))
  const next = [...base]
  for (const name of names) {
    if (seen.has(name.toLowerCase())) {
      continue
    }
    seen.add(name.toLowerCase())
    next.push(name)
  }
  return next
}

/** FNV-1a hash so nearby tags do not collide on a palette colour. */
export function hashTag(tag: string): number {
  let hash = 2166136261
  for (const ch of tag) {
    hash ^= ch.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}
