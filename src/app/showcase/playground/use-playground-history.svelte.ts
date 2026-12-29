import type { FieldConfig } from '#lib/components/FieldTable.svelte'
import {
  applyHistoryOps,
  cloneValue,
  diffOps,
  isPlainRecord,
  type HistoryOp,
  type HistoryPatch,
} from '#lib/history.js'
import { useHistory } from '#lib/use-history.svelte.js'

export interface PlaygroundHistoryOptions<T> {
  // Reads the page's serializable state; the history's observe effect tracks
  // every property the snapshot traversal touches.
  read: () => T
  // Restores a snapshot into the page's reactive state.
  write: (state: T) => void
  // Maps a prop scope id to its top-level state key in the snapshot. Defaults
  // to using the scope id itself (a top-level key for single-`pg` pages).
  resolveScope?: (scope: string) => string
}

// Per-prop controls over one named scope: the props table renders a
// reset/undo/redo control for each editable field from this hook.
export interface PropHistory {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly canReset: boolean
  undo(): void
  redo(): void
  reset(): void
}

export interface PlaygroundHistory {
  readonly canUndo: boolean
  readonly canRedo: boolean
  undo(): void
  redo(): void
  reset(): void
  propHistory(scope: string): PropHistory
}

// The scope id a props-table row uses for per-prop history; a row whose state
// lives under another key declares `historyScope` instead.
export function fieldHistoryScope(field: Pick<FieldConfig, 'name' | 'historyScope'>): string {
  return field.historyScope ?? field.name
}

export function fieldHistory(
  history: PlaygroundHistory,
  field: Pick<FieldConfig, 'name' | 'historyScope'>,
): PropHistory {
  return history.propHistory(fieldHistoryScope(field))
}

// Arrays are opaque leaves in the history projection so an array prop stays
// one scoped set op instead of a structural page-only insert/remove op.
class BoxedArray {
  constructor(readonly items: unknown[]) {}
}

function boxValue(value: unknown): unknown {
  if (Array.isArray(value)) return new BoxedArray(value)
  if (!isPlainRecord(value)) return value
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(value)) copy[key] = boxValue(value[key])
  return copy
}

function unboxValue(value: unknown): unknown {
  if (value instanceof BoxedArray) return value.items
  if (!isPlainRecord(value)) return value
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(value)) copy[key] = unboxValue(value[key])
  return copy
}

// Thin page adapter over the shared `useHistory` controller: observe boxed
// snapshots, resolve top-level scopes, and replay op patches through the page
// writer. Call once at component init.
export function usePlaygroundHistory<T>(options: PlaygroundHistoryOptions<T>): PlaygroundHistory {
  const resolveScope = options.resolveScope ?? ((scope: string) => scope)
  const scopeKeys = new Set<string>()
  const snapshot = (): T => cloneValue($state.snapshot(options.read()) as T)
  const readBoxed = (): unknown => boxValue(snapshot())

  function resolvePath(scope: string): string {
    const path = resolveScope(scope)
    scopeKeys.add(path)
    return path
  }

  function scopeForChange(before: unknown, after: unknown): string | null {
    const ops: HistoryOp[] = []
    diffOps(before, after, [], ops)
    if (ops.length === 0) return null
    const root = ops[0]!.path[0]
    if (typeof root !== 'string' || !scopeKeys.has(root)) return null
    return ops.every(op => op.path[0] === root) ? root : null
  }

  const controller = useHistory<unknown, string>({
    mode: 'observe',
    read: readBoxed,
    write: (patch: HistoryPatch) => {
      const current = readBoxed()
      applyHistoryOps(current, patch.ops, patch.direction)
      options.write(unboxValue(current) as T)
    },
    scopeOf: (before, after) => scopeForChange(before, after),
  })

  return {
    get canUndo() {
      return controller.page.canUndo
    },
    get canRedo() {
      return controller.page.canRedo
    },
    undo: () => controller.page.undo(),
    redo: () => controller.page.redo(),
    reset() {
      if (!controller.page.canReset) {
        // A clean page records nothing, but rewriting the snapshot still
        // reconciles controlled components and drops their uncommitted drafts.
        options.write(unboxValue(readBoxed()) as T)
        return
      }
      controller.page.reset()
    },
    propHistory: scope => controller.scope(resolvePath(scope)),
  }
}
