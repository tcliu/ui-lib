/* ------------------------------------------------------------------ *
 *  Shared history v15: lightweight patch events, explicit stacks
 * ------------------------------------------------------------------ */
export type HistoryPath = readonly (string | number)[]
export type HistoryOp =
  | { kind: 'set'; path: HistoryPath; before: unknown; after: unknown; hadKey?: false }
  | { kind: 'delete'; path: HistoryPath; before: unknown }
  | { kind: 'insert'; path: HistoryPath; index: number; values: unknown[] }
  | { kind: 'remove'; path: HistoryPath; index: number; values: unknown[] }

export type HistoryPatch = {
  kind: 'ops'
  ops: readonly HistoryOp[]
  direction: 'forward' | 'inverse'
}

export type HistoryChangeKind = 'edit' | 'reset' | 'undo' | 'redo'

export interface HistoryChange<Scope extends string = string> {
  kind: HistoryChangeKind
  /** Owning scope of the event, or null for a page-only event/reset. */
  scope: Scope | null
  key: string
  /** Incremental ops for this change; cloned before listener delivery. */
  ops: readonly HistoryOp[]
  direction: 'forward' | 'inverse'
  /** True when an edit merged into the currently open coalescing event. */
  coalesced?: boolean
  /** Effective event metadata; coalesced edits carry the retained event meta. */
  meta?: unknown
}

export interface HistoryHotkey {
  key: string
  ctrl?: boolean
  meta?: boolean
  shift?: boolean
  alt?: boolean
  /** Platform-primary modifier: Ctrl on Windows/Linux, Cmd on macOS. */
  mod?: boolean
}

export type HistoryHotkeyBinding = HistoryHotkey | readonly HistoryHotkey[]

export interface HistoryHotkeys {
  undo?: HistoryHotkeyBinding | false
  redo?: HistoryHotkeyBinding | false
  allowInInputs?: boolean
  target?: Window | HTMLElement
  shouldIgnore?: (event: KeyboardEvent, target: EventTarget | null) => boolean
}

export interface HistoryControls {
  readonly canReset: boolean
  readonly canUndo: boolean
  readonly canRedo: boolean
  reset(): void
  undo(): void
  redo(): void
}

export interface HistoryMutationMeta<Scope extends string = string> {
  scope?: Scope | null
  key?: string
  /**
   * Merge into the currently open event with the same scope/key even if the
   * coalescing window has expired (e.g. a clamp applied on blur). Still
   * requires that event to be on top and not separated by undo/redo/reset.
   */
  coalesce?: boolean
  /** Caller-defined metadata forwarded to onChange and retained for undo/redo. */
  meta?: unknown
}

export interface HistoryController<Scope extends string = string> {
  readonly page: HistoryControls
  scope(scope: Scope): HistoryControls
  /** Baseline comparison; drives dirty badges/counts. canReset defaults to this. */
  isDirty(scope?: Scope): boolean
  /**
   * Records the diff of fn's mutation as one event. If fn throws, the
   * partial mutation is rolled back best-effort and the error rethrown.
   */
  run<R>(fn: () => R, meta?: HistoryMutationMeta<Scope>): R
  set(path: HistoryPath, value: unknown, meta?: HistoryMutationMeta<Scope>): void
  apply(ops: readonly HistoryOp[], meta?: HistoryMutationMeta<Scope>): void
  clearScoped(): void
  /** Removes hotkey/observe listeners. Safe to call more than once. */
  dispose(): void
}

export interface HistoryOptions<State, Scope extends string = string> {
  /** Mutable state root; enables default read/readPath/write for plain state. */
  state?: State
  /**
   * Adapter snapshot; defaults to a cloned state. Path/before validation in
   * set()/apply() needs a readable root: provide state or read, otherwise
   * only path safety and op shape are validated.
   */
  read?: () => State
  /**
   * Adapter patch writer; defaults to applyHistoryOps(state, ...). Receives
   * cloned ops, so mutating the patch cannot corrupt stored history. A set
   * op with an empty path replaces the root record's contents in place.
   */
  write?: (patch: HistoryPatch) => void
  /** Single-leaf reader; defaults to getPath(state, path). */
  readPath?: (path: HistoryPath) => unknown
  initial?: State | (() => State)
  /**
   * Reset target factory, not reset semantics. controls.reset() always records
   * a sealed undoable step. Either return the target without mutating state,
   * or mutate state and return void; if the callback does both, the write is
   * computed from the callback's resulting state to the returned target, and
   * undo still restores the pre-reset state. A throwing callback is rolled
   * back best-effort and the error rethrown.
   */
  reset?: (scope?: Scope) => State | void
  /** Defaults to isDirty(scope); override to disable reset independently. */
  canReset?: (scope?: Scope) => boolean
  /**
   * Called once per run()/observe change with whole before/after state. The
   * requested scope is accepted only when every op path starts with it; mixed
   * mutations and structural array ops record page-only. Page-only events clear
   * scoped stacks for every root they touch.
   */
  scopeOf?: (before: State, after: State) => Scope | null
  /** 'manual' (default) records run/set/apply; 'observe' records reactive writes. */
  mode?: 'observe' | 'manual'
  /**
   * Post-commit notification for edits, coalesced edits, resets, undo, and
   * redo. The change is already recorded when this runs; a throwing listener
   * propagates to the caller but does not roll the change back.
   */
  onChange?: (change: HistoryChange<Scope>) => void
  /**
   * Default true; false disables; object customizes bindings. With no
   * window (SSR) and no explicit target, hotkeys are a no-op. When several
   * instances share a target, the most recently registered that can
   * undo/redo responds; having no binding for the key also passes to earlier
   * instances, while shouldIgnore/allowInInputs declines stop the chain.
   * disposing it re-activates the previous one.
   */
  hotkeys?: boolean | HistoryHotkeys
  limit?: number
  scopeLimit?: number
  coalesceMs?: number
}

export const HISTORY_DEFAULTS = {
  limit: 80,
  scopeLimit: 50,
  coalesceMs: 300,
} as const

export const DEFAULT_HOTKEYS: {
  undo: readonly HistoryHotkey[]
  redo: readonly HistoryHotkey[]
} = {
  undo: [{ key: 'z', mod: true }],
  redo: [
    { key: 'z', mod: true, shift: true },
    { key: 'y', ctrl: true },
  ],
}

export const IS_MAC_PLATFORM =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)

export const hotkeyBindings = (
  value: HistoryHotkey | readonly HistoryHotkey[] | false | undefined,
  fallback: readonly HistoryHotkey[],
): readonly HistoryHotkey[] => {
  if (value === false) return []
  if (value === undefined) return fallback
  return Array.isArray(value) ? (value as readonly HistoryHotkey[]) : [value as HistoryHotkey]
}

export interface ResolvedHotkeys {
  undo: readonly HistoryHotkey[]
  redo: readonly HistoryHotkey[]
  allowInInputs: boolean
  target: Window | HTMLElement | null
  shouldIgnore?: (event: KeyboardEvent, target: EventTarget | null) => boolean
}

export const resolveHotkeys = (option: boolean | HistoryHotkeys | undefined): ResolvedHotkeys | null => {
  if (option === false) return null
  const defaultTarget = typeof window !== 'undefined' ? window : null
  if (option === undefined || option === true) {
    return {
      undo: DEFAULT_HOTKEYS.undo,
      redo: DEFAULT_HOTKEYS.redo,
      allowInInputs: false,
      target: defaultTarget,
    }
  }
  return {
    undo: hotkeyBindings(option.undo, DEFAULT_HOTKEYS.undo),
    redo: hotkeyBindings(option.redo, DEFAULT_HOTKEYS.redo),
    allowInInputs: option.allowInInputs ?? false,
    target: option.target ?? defaultTarget,
    ...(option.shouldIgnore ? { shouldIgnore: option.shouldIgnore } : {}),
  }
}

export const matchesHotkey = (event: KeyboardEvent, binding: HistoryHotkey): boolean => {
  if (event.key.toLowerCase() !== binding.key.toLowerCase()) return false
  const mac = IS_MAC_PLATFORM
  const expectedCtrl = Boolean(binding.ctrl) || (Boolean(binding.mod) && !mac)
  const expectedMeta = Boolean(binding.meta) || (Boolean(binding.mod) && mac)
  return (
    event.ctrlKey === expectedCtrl &&
    event.metaKey === expectedMeta &&
    event.shiftKey === Boolean(binding.shift) &&
    event.altKey === Boolean(binding.alt)
  )
}

export const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'file',
  'color',
  'image',
  'hidden',
])

export const isTextEditingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false
  if (
    target.closest(
      'textarea, select, [contenteditable]:not([contenteditable="false"]), .cm-editor, [data-escape-capture]',
    )
  ) {
    return true
  }
  const input = target.closest('input')
  if (!(input instanceof HTMLInputElement)) return false
  return !NON_TEXT_INPUT_TYPES.has((input.type || 'text').toLowerCase())
}

/**
 * Deep clone for history snapshots and op values. Handles Date, RegExp
 * (including lastIndex), Map, Set, typed arrays, DataView, ArrayBuffer and
 * Error (including cause); preserves cycles, shared references, subclass
 * prototypes, property descriptors (including non-enumerable and accessor
 * properties, and an own __proto__ data property), sparse-array length and
 * frozen/sealed state; unwraps reactive proxies by reading through them.
 * Functions and symbols are returned by reference. Opaque built-ins (below)
 * and private (#) fields cannot be cloned: opaque values are held by
 * reference, recorded when replaced, and their internal mutation is not
 * tracked.
 * Supported values: primitives, plain records, arrays, class instances
 * (own properties only), Date, RegExp, Map, Set, typed arrays, DataView,
 * ArrayBuffer, SharedArrayBuffer, Error, and the opaque types listed below.
 * Other internal-slot built-ins (DOM nodes beyond EventTarget, media,
 * RTC, storage, etc.) are unsupported: they may clone into shells and
 * compare by own properties only.
 */
/**
 * Built-ins with internal slots that cannot be cloned; treated as opaque
 * leaves, equal only by reference.
 */
export const OPAQUE_BUILTIN_TYPES: unknown[] = [
  WeakMap,
  WeakSet,
  Promise,
  typeof WeakRef !== 'undefined' ? WeakRef : undefined,
  typeof FinalizationRegistry !== 'undefined' ? FinalizationRegistry : undefined,
  typeof URL !== 'undefined' ? URL : undefined,
  typeof URLSearchParams !== 'undefined' ? URLSearchParams : undefined,
  typeof Blob !== 'undefined' ? Blob : undefined,
  typeof Headers !== 'undefined' ? Headers : undefined,
  typeof Request !== 'undefined' ? Request : undefined,
  typeof Response !== 'undefined' ? Response : undefined,
  typeof FormData !== 'undefined' ? FormData : undefined,
  typeof ImageData !== 'undefined' ? ImageData : undefined,
  typeof DOMException !== 'undefined' ? DOMException : undefined,
  typeof CryptoKey !== 'undefined' ? CryptoKey : undefined,
  typeof Intl !== 'undefined' ? Intl.Collator : undefined,
  typeof Intl !== 'undefined' ? Intl.DateTimeFormat : undefined,
  typeof Intl !== 'undefined' ? Intl.DisplayNames : undefined,
  typeof Intl !== 'undefined' ? Intl.ListFormat : undefined,
  typeof Intl !== 'undefined' ? Intl.Locale : undefined,
  typeof Intl !== 'undefined' ? Intl.NumberFormat : undefined,
  typeof Intl !== 'undefined' ? Intl.PluralRules : undefined,
  typeof Intl !== 'undefined' ? Intl.RelativeTimeFormat : undefined,
  typeof Intl !== 'undefined' ? Intl.Segmenter : undefined,
  typeof AbortController !== 'undefined' ? AbortController : undefined,
  typeof AbortSignal !== 'undefined' ? AbortSignal : undefined,
  typeof TextEncoder !== 'undefined' ? TextEncoder : undefined,
  typeof TextDecoder !== 'undefined' ? TextDecoder : undefined,
  typeof ReadableStream !== 'undefined' ? ReadableStream : undefined,
  typeof WritableStream !== 'undefined' ? WritableStream : undefined,
  typeof TransformStream !== 'undefined' ? TransformStream : undefined,
  typeof MessagePort !== 'undefined' ? MessagePort : undefined,
  typeof WebSocket !== 'undefined' ? WebSocket : undefined,
  typeof Worker !== 'undefined' ? Worker : undefined,
  typeof EventTarget !== 'undefined' ? EventTarget : undefined,
]
export const isOpaqueBuiltin = (value: unknown): boolean =>
  OPAQUE_BUILTIN_TYPES.some(type => typeof type === 'function' && value instanceof (type as new () => object))

/** Built-ins whose internal slots cannot be replaced through own properties. */
export const isBuiltinLeaf = (value: unknown): boolean =>
  value instanceof Date ||
  value instanceof RegExp ||
  value instanceof Map ||
  value instanceof Set ||
  value instanceof Error ||
  ArrayBuffer.isView(value) ||
  value instanceof ArrayBuffer ||
  (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer)

/** Root-level changes need an object root that root replacement can modify in place. */
export const assertRootStateKind = (value: unknown): void => {
  if (value === null || typeof value !== 'object' || isOpaqueBuiltin(value) || isBuiltinLeaf(value))
    throw new Error('useHistory: root state must be a record, array, or class instance')
}

export const cloneValue = <T>(value: T, seen = new WeakMap<object, unknown>()): T => {
  if (value === null || typeof value !== 'object') return value
  const existing = seen.get(value as object)
  if (existing !== undefined) return existing as T
  if (isOpaqueBuiltin(value)) return value as T

  const copyOwnProperties = (source: object, copy: object, skip?: (key: string | symbol) => boolean): void => {
    for (const key of Reflect.ownKeys(source)) {
      if (skip?.(key)) continue
      const descriptor = Object.getOwnPropertyDescriptor(source, key)
      if (!descriptor) continue
      if ('value' in descriptor) {
        Object.defineProperty(copy, key, {
          ...descriptor,
          value: cloneValue(descriptor.value, seen),
        })
      } else {
        Object.defineProperty(copy, key, descriptor)
      }
    }
  }
  const finish = <C extends object>(source: object, copy: C): C => {
    if (Object.getPrototypeOf(copy) !== Object.getPrototypeOf(source)) {
      Object.setPrototypeOf(copy, Object.getPrototypeOf(source))
    }
    if (Object.isFrozen(source)) Object.freeze(copy)
    else if (Object.isSealed(source)) Object.seal(copy)
    else if (!Object.isExtensible(source)) Object.preventExtensions(copy)
    return copy
  }

  if (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer) {
    const copy = value.slice(0)
    seen.set(value, copy)
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  if (value instanceof Date) {
    const copy = new Date(value.getTime())
    seen.set(value, copy)
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  if (value instanceof RegExp) {
    const copy = new RegExp(value.source, value.flags)
    seen.set(value, copy)
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  if (ArrayBuffer.isView(value)) {
    const copy =
      value instanceof DataView
        ? new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength))
        : (value as unknown as { slice(): object }).slice()
    seen.set(value as object, copy)
    const length = (value as { length?: number }).length ?? 0
    copyOwnProperties(value as object, copy, key => {
      if (key === 'length' || key === 'byteLength' || key === 'byteOffset' || key === 'buffer') return true
      const index = typeof key === 'string' ? Number(key) : Number.NaN
      return Number.isInteger(index) && index >= 0 && index < length && String(index) === key
    })
    if (Object.getPrototypeOf(copy) !== Object.getPrototypeOf(value)) {
      Object.setPrototypeOf(copy, Object.getPrototypeOf(value))
    }
    return copy as T
  }
  if (value instanceof ArrayBuffer) {
    const copy = value.slice(0)
    seen.set(value, copy)
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  if (value instanceof Map) {
    const copy = new Map<unknown, unknown>()
    seen.set(value, copy)
    for (const [key, item] of value) copy.set(cloneValue(key, seen), cloneValue(item, seen))
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  if (value instanceof Set) {
    const copy = new Set<unknown>()
    seen.set(value, copy)
    for (const item of value) copy.add(cloneValue(item, seen))
    copyOwnProperties(value, copy)
    return finish(value, copy) as T
  }
  const copy: object = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value))
  seen.set(value as object, copy)
  copyOwnProperties(value as object, copy, key => Array.isArray(value) && key === 'length')
  if (Array.isArray(value)) (copy as unknown[]).length = value.length
  return finish(value as object, copy) as T
}

/**
 * Structural equality: NaN equals NaN, -0 differs from 0, distinct symbols
 * and functions are unequal, typed arrays must share a constructor, Map/Set
 * match unordered, prototypes must match, and cycles are handled by
 * comparing pairs currently on the recursion stack. WeakMap, WeakSet and
 * Opaque built-ins are equal only by reference.
 */
export const equalValue = (a: unknown, b: unknown): boolean => {
  const stack: Array<[object, object]> = []
  const seen = new WeakMap<object, WeakSet<object>>()
  const inner = (x: unknown, y: unknown): boolean => {
    if (Object.is(x, y)) return true
    if (x === null || y === null || typeof x !== 'object' || typeof y !== 'object') return false
    if (isOpaqueBuiltin(x) || isOpaqueBuiltin(y)) return false
    // Memoized pairs are known-equal; pairs on the stack are assumed equal
    // (cycles). A pair is memoized only after it compares equal, so a
    // failed Map/Set candidate cannot poison later candidates.
    if (seen.get(x as object)?.has(y as object)) return true
    if (stack.some(([px, py]) => px === x && py === y)) return true
    stack.push([x as object, y as object])
    try {
      const result = compare(x, y)
      if (result) {
        let partners = seen.get(x as object)
        if (!partners) {
          partners = new WeakSet<object>()
          seen.set(x as object, partners)
        }
        partners.add(y as object)
      }
      return result
    } finally {
      stack.pop()
    }
  }
  const compare = (x: object, y: object): boolean => {
    if (Object.getPrototypeOf(x) !== Object.getPrototypeOf(y)) return false
    const ownProps = (skip?: (key: string | symbol) => boolean): boolean => {
      const xKeys = Reflect.ownKeys(x as object).filter(key => !skip?.(key))
      const yKeys = Reflect.ownKeys(y as object).filter(key => !skip?.(key))
      return (
        xKeys.length === yKeys.length &&
        xKeys.every(
          key =>
            Object.prototype.hasOwnProperty.call(y, key) &&
            inner((x as Record<string | symbol, unknown>)[key], (y as Record<string | symbol, unknown>)[key]),
        )
      )
    }
    if (x instanceof Date || y instanceof Date)
      return x instanceof Date && y instanceof Date && Object.is(x.getTime(), y.getTime()) && ownProps()
    if (x instanceof RegExp || y instanceof RegExp)
      return (
        x instanceof RegExp &&
        y instanceof RegExp &&
        x.source === y.source &&
        x.flags === y.flags &&
        x.lastIndex === y.lastIndex &&
        ownProps(key => key === 'lastIndex')
      )
    if (x instanceof Error || y instanceof Error)
      return (
        x instanceof Error &&
        y instanceof Error &&
        x.name === y.name &&
        x.message === y.message &&
        inner(x.cause, y.cause) &&
        ownProps(key => key === 'name' || key === 'message' || key === 'stack' || key === 'cause')
      )
    if (ArrayBuffer.isView(x) || ArrayBuffer.isView(y)) {
      if (!ArrayBuffer.isView(x) || !ArrayBuffer.isView(y)) return false
      if (x.constructor !== y.constructor || x.byteLength !== y.byteLength) return false
      const bx = new Uint8Array(x.buffer, x.byteOffset, x.byteLength)
      const by = new Uint8Array(y.buffer, y.byteOffset, y.byteLength)
      const length = (x as { length?: number }).length ?? 0
      return (
        bx.every((byte, index) => byte === by[index]) &&
        ownProps(key => {
          if (key === 'length' || key === 'byteLength' || key === 'byteOffset' || key === 'buffer') return true
          const index = typeof key === 'string' ? Number(key) : Number.NaN
          return Number.isInteger(index) && index >= 0 && index < length && String(index) === key
        })
      )
    }
    const isBuffer = (v: unknown): boolean =>
      v instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && v instanceof SharedArrayBuffer)
    if (isBuffer(x) || isBuffer(y)) {
      if (!isBuffer(x) || !isBuffer(y) || x.constructor !== y.constructor) return false
      const xb = x as ArrayBuffer
      const yb = y as ArrayBuffer
      if (xb.byteLength !== yb.byteLength) return false
      const bx = new Uint8Array(xb)
      const by = new Uint8Array(yb)
      return bx.every((byte, index) => byte === by[index]) && ownProps(key => key === 'byteLength')
    }
    if (x instanceof Map || y instanceof Map) {
      if (!(x instanceof Map) || !(y instanceof Map) || x.size !== y.size || !ownProps()) return false
      const yEntries = [...y.entries()]
      const used = new Array<boolean>(yEntries.length).fill(false)
      for (const [key, item] of x.entries()) {
        const index = yEntries.findIndex(([yKey, yItem], i) => !used[i] && inner(key, yKey) && inner(item, yItem))
        if (index === -1) return false
        used[index] = true
      }
      return true
    }
    if (x instanceof Set || y instanceof Set) {
      if (!(x instanceof Set) || !(y instanceof Set) || x.size !== y.size || !ownProps()) return false
      const yItems = [...y.values()]
      const used = new Array<boolean>(yItems.length).fill(false)
      for (const item of x.values()) {
        const index = yItems.findIndex((yItem, i) => !used[i] && inner(item, yItem))
        if (index === -1) return false
        used[index] = true
      }
      return true
    }
    if (Array.isArray(x) !== Array.isArray(y)) return false
    if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length) return false
    return ownProps(key => Array.isArray(x) && key === 'length')
  }
  return inner(a, b)
}

export const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

export const UNSAFE_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

export const isSafePathSegment = (segment: string | number): boolean =>
  typeof segment !== 'string' || !UNSAFE_PATH_SEGMENTS.has(segment)

export const assertSafePath = (path: HistoryPath, allowEmpty = false): void => {
  if (path.length === 0 && !allowEmpty) {
    throw new Error('useHistory: path must not be empty')
  }
  for (const segment of path) {
    if (!isSafePathSegment(segment)) {
      throw new Error(`useHistory: unsafe path segment "${String(segment)}"`)
    }
  }
}

export const hasStructuralArrayOps = (ops: readonly HistoryOp[]): boolean =>
  ops.some(op => op.kind === 'insert' || op.kind === 'remove')

/**
 * Builds only changed-path ops; never stores full state snapshots. A
 * (before, after) pair currently being diffed is not re-entered (cycles), and
 * a repeated shared pair that already completed is emitted as one leaf set at
 * the repeated path instead of expanding its subgraph again (avoiding
 * exponential work on DAGs), so later locations do not get per-leaf ops.
 */
export const diffOps = (
  before: unknown,
  after: unknown,
  path: HistoryPath,
  ops: HistoryOp[],
  stack: Array<[object, object]> = [],
  seen: WeakMap<object, WeakSet<object>> = new WeakMap(),
): void => {
  if (Object.is(before, after)) return
  const bothObjects = before !== null && after !== null && typeof before === 'object' && typeof after === 'object'
  if (bothObjects) {
    if (stack.some(([b, a]) => b === before && a === after)) return
    let partners = seen.get(before as object)
    if (partners?.has(after as object)) {
      // Repeated shared pair: one leaf replacement instead of re-expanding
      // the subgraph at every path (which is exponential for DAGs).
      if (!equalValue(before, after))
        ops.push({ kind: 'set', path, before: cloneValue(before), after: cloneValue(after) })
      return
    }
    if (!partners) {
      partners = new WeakSet<object>()
      seen.set(before as object, partners)
    }
    partners.add(after as object)
    stack.push([before as object, after as object])
  }
  try {
    diffOpsInner(before, after, path, ops, stack, seen)
  } finally {
    if (bothObjects) stack.pop()
  }
}
export const diffOpsInner = (
  before: unknown,
  after: unknown,
  path: HistoryPath,
  ops: HistoryOp[],
  stack: Array<[object, object]>,
  seen: WeakMap<object, WeakSet<object>>,
): void => {
  if (
    before !== null &&
    after !== null &&
    typeof before === 'object' &&
    typeof after === 'object' &&
    Object.getPrototypeOf(before) !== Object.getPrototypeOf(after)
  ) {
    // Plain-record recursion compares own keys only, so a prototype change
    // (including Object.prototype <-> null) must be a leaf replacement.
    if (!equalValue(before, after))
      ops.push({ kind: 'set', path, before: cloneValue(before), after: cloneValue(after) })
    return
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length === after.length) {
      for (let index = 0; index < before.length; index += 1)
        diffOps(before[index], after[index], [...path, index], ops, stack, seen)
      return
    }
    let start = 0
    while (start < before.length && start < after.length && equalValue(before[start], after[start])) start += 1
    let endBefore = before.length
    let endAfter = after.length
    while (endBefore > start && endAfter > start && equalValue(before[endBefore - 1], after[endAfter - 1])) {
      endBefore -= 1
      endAfter -= 1
    }
    const removed = before.slice(start, endBefore).map(item => cloneValue(item))
    const inserted = after.slice(start, endAfter).map(item => cloneValue(item))
    if (removed.length > 0) ops.push({ kind: 'remove', path, index: start, values: removed })
    if (inserted.length > 0) ops.push({ kind: 'insert', path, index: start, values: inserted })
    return
  }
  if (isPlainRecord(before) && isPlainRecord(after)) {
    if ([...Object.keys(before), ...Object.keys(after)].some(key => !isSafePathSegment(key))) {
      if (!equalValue(before, after))
        ops.push({ kind: 'set', path, before: cloneValue(before), after: cloneValue(after) })
      return
    }
    for (const key of Object.keys(before)) {
      if (Object.prototype.hasOwnProperty.call(after, key))
        diffOps(before[key], after[key], [...path, key], ops, stack, seen)
      else ops.push({ kind: 'delete', path: [...path, key], before: cloneValue(before[key]) })
    }
    for (const key of Object.keys(after)) {
      if (Object.prototype.hasOwnProperty.call(before, key)) continue
      ops.push({ kind: 'set', path: [...path, key], before: undefined, after: cloneValue(after[key]), hadKey: false })
    }
    return
  }
  if (!equalValue(before, after)) ops.push({ kind: 'set', path, before: cloneValue(before), after: cloneValue(after) })
}

export const getPath = (root: unknown, path: HistoryPath): unknown => {
  let current: unknown = root
  for (const key of path) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    current = (current as Record<string | number, unknown>)[key]
  }
  return current
}

export const setPath = (root: unknown, path: HistoryPath, value: unknown): void => {
  if (path.length === 0 || root === null || root === undefined || typeof root !== 'object') return
  let current = root as Record<string | number, unknown>
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index] as string | number
    const next = current[key]
    if (next === null || next === undefined || typeof next !== 'object') return
    current = next as Record<string | number, unknown>
  }
  current[path[path.length - 1] as string | number] = value
}

export const deleteAtPath = (root: unknown, path: HistoryPath): void => {
  if (path.length === 0 || root === null || root === undefined || typeof root !== 'object') return
  let current = root as Record<string | number, unknown>
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index] as string | number
    const next = current[key]
    if (next === null || next === undefined || typeof next !== 'object') return
    current = next as Record<string | number, unknown>
  }
  delete current[path[path.length - 1] as string | number]
}

/**
 * Throws when target's contents cannot be replaced with value's in place.
 * Sealed/non-configurable roots are fine when the key set is unchanged and
 * existing values are writable; adding keys needs an extensible target and
 * removing keys needs configurable properties.
 */
export const assertReplaceable = (target: unknown, value: unknown): void => {
  if (target === null || typeof target !== 'object' || value === null || typeof value !== 'object')
    throw new Error('useHistory: root replacement needs object state and value')
  if (Array.isArray(target) !== Array.isArray(value))
    throw new Error('useHistory: root replacement cannot change array/record kind')
  if (isOpaqueBuiltin(target) || isOpaqueBuiltin(value))
    throw new Error('useHistory: root replacement does not support opaque built-in roots')
  if (isBuiltinLeaf(target) || isBuiltinLeaf(value))
    throw new Error('useHistory: root replacement needs record, array, or class-instance roots')
  if (Object.getPrototypeOf(target) !== Object.getPrototypeOf(value) && !Object.isExtensible(target))
    throw new Error('useHistory: root replacement cannot change the prototype of a non-extensible root')

  if (Array.isArray(target) && Array.isArray(value) && target.length !== value.length) {
    const lengthDescriptor = Object.getOwnPropertyDescriptor(target as object, 'length')
    if (lengthDescriptor && !lengthDescriptor.writable)
      throw new Error('useHistory: root replacement cannot change a non-writable array length')
  }
  const targetKeys = Reflect.ownKeys(target as object).filter(key => !(Array.isArray(target) && key === 'length'))
  const valueKeys = new Set(Reflect.ownKeys(value as object).filter(key => !(Array.isArray(value) && key === 'length')))
  for (const key of targetKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(target as object, key)
    if (!valueKeys.has(key)) {
      if (!descriptor?.configurable)
        throw new Error('useHistory: root replacement cannot remove non-configurable properties')
    } else if (descriptor && !descriptor.configurable) {
      const writable =
        ('value' in descriptor && descriptor.writable) || ('set' in descriptor && typeof descriptor.set === 'function')
      if (!writable) throw new Error('useHistory: root replacement cannot change non-writable properties')
      const replacementDescriptor = Object.getOwnPropertyDescriptor(value as object, key)
      if (
        replacementDescriptor &&
        (descriptor.enumerable !== replacementDescriptor.enumerable ||
          'value' in descriptor !== 'value' in replacementDescriptor ||
          ('value' in descriptor &&
            'value' in replacementDescriptor &&
            descriptor.writable !== replacementDescriptor.writable) ||
          ('get' in descriptor &&
            (descriptor.get !== replacementDescriptor.get || descriptor.set !== replacementDescriptor.set)))
      )
        throw new Error('useHistory: root replacement cannot change descriptors of non-configurable properties')
    }
  }
  const targetKeySet = new Set(targetKeys)
  for (const key of valueKeys) {
    if (!targetKeySet.has(key) && !Object.isExtensible(target))
      throw new Error('useHistory: root replacement needs an extensible state root to add keys')
  }
}

/** Replaces a record/array's contents in place, preserving its identity. */
export const replaceContents = (target: unknown, value: unknown): void => {
  assertReplaceable(target, value)
  const replacement = cloneValue(value) as Record<string | symbol, unknown>
  const replacementKeys = new Set(
    Reflect.ownKeys(replacement).filter(key => !(Array.isArray(target) && key === 'length')),
  )
  for (const key of Reflect.ownKeys(target as object)) {
    if (Array.isArray(target) && key === 'length') continue
    if (!replacementKeys.has(key)) delete (target as Record<string | symbol, unknown>)[key]
  }
  for (const key of replacementKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(replacement, key)
    if (!descriptor) continue
    const existing = Object.getOwnPropertyDescriptor(target as object, key)
    if (existing && !existing.configurable) {
      // Sealed/non-configurable slot: update the value in place.
      if ('value' in descriptor && 'value' in existing) {
        if (existing.writable) {
          ;(target as Record<string | symbol, unknown>)[key] = descriptor.value
        } else {
          Object.defineProperty(target, key, { value: descriptor.value })
        }
      } else {
        ;(target as Record<string | symbol, unknown>)[key] = (replacement as Record<string | symbol, unknown>)[key]
      }
    } else {
      const sameFlags =
        existing !== undefined &&
        'value' in existing &&
        'value' in descriptor &&
        existing.writable &&
        existing.enumerable === descriptor.enumerable &&
        existing.writable === descriptor.writable &&
        existing.configurable === descriptor.configurable
      const freshPlain =
        existing === undefined &&
        'value' in descriptor &&
        descriptor.writable &&
        descriptor.enumerable &&
        descriptor.configurable
      let inheritedBlocksAssignment = false
      if (freshPlain) {
        // An inherited setter or non-writable property would intercept the
        // assignment (old prototype is still active until the end).
        let proto = Object.getPrototypeOf(target as object)
        while (proto) {
          const inherited = Object.getOwnPropertyDescriptor(proto, key)
          if (inherited) {
            inheritedBlocksAssignment = !('value' in inherited) || !inherited.writable
            break
          }
          proto = Object.getPrototypeOf(proto)
        }
      }
      if (key !== '__proto__' && (sameFlags || (freshPlain && !inheritedBlocksAssignment))) {
        // Assignment goes through framework set traps (Vue/Svelte proxies)
        // and creates/updates writable data slots without changing flags.
        ;(target as Record<string | symbol, unknown>)[key] = descriptor.value
      } else {
        Object.defineProperty(target, key, descriptor)
      }
    }
  }
  if (Array.isArray(target) && Array.isArray(replacement)) target.length = replacement.length
  // Restore the prototype last so assignments above cannot invoke setters
  // from the incoming prototype instead of creating own properties.
  if (Object.getPrototypeOf(target) !== Object.getPrototypeOf(replacement))
    Object.setPrototypeOf(target, Object.getPrototypeOf(replacement))
}

export const applyHistoryOp = (target: unknown, op: HistoryOp, direction: 'forward' | 'inverse'): void => {
  assertSafePath(op.path, op.kind !== 'delete')
  if (op.kind === 'set') {
    if (op.path.length === 0) {
      replaceContents(target, direction === 'forward' ? op.after : op.before)
    } else if (direction === 'inverse' && op.hadKey === false) {
      deleteAtPath(target, op.path)
    } else {
      setPath(target, op.path, cloneValue(direction === 'forward' ? op.after : op.before))
    }
    return
  }
  if (op.kind === 'delete') {
    if (direction === 'forward') deleteAtPath(target, op.path)
    else setPath(target, op.path, cloneValue(op.before))
    return
  }
  const array = getPath(target, op.path)
  if (!Array.isArray(array)) return
  if (op.kind === 'insert') {
    if (direction === 'forward') {
      array.splice(op.index, 0, ...op.values.map(item => cloneValue(item)))
    } else {
      array.splice(op.index, op.values.length)
    }
  } else if (direction === 'forward') {
    array.splice(op.index, op.values.length)
  } else {
    array.splice(op.index, 0, ...op.values.map(item => cloneValue(item)))
  }
}

/**
 * Throws when an op cannot apply to the given state root, including when
 * its before-values do not describe the current state (a fabricated before
 * would make undo invent state that never existed).
 */
export const validateOpAgainst = (root: unknown, op: HistoryOp): void => {
  if (op.kind === 'set' && op.hadKey !== undefined && op.hadKey !== false)
    throw new Error('useHistory: hadKey may only be false (absent key)')
  assertSafePath(op.path, op.kind !== 'delete')
  if (op.kind === 'set' && op.path.length === 0) {
    if (root === null || typeof root !== 'object' || op.after === null || typeof op.after !== 'object') {
      throw new Error('useHistory: root replacement needs object state and value')
    }
    if (Array.isArray(root) !== Array.isArray(op.after)) {
      throw new Error('useHistory: root replacement cannot change array/record kind')
    }
    if (!equalValue(root, op.before)) {
      throw new Error('useHistory: root set before-value does not match current state')
    }
    // Both directions must be applicable, or the event would stick on the
    // undo stack. The inverse direction is approximated by checking the
    // after-value as a target for the before-value.
    assertReplaceable(root, op.after)
    assertReplaceable(op.after, op.before)
    return
  }
  if (op.kind === 'set' || op.kind === 'delete') {
    const parent = getPath(root, op.path.slice(0, -1))
    if (parent === null || typeof parent !== 'object') {
      throw new Error(`useHistory: path "${op.path.join('.')}" does not exist`)
    }
    const last = op.path[op.path.length - 1] as string | number
    if (Array.isArray(parent)) {
      if (typeof last !== 'number' || !Number.isInteger(last) || last < 0 || last >= parent.length) {
        throw new Error(`useHistory: index ${String(last)} is out of range for "${op.path.join('.')}"`)
      }
    }
    const hasKey = Object.prototype.hasOwnProperty.call(parent, last)
    if (op.kind === 'delete' && !hasKey) {
      throw new Error(`useHistory: cannot delete absent key "${op.path.join('.')}"`)
    }
    if (op.kind === 'set' && op.hadKey === false && hasKey) {
      throw new Error(`useHistory: set op claims "${op.path.join('.')}" is absent but it exists`)
    }
    if (hasKey && !equalValue((parent as Record<string | number, unknown>)[last], op.before)) {
      throw new Error(`useHistory: before-value does not match current state at "${op.path.join('.')}"`)
    }
    return
  }
  const array = getPath(root, op.path)
  if (!Array.isArray(array)) {
    throw new Error(`useHistory: path "${op.path.join('.')}" is not an array`)
  }
  if (!Number.isInteger(op.index) || op.index < 0 || op.index > array.length) {
    throw new Error(`useHistory: index ${op.index} is out of range for "${op.path.join('.')}"`)
  }
  if (op.kind === 'remove') {
    if (op.index + op.values.length > array.length) {
      throw new Error(`useHistory: remove at ${op.index} exceeds "${op.path.join('.')}" length`)
    }
    if (!equalValue(array.slice(op.index, op.index + op.values.length), op.values)) {
      throw new Error(`useHistory: remove values do not match current state at "${op.path.join('.')}"`)
    }
  }
}

/**
 * Applies ops in forward or inverse order; inverse order reverses structural ops.
 * Best-effort rollback restores already-applied ops if a later op throws; custom
 * write adapters must still provide atomic state commits for their own stores.
 * Array policy: structural insert/remove ops are page-only barriers and clear
 * touched scoped stacks; use stable IDs for independently scoped row edits.
 */
export const applyHistoryOps = (target: unknown, ops: readonly HistoryOp[], direction: 'forward' | 'inverse'): void => {
  const count = ops.length
  for (let stepIndex = 0; stepIndex < count; stepIndex += 1) {
    const opIndex = direction === 'forward' ? stepIndex : count - 1 - stepIndex
    try {
      applyHistoryOp(target, ops[opIndex], direction)
    } catch (error) {
      const inverse = direction === 'forward' ? 'inverse' : 'forward'
      const rollbackErrors: unknown[] = []
      for (let rollback = stepIndex - 1; rollback >= 0; rollback -= 1) {
        const previousIndex = direction === 'forward' ? rollback : count - 1 - rollback
        try {
          applyHistoryOp(target, ops[previousIndex], inverse)
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError)
        }
      }
      if (rollbackErrors.length > 0) {
        console.error('useHistory: rollback failed after a history op threw', { error, rollbackErrors })
      }
      throw error
    }
  }
}

export const cloneOp = (op: HistoryOp): HistoryOp => {
  if (op.kind === 'set') {
    return {
      kind: 'set',
      path: [...op.path],
      before: cloneValue(op.before),
      after: cloneValue(op.after),
      ...(op.hadKey === false ? { hadKey: false } : {}),
    }
  }
  if (op.kind === 'delete') {
    return { kind: 'delete', path: [...op.path], before: cloneValue(op.before) }
  }
  return {
    kind: op.kind,
    path: [...op.path],
    index: op.index,
    values: op.values.map(item => cloneValue(item)),
  }
}

export interface HistoryStack<Scope extends string> {
  scope: Scope | null
  undo: HistoryEvent<Scope>[]
  redo: HistoryEvent<Scope>[]
}

export interface HistoryEvent<Scope extends string> {
  kind: 'edit' | 'reset'
  scope: Scope | null
  /** Live set of stacks currently holding this event. */
  stacks: Set<HistoryStack<Scope>>
  key: string
  sealed: boolean
  ops: HistoryOp[]
  meta?: unknown
}

/** Owns page/scoped stacks, event membership, limit trimming, and pruning. */
export function createHistoryStacks<Scope extends string>(limit: number, scopeLimit: number) {
  const page: HistoryStack<Scope> = { scope: null, undo: [], redo: [] }
  const scoped = new Map<Scope, HistoryStack<Scope>>()
  const controlsCache = new Map<Scope, HistoryControls>()
  let redoCount = 0

  const stackFor = (scope: Scope): HistoryStack<Scope> => {
    let stack = scoped.get(scope)
    if (!stack) {
      stack = { scope, undo: [], redo: [] }
      scoped.set(scope, stack)
    }
    return stack
  }

  const pruneStack = (stack: HistoryStack<Scope>): void => {
    if (stack.scope === null || stack.undo.length > 0 || stack.redo.length > 0) return
    if (scoped.get(stack.scope) === stack) {
      scoped.delete(stack.scope)
    }
  }

  const removeEvent = (
    stack: HistoryStack<Scope>,
    direction: 'undo' | 'redo',
    event: HistoryEvent<Scope>,
    prune = true,
  ): void => {
    const list = stack[direction]
    const index = list.indexOf(event)
    if (index === -1) return
    list.splice(index, 1)
    if (direction === 'redo') redoCount -= 1
    if (!stack.undo.includes(event) && !stack.redo.includes(event)) {
      event.stacks.delete(stack)
    }
    if (prune) pruneStack(stack)
  }

  const pushEventToStack = (
    stack: HistoryStack<Scope>,
    direction: 'undo' | 'redo',
    event: HistoryEvent<Scope>,
  ): void => {
    const list = stack[direction]
    list.push(event)
    event.stacks.add(stack)
    if (direction === 'redo') redoCount += 1
    const max = stack.scope === null ? limit : scopeLimit
    if (list.length > max) {
      const removed = list[0]
      if (removed) removeEvent(stack, direction, removed)
    }
  }

  const clearList = (stack: HistoryStack<Scope>, direction: 'undo' | 'redo'): void => {
    const list = stack[direction]
    if (list.length === 0) return
    const removed = list.splice(0)
    if (direction === 'redo') redoCount -= removed.length
    for (const event of removed) {
      if (!stack.undo.includes(event) && !stack.redo.includes(event)) {
        event.stacks.delete(stack)
      }
    }
    pruneStack(stack)
  }

  const clearAllRedo = (): void => {
    if (redoCount === 0) return
    clearList(page, 'redo')
    for (const stack of scoped.values()) clearList(stack, 'redo')
  }

  const clearAllScoped = (): void => {
    for (const stack of scoped.values()) {
      clearList(stack, 'undo')
      clearList(stack, 'redo')
    }
  }

  const clearScopedRoots = (ops: readonly HistoryOp[]): void => {
    for (const op of ops) {
      if (op.path.length === 0) {
        clearAllScoped()
        return
      }
      const root = op.path[0]
      if (typeof root !== 'string') continue
      const stack = scoped.get(root as Scope)
      if (!stack) continue
      clearList(stack, 'undo')
      clearList(stack, 'redo')
    }
  }

  // Moves one event only across stacks that currently hold it, so clearing
  // a scoped stack can never be undone back into existence.
  const moveEvent = (event: HistoryEvent<Scope>, from: 'undo' | 'redo', to: 'undo' | 'redo'): void => {
    const stacks = [...event.stacks]
    for (const stack of stacks) removeEvent(stack, from, event, false)
    for (const stack of stacks) pushEventToStack(stack, to, event)
    for (const stack of stacks) pruneStack(stack)
  }

  const pushEvent = (data: Omit<HistoryEvent<Scope>, 'stacks'>): HistoryEvent<Scope> => {
    const event: HistoryEvent<Scope> = { ...data, stacks: new Set<HistoryStack<Scope>>() }
    pushEventToStack(page, 'undo', event)
    if (event.scope) pushEventToStack(stackFor(event.scope), 'undo', event)
    return event
  }

  return {
    page,
    scoped,
    controlsCache,
    stackFor,
    pruneStack,
    removeEvent,
    clearAllRedo,
    clearAllScoped,
    clearScopedRoots,
    moveEvent,
    pushEvent,
  }
}

export interface HotkeyRegistry {
  handlers: Array<(event: KeyboardEvent) => 'handled' | 'pass' | 'stop'>
  listener: (event: KeyboardEvent) => void
}

export const hotkeyRegistries = new WeakMap<object, HotkeyRegistry>()

/**
 * Registers the keydown handler and returns its teardown. Instances sharing
 * a target are coordinated: only the most recently registered responds, and
 * disposing it re-activates the previous one. No target (SSR) is a no-op.
 */
export const registerHistoryHotkeys = <Scope extends string>(
  option: boolean | HistoryHotkeys | undefined,
  history: HistoryController<Scope>,
): (() => void) | undefined => {
  const hotkeys = resolveHotkeys(option)
  if (!hotkeys || !hotkeys.target) return undefined
  const target = hotkeys.target
  const onKeyDown = (event: KeyboardEvent): 'handled' | 'pass' | 'stop' => {
    if (event.defaultPrevented) return 'stop'
    if (hotkeys.shouldIgnore?.(event, event.target) || (!hotkeys.allowInInputs && isTextEditingTarget(event.target))) {
      return 'stop'
    }
    if (hotkeys.undo.some(binding => matchesHotkey(event, binding))) {
      if (!history.page.canUndo) return 'pass'
      event.preventDefault()
      history.page.undo()
      return 'handled'
    }
    if (hotkeys.redo.some(binding => matchesHotkey(event, binding))) {
      if (!history.page.canRedo) return 'pass'
      event.preventDefault()
      history.page.redo()
      return 'handled'
    }
    return 'pass'
  }
  let registry = hotkeyRegistries.get(target)
  if (!registry) {
    const created: HotkeyRegistry = {
      handlers: [],
      listener: (event: KeyboardEvent): void => {
        for (let i = created.handlers.length - 1; i >= 0; i -= 1) if (created.handlers[i]?.(event) !== 'pass') break
      },
    }
    registry = created
    hotkeyRegistries.set(target, registry)
    target.addEventListener('keydown', registry.listener as EventListener)
  }
  const active = registry
  active.handlers.push(onKeyDown)
  return () => {
    const index = active.handlers.indexOf(onKeyDown)
    if (index !== -1) active.handlers.splice(index, 1)
    if (active.handlers.length === 0) {
      target.removeEventListener('keydown', active.listener as EventListener)
      hotkeyRegistries.delete(target)
    }
  }
}
