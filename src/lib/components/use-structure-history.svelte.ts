import {
  applyHistoryOps,
  cloneValue,
  equalValue,
  HISTORY_DEFAULTS,
  type HistoryController,
  type HistoryPatch,
} from '../history'
import { useHistory } from '../use-history.svelte'
import { childEntries, isContainer, isRecord, readAtPath, setAtPath } from './structure-value'

const MISSING = Symbol('missing')

export interface StructureHistoryOptions {
  getValue: () => unknown
  onChange?: (path: string[], newValue: unknown) => void
  onRenameKey?: (parentPath: string[], oldKey: string, newKey: string) => void
}

export interface StructureHistory {
  hasHistory(path: string[]): boolean
  canUndo(path: string[]): boolean
  canRedo(path: string[]): boolean
  canReset(path: string[]): boolean
  undo(path: string[]): void
  redo(path: string[]): void
  reset(path: string[]): void
  record(path: string[], nextValue: unknown): boolean
  sync(root: unknown): void
  forgetDescendants(path: string[]): void
}

// Each node's value rides in a boxed leaf so its whole subtree transition
// records as one set op; the box lets containers and arrays restore atomically.
class ValueBox {
  constructor(readonly value: unknown) {}
}

interface NodeState {
  value: ValueBox
}

interface HistoryRecord {
  before: unknown
  after: unknown
}

interface NodeEntry {
  path: string[]
  state: NodeState
  controller: HistoryController<Scope>
  current(): unknown
  record(next: unknown): boolean
  undo(): boolean
  redo(): boolean
  reset(): boolean
  align(target: unknown): boolean
  rebase(next: unknown): void
  dispose(): void
}

type Scope = string

function nodeKey(path: string[]): string {
  return JSON.stringify(path)
}

// Whether a container's key set or array length changed (a structural edit
// whose child histories are cleared instead of carried across positions).
export function structureChanged(before: unknown, after: unknown): boolean {
  if (Array.isArray(before) || Array.isArray(after)) {
    return !(Array.isArray(before) && Array.isArray(after) && before.length === after.length)
  }
  if (isRecord(before) && isRecord(after)) {
    const beforeKeys = Object.keys(before)
    if (beforeKeys.length !== Object.keys(after).length) return true
    return beforeKeys.some(key => !Object.prototype.hasOwnProperty.call(after, key))
  }
  return false
}

interface NodeChanges {
  changed: string[][]
  structural: string[][]
}

function collectNodeChanges(before: unknown, after: unknown, basePath: string[], changes: NodeChanges): void {
  if (!isContainer(before) || !isContainer(after) || equalValue(before, after)) return
  const previous = new Map(childEntries(before).map(entry => [entry.key, entry.value]))
  for (const entry of childEntries(after)) {
    if (!previous.has(entry.key)) continue
    const oldValue = previous.get(entry.key)
    if (equalValue(oldValue, entry.value)) continue
    const childPath = [...basePath, entry.key]
    changes.changed.push(childPath)
    if (structureChanged(oldValue, entry.value)) {
      changes.structural.push(childPath)
    } else {
      collectNodeChanges(oldValue, entry.value, childPath, changes)
    }
  }
}

// Existing descendant paths whose subtree value changed between two
// container snapshots, relative to basePath. New or removed keys have no
// stable node history to carry over, and a structurally changed child is
// recorded atomically without descending into positional descendants.
export function changedNodePaths(before: unknown, after: unknown, basePath: string[] = []): string[][] {
  const changes: NodeChanges = { changed: [], structural: [] }
  collectNodeChanges(before, after, basePath, changes)
  return changes.changed
}

// Descendant paths whose own structure changed (object keys or array length).
// Their child histories are positional and are cleared instead of remapped.
export function structuralNodePaths(before: unknown, after: unknown, basePath: string[] = []): string[][] {
  const changes: NodeChanges = { changed: [], structural: [] }
  collectNodeChanges(before, after, basePath, changes)
  return changes.structural
}

interface RenameOperation {
  parentPath: string[]
  oldKey: string
  newKey: string
}

// Key-name bijection between two records whose subtrees are rename-equivalent.
// Same-name pairs are preferred so unchanged keys stay put.
function matchKeyMap(from: Record<string, unknown>, to: Record<string, unknown>): Map<string, string> | null {
  const fromKeys = Object.keys(from)
  const toKeys = Object.keys(to)
  if (fromKeys.length !== toKeys.length) return null
  const used = new Set<string>()
  const mapping = new Map<string, string>()
  const assign = (index: number): boolean => {
    if (index === fromKeys.length) return true
    const oldKey = fromKeys[index]
    const ordered = [
      ...(Object.prototype.hasOwnProperty.call(to, oldKey) ? [oldKey] : []),
      ...toKeys.filter(key => key !== oldKey),
    ]
    for (const newKey of ordered) {
      if (used.has(newKey) || !renameEquivalent(from[oldKey], to[newKey])) continue
      used.add(newKey)
      mapping.set(oldKey, newKey)
      if (assign(index + 1)) return true
      used.delete(newKey)
      mapping.delete(oldKey)
    }
    return false
  }
  return assign(0) ? mapping : null
}

function renameEquivalent(from: unknown, to: unknown): boolean {
  if (equalValue(from, to)) return true
  if (Array.isArray(from) || Array.isArray(to)) {
    return (
      Array.isArray(from) &&
      Array.isArray(to) &&
      from.length === to.length &&
      from.every((item, index) => renameEquivalent(item, to[index]))
    )
  }
  if (isRecord(from) && isRecord(to)) {
    return matchKeyMap(from, to) !== null
  }
  return false
}

function renameRecordKeys(
  from: Record<string, unknown>,
  to: Record<string, unknown>,
  basePath: string[],
  operations: RenameOperation[],
): boolean {
  const mapping = matchKeyMap(from, to)
  if (!mapping) return false
  const current = new Map<string, string>(Object.keys(from).map(key => [key, key]))
  let tempIndex = 0
  const entries = (): Array<[string, string]> => [...current]
  while (true) {
    const snapshot = entries()
    const remaining = snapshot.filter(([oldKey, name]) => name !== mapping.get(oldKey))
    if (remaining.length === 0) break
    const free = remaining.find(
      ([oldKey]) =>
        !snapshot.some(([otherKey, otherName]) => otherKey !== oldKey && otherName === mapping.get(oldKey)),
    )
    const [oldKey, currentName] = free ?? remaining[0]
    const targetName = mapping.get(oldKey)
    if (targetName === undefined) return false
    const occupied = snapshot.some(([otherKey, otherName]) => otherKey !== oldKey && otherName === targetName)
    if (!occupied) {
      operations.push({ parentPath: [...basePath], oldKey: currentName, newKey: targetName })
      current.set(oldKey, targetName)
      continue
    }
    let temp: string
    do {
      temp = `__structure_rename_${tempIndex++}`
    } while (snapshot.some(([, name]) => name === temp) || Object.prototype.hasOwnProperty.call(to, temp))
    operations.push({ parentPath: [...basePath], oldKey: currentName, newKey: temp })
    current.set(oldKey, temp)
  }
  for (const [oldKey, newKey] of mapping) {
    if (!collectRenameOperations(from[oldKey], to[newKey], [...basePath, newKey], operations)) return false
  }
  return true
}

function collectRenameOperations(from: unknown, to: unknown, basePath: string[], operations: RenameOperation[]): boolean {
  if (equalValue(from, to)) return true
  if (Array.isArray(from) || Array.isArray(to)) {
    if (!Array.isArray(from) || !Array.isArray(to) || from.length !== to.length) return false
    for (let index = 0; index < from.length; index += 1) {
      if (!collectRenameOperations(from[index], to[index], [...basePath, String(index)], operations)) return false
    }
    return true
  }
  if (isRecord(from) && isRecord(to)) {
    return renameRecordKeys(from, to, basePath, operations)
  }
  return false
}

// Per-node undo/redo history for StructureTree. One manual-mode useHistory
// controller owns each edited node path's value; restoring a node calls the
// tree's onChange for that path, or replays captured key renames through
// onRenameKey on rename-only trees, and an external tree replacement resets any
// node whose value no longer matches its controller.
export function createStructureHistory(options: StructureHistoryOptions): StructureHistory {
  const entries = new Map<string, NodeEntry>()
  let generation = $state(0)
  let suppressWrite = false
  let pendingExpectedRoot: unknown = MISSING

  function makeEntry(path: string[], initialValue: unknown): NodeEntry {
    const state: NodeState = { value: new ValueBox(cloneValue(initialValue)) }
    const past: HistoryRecord[] = []
    const future: HistoryRecord[] = []
    const limit = HISTORY_DEFAULTS.limit
    const pushPast = (record: HistoryRecord): void => {
      past.push(record)
      if (past.length > limit) past.shift()
    }
    const pushFuture = (record: HistoryRecord): void => {
      future.push(record)
      if (future.length > limit) future.shift()
    }
    const controller = useHistory<NodeState, Scope>({
      mode: 'manual',
      hotkeys: false,
      coalesceMs: 0,
      limit,
      read: () => state,
      write: (patch: HistoryPatch) => {
        applyHistoryOps(state, patch.ops, patch.direction)
        if (suppressWrite) return
        const nextValue = state.value.value
        if (options.onChange) {
          pendingExpectedRoot = setAtPath(options.getValue(), path, nextValue)
          options.onChange(path, nextValue)
          return
        }
        if (!options.onRenameKey) return
        const currentRoot = options.getValue()
        const current = readAtPath(currentRoot, path)
        if (!current.found || !renameEquivalent(current.value, nextValue)) return
        const operations: RenameOperation[] = []
        if (!collectRenameOperations(current.value, nextValue, path, operations)) return
        pendingExpectedRoot = setAtPath(currentRoot, path, nextValue)
        for (const operation of operations) {
          options.onRenameKey(operation.parentPath, operation.oldKey, operation.newKey)
        }
      },
    })
    return {
      path,
      state,
      controller,
      current: () => state.value.value,
      record(next: unknown): boolean {
        const before = cloneValue(state.value.value)
        const box = new ValueBox(cloneValue(next))
        if (equalValue(state.value, box)) return false
        controller.run(() => {
          state.value = box
        })
        pushPast({ before, after: cloneValue(next) })
        future.length = 0
        return true
      },
      undo(): boolean {
        const event = past.pop()
        if (!event) return false
        controller.page.undo()
        pushFuture(event)
        return true
      },
      redo(): boolean {
        const event = future.pop()
        if (!event) return false
        controller.page.redo()
        pushPast(event)
        return true
      },
      reset(): boolean {
        if (!controller.page.canReset) return false
        const before = cloneValue(state.value.value)
        controller.page.reset()
        pushPast({ before, after: cloneValue(state.value.value) })
        future.length = 0
        return true
      },
      align(target: unknown): boolean {
        const undoEvent = past[past.length - 1]
        if (undoEvent && controller.page.canUndo && equalValue(undoEvent.before, target)) {
          suppressWrite = true
          try {
            controller.page.undo()
          } finally {
            suppressWrite = false
          }
          past.pop()
          pushFuture(undoEvent)
          return true
        }
        const redoEvent = future[future.length - 1]
        if (redoEvent && controller.page.canRedo && equalValue(redoEvent.after, target)) {
          suppressWrite = true
          try {
            controller.page.redo()
          } finally {
            suppressWrite = false
          }
          future.pop()
          pushPast(redoEvent)
          return true
        }
        return false
      },
      rebase(next: unknown): void {
        state.value = new ValueBox(cloneValue(next))
      },
      dispose: () => controller.dispose(),
    }
  }

  const entryFor = (path: string[]): NodeEntry | undefined => entries.get(nodeKey(path))

  function forgetBelow(path: string[]): boolean {
    let changed = false
    for (const [key, entry] of [...entries]) {
      if (entry.path.length <= path.length) continue
      if (!path.every((segment, index) => entry.path[index] === segment)) continue
      entry.dispose()
      entries.delete(key)
      changed = true
    }
    return changed
  }

  return {
    hasHistory(path) {
      void generation
      const page = entryFor(path)?.controller.page
      return Boolean(page && (page.canUndo || page.canRedo || page.canReset))
    },
    canUndo(path) {
      void generation
      return entryFor(path)?.controller.page.canUndo ?? false
    },
    canRedo(path) {
      void generation
      return entryFor(path)?.controller.page.canRedo ?? false
    },
    canReset(path) {
      void generation
      return entryFor(path)?.controller.page.canReset ?? false
    },
    undo(path) {
      if (!entryFor(path)?.undo()) return
      generation += 1
    },
    redo(path) {
      if (!entryFor(path)?.redo()) return
      generation += 1
    },
    reset(path) {
      if (!entryFor(path)?.reset()) return
      // Resetting a container restores its subtree to the baseline and clears
      // descendant histories so no stale redo can re-enter the reset subtree.
      forgetBelow(path)
      generation += 1
    },
    record(path, nextValue) {
      const key = nodeKey(path)
      let entry = entries.get(key)
      let created = false
      if (!entry) {
        const current = readAtPath(options.getValue(), path)
        if (!current.found || equalValue(current.value, nextValue)) return false
        entry = makeEntry(path, current.value)
        entries.set(key, entry)
        created = true
      }
      const changed = entry.record(nextValue)
      if (changed || created) generation += 1
      return changed
    },
    sync(root) {
      const historyDriven = pendingExpectedRoot !== MISSING && equalValue(root, pendingExpectedRoot)
      pendingExpectedRoot = MISSING
      let changed = false
      for (const [key, entry] of [...entries]) {
        const current = readAtPath(root, entry.path)
        if (!current.found) {
          entry.dispose()
          entries.delete(key)
          changed = true
          continue
        }
        if (equalValue(entry.current(), current.value)) continue
        if (historyDriven) {
          if (!entry.align(current.value)) {
            // A descendant history step changed only part of this container.
            // Keep the container's own undo/redo stack intact and rebase its
            // current value; its boxed ops restore whole snapshots atomically.
            entry.rebase(current.value)
          }
          changed = true
          continue
        }
        entry.dispose()
        entries.set(key, makeEntry(entry.path, current.value))
        changed = true
      }
      if (changed) generation += 1
    },
    forgetDescendants(path) {
      if (forgetBelow(path)) generation += 1
    },
  }
}
