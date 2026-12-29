import { onDestroy } from 'svelte'
import {
  applyHistoryOp,
  applyHistoryOps,
  assertRootStateKind,
  assertSafePath,
  cloneOp,
  cloneValue,
  createHistoryStacks,
  diffOps,
  equalValue,
  getPath,
  hasStructuralArrayOps,
  HISTORY_DEFAULTS,
  registerHistoryHotkeys,
  validateOpAgainst,
  type HistoryChange,
  type HistoryControls,
  type HistoryEvent,
  type HistoryMutationMeta,
  type HistoryOp,
  type HistoryOptions,
  type HistoryPatch,
  type HistoryPath,
  type HistoryStack,
  type HistoryController,
} from './history'

export function useHistory<State, Scope extends string = string>(
  options: HistoryOptions<State, Scope>,
): HistoryController<Scope> {
  type Stack = HistoryStack<Scope>
  type Event = HistoryEvent<Scope>

  const revision = $state({ value: 0 })
  let pageControls: HistoryControls | null = null
  let lastRecordedAt = Number.NEGATIVE_INFINITY
  const limit = options.limit ?? HISTORY_DEFAULTS.limit
  const scopeLimit = options.scopeLimit ?? Math.min(HISTORY_DEFAULTS.scopeLimit, limit)
  const coalesceMs = options.coalesceMs ?? HISTORY_DEFAULTS.coalesceMs
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('useHistory: limit must be a positive integer')
  }
  if (!Number.isInteger(scopeLimit) || scopeLimit < 1) {
    throw new RangeError('useHistory: scopeLimit must be a positive integer')
  }
  if (!Number.isFinite(coalesceMs) || coalesceMs < 0) {
    throw new RangeError('useHistory: coalesceMs must be a finite number >= 0')
  }
  const store = createHistoryStacks<Scope>(limit, scopeLimit)
  const {
    page,
    scoped,
    controlsCache,
    stackFor,
    removeEvent,
    clearAllRedo,
    clearAllScoped,
    clearScopedRoots,
    moveEvent,
    pushEvent,
  } = store
  const stateTarget = options.state
  const readState =
    options.read ??
    ((): State => {
      if (stateTarget === undefined) throw new Error('useHistory: provide state or read')
      return stateTarget
    })
  const snapshotState = (): State => cloneValue(readState())
  const readPathValue = (path: HistoryPath): unknown => {
    if (options.readPath) return options.readPath(path)
    if (stateTarget !== undefined) return getPath(stateTarget, path)
    return getPath(readState(), path)
  }
  const validationRoot = (): unknown =>
    stateTarget !== undefined ? stateTarget : options.read ? readState() : undefined
  const writePatch = options.write
    ? (patch: HistoryPatch): void =>
        options.write?.({
          kind: 'ops',
          ops: patch.ops.map(cloneOp),
          direction: patch.direction,
        })
    : (patch: HistoryPatch): void => {
        if (stateTarget === undefined) throw new Error('useHistory: provide state or write')
        applyHistoryOps(stateTarget, patch.ops, patch.direction)
      }

  const initial: State =
    typeof options.initial === 'function'
      ? cloneValue((options.initial as () => State)())
      : options.initial !== undefined
        ? cloneValue(options.initial)
        : snapshotState()

  const bump = (): void => void (revision.value += 1)

  /** Baseline for observe mode; always synced after history-driven writes. */
  let observedBefore: State = options.mode === 'observe' ? snapshotState() : initial
  let applying = false

  const runSilently = <R>(fn: () => R): R => {
    const previous = applying
    applying = true
    try {
      return fn()
    } finally {
      applying = previous
    }
  }

  const syncObserved = (): void => {
    if (options.mode === 'observe') observedBefore = snapshotState()
  }

  const runMutation = <R>(fn: () => R): R => {
    try {
      return runSilently(fn)
    } finally {
      syncObserved()
    }
  }

  /** Best-effort restore to a snapshot after a throwing mutation. */
  const rollbackTo = (before: State): boolean => {
    try {
      const current = snapshotState()
      const ops: HistoryOp[] = []
      diffOps(before, current, [], ops)
      if (ops.length > 0) {
        runMutation(() => writePatch({ kind: 'ops', ops, direction: 'inverse' }))
      }
      return equalValue(snapshotState(), before)
    } catch (rollbackError) {
      console.error('useHistory: rollback write failed', { rollbackError })
      return false
    }
  }

  const reportRollbackFailure = (context: string, error: unknown): void => {
    console.error(`useHistory: failed to restore state after ${context} threw; state may be partially changed`, {
      error,
    })
  }

  const hasOwnKey = (root: unknown, key: PropertyKey): boolean =>
    root !== null &&
    (typeof root === 'object' || typeof root === 'function') &&
    Object.prototype.hasOwnProperty.call(root, key)

  const pathPresence = (root: unknown, key: PropertyKey, value: unknown): boolean => {
    if (root !== null && (typeof root === 'object' || typeof root === 'function')) return hasOwnKey(root, key)
    return value !== undefined
  }

  const samePresenceValue = (
    leftPresent: boolean,
    leftValue: unknown,
    rightPresent: boolean,
    rightValue: unknown,
  ): boolean => leftPresent === rightPresent && (!leftPresent || equalValue(leftValue, rightValue))

  /** Root ops must be writable and undoable before they are recorded. */
  const validateRootOps = (stateBefore: State, ops: readonly HistoryOp[]): void => {
    for (const op of ops) {
      if (op.kind === 'set' && op.path.length === 0) validateOpAgainst(stateBefore as unknown, op)
    }
  }

  const emitChange = (change: HistoryChange<Scope>): void => {
    options.onChange?.({
      ...change,
      ops: change.ops.map(cloneOp),
      ...(change.meta !== undefined ? { meta: cloneValue(change.meta) } : {}),
    })
  }

  const emitEdit = (
    scope: Scope | null,
    key: string,
    ops: readonly HistoryOp[],
    meta: unknown,
    coalesced: boolean,
  ): void => {
    emitChange({
      kind: 'edit',
      scope,
      key,
      ops,
      direction: 'forward',
      coalesced,
      ...(meta !== undefined ? { meta } : {}),
    })
  }

  const samePath = (a: HistoryPath, b: HistoryPath): boolean =>
    a.length === b.length && a.every((part, index) => part === b[index])

  const combineLeafOps = (
    first: Extract<HistoryOp, { kind: 'set' | 'delete' }>,
    incoming: Extract<HistoryOp, { kind: 'set' | 'delete' }>,
  ): HistoryOp | null => {
    const fromPresent = first.kind === 'set' ? first.hadKey !== false : true
    const fromValue = first.before
    const toPresent = incoming.kind === 'set'
    const toValue = incoming.kind === 'set' ? incoming.after : undefined
    if (fromPresent === toPresent && (!fromPresent || equalValue(fromValue, toValue))) return null
    if (toPresent) {
      return {
        kind: 'set',
        path: [...first.path],
        before: cloneValue(fromValue),
        after: cloneValue(toValue),
        ...(fromPresent ? {} : { hadKey: false }),
      }
    }
    return { kind: 'delete', path: [...first.path], before: cloneValue(fromValue) }
  }

  const mergeOps = (existing: HistoryOp[], incoming: readonly HistoryOp[]): void => {
    for (const op of incoming) {
      if (op.kind !== 'set' && op.kind !== 'delete') {
        existing.push(cloneOp(op))
        continue
      }
      // Fold into the trailing op for this path only; never merge across an
      // intervening delete/remove on the same path.
      const index = existing.findLastIndex(candidate => samePath(candidate.path, op.path))
      const prior = index === -1 ? undefined : existing[index]
      if (prior && (prior.kind === 'set' || prior.kind === 'delete')) {
        const combined = combineLeafOps(prior, op)
        if (combined === null) {
          existing.splice(index, 1)
        } else {
          existing[index] = combined
        }
      } else {
        existing.push(cloneOp(op))
      }
    }
  }

  const recordOps = (
    ops: HistoryOp[],
    requestedScope: Scope | null,
    keyOverride?: string,
    meta?: unknown,
    forceCoalesce = false,
  ): boolean => {
    if (ops.length === 0) return false
    const structural = hasStructuralArrayOps(ops)
    const scope = eventScopeFor(ops, requestedScope, structural)
    const key = keyOverride ?? scope ?? ''
    const now = Date.now()
    const last = page.undo[page.undo.length - 1]
    const canCoalesce =
      !structural &&
      last !== undefined &&
      last.kind === 'edit' &&
      !last.sealed &&
      last.scope === scope &&
      last.key === key &&
      ((forceCoalesce && lastRecordedAt !== Number.NEGATIVE_INFINITY) ||
        (coalesceMs > 0 && now - lastRecordedAt <= coalesceMs))
    if (canCoalesce && last) {
      mergeOps(last.ops, ops)
      if (meta !== undefined) last.meta = cloneValue(meta)
      if (last.ops.length === 0) {
        removeEvent(page, 'undo', last)
        if (last.scope) {
          const scopeStack = scoped.get(last.scope)
          if (scopeStack) removeEvent(scopeStack, 'undo', last)
        }
        lastRecordedAt = Number.NEGATIVE_INFINITY
        bump()
        emitEdit(last.scope, last.key, ops, last.meta, true)
        return false
      }
      if (scope === null) clearScopedRoots(ops) // only when the event survives
      lastRecordedAt = now
      bump()
      emitEdit(last.scope, last.key, ops, last.meta, true)
      return true
    }
    clearAllRedo()
    const event = pushEvent({
      kind: 'edit',
      scope,
      key,
      sealed: structural,
      ops,
      ...(meta !== undefined ? { meta: cloneValue(meta) } : {}),
    })
    if (scope === null) clearScopedRoots(ops) // only when the event survives
    lastRecordedAt = now
    bump()
    emitEdit(event.scope, event.key, event.ops, event.meta, false)
    return true
  }

  const isDirtyInternal = (scope?: Scope): boolean => {
    if (!scope) return !equalValue(readState(), initial)
    const currentRoot = validationRoot()
    const currentValue = readPathValue([scope])
    const baseValue = getPath(initial, [scope])
    const currentPresent = pathPresence(currentRoot, scope, currentValue)
    const basePresent = pathPresence(initial, scope, baseValue)
    return !samePresenceValue(currentPresent, currentValue, basePresent, baseValue)
  }

  const canResetInternal = (scope?: Scope): boolean =>
    options.canReset ? options.canReset(scope) : isDirtyInternal(scope)

  const eventScopeFor = (
    ops: readonly HistoryOp[],
    requested: Scope | null,
    structural = hasStructuralArrayOps(ops),
  ): Scope | null => {
    if (!requested || ops.length === 0 || structural) return null
    return ops.every(op => op.path[0] === requested) ? requested : null
  }

  const reset = (scope?: Scope): void => {
    if (scope) assertSafePath([scope])
    if (!canResetInternal(scope)) return
    let ops: HistoryOp[] = []
    let writeOps: HistoryOp[] = []

    if (scope) {
      const beforeValue = readPathValue([scope])
      const rootBefore = validationRoot()
      const beforePresent = pathPresence(rootBefore, scope, beforeValue)
      let targetValue: unknown
      let targetPresent: boolean
      const stateBefore = options.reset && (stateTarget !== undefined || options.read) ? snapshotState() : undefined
      try {
        if (options.reset) {
          const result = runMutation(() => options.reset?.(scope))
          if (result !== undefined) {
            targetValue = getPath(result, [scope])
            targetPresent = pathPresence(result, scope, targetValue)
          } else {
            targetValue = readPathValue([scope])
            targetPresent = pathPresence(validationRoot(), scope, targetValue)
          }
        } else {
          targetValue = getPath(initial, [scope])
          targetPresent = pathPresence(initial, scope, targetValue)
        }
      } catch (error) {
        if (stateBefore !== undefined) {
          if (!rollbackTo(stateBefore)) reportRollbackFailure('scoped reset', error)
        } else {
          // Write-only adapter: best-effort restore of just the scope.
          try {
            const currentValue = readPathValue([scope])
            const currentPresent = pathPresence(validationRoot(), scope, currentValue)
            if (!samePresenceValue(currentPresent, currentValue, beforePresent, beforeValue)) {
              const restoreOps: HistoryOp[] = beforePresent
                ? [
                    {
                      kind: 'set',
                      path: [scope],
                      before: cloneValue(currentValue),
                      after: cloneValue(beforeValue),
                      ...(currentPresent ? {} : { hadKey: false }),
                    },
                  ]
                : [{ kind: 'delete', path: [scope], before: cloneValue(currentValue) }]
              runMutation(() => writePatch({ kind: 'ops', ops: restoreOps, direction: 'forward' }))
            }
          } catch (rollbackError) {
            console.error('useHistory: scoped reset rollback failed', { scope, error, rollbackError })
          }
        }
        throw error
      }
      if (stateBefore !== undefined) {
        // A scoped reset callback must only touch its scope; anything else
        // would be an unrecorded side effect, so roll back and reject it.
        const stripScope = (value: unknown) => {
          const copy = cloneValue(value) as Record<string, unknown>
          if (copy !== null && typeof copy === 'object') delete copy[scope]
          return copy
        }
        if (!equalValue(stripScope(stateBefore), stripScope(snapshotState()))) {
          const scopeError = new Error(`useHistory: scoped reset for "${scope}" changed state outside its scope`)
          if (!rollbackTo(stateBefore)) reportRollbackFailure('scoped reset side-effect check', scopeError)
          throw scopeError
        }
      }
      // Write from wherever the callback left state to the target; record
      // the event from the pre-reset value to the target.
      const currentValue = readPathValue([scope])
      const rootNow = validationRoot()
      const currentPresent = pathPresence(rootNow, scope, currentValue)
      if (!samePresenceValue(currentPresent, currentValue, targetPresent, targetValue)) {
        writeOps = targetPresent
          ? [
              {
                kind: 'set',
                path: [scope],
                before: cloneValue(currentValue),
                after: cloneValue(targetValue),
                ...(currentPresent ? {} : { hadKey: false }),
              },
            ]
          : [{ kind: 'delete', path: [scope], before: cloneValue(currentValue) }]
      }
      if (samePresenceValue(beforePresent, beforeValue, targetPresent, targetValue)) {
        if (writeOps.length > 0) {
          runMutation(() => writePatch({ kind: 'ops', ops: writeOps, direction: 'forward' }))
        }
        return
      }
      ops = targetPresent
        ? [
            {
              kind: 'set',
              path: [scope],
              before: cloneValue(beforeValue),
              after: cloneValue(targetValue),
              ...(beforePresent ? {} : { hadKey: false }),
            },
          ]
        : [{ kind: 'delete', path: [scope], before: cloneValue(beforeValue) }]
    } else {
      const before = snapshotState()
      let target: State
      try {
        if (options.reset) {
          const result = runMutation(() => options.reset?.(scope))
          target = result !== undefined ? cloneValue(result as State) : snapshotState()
        } else {
          target = initial
        }
      } catch (error) {
        if (!rollbackTo(before)) reportRollbackFailure('page reset', error)
        throw error
      }
      diffOps(before, target, [], ops)
      const current = snapshotState()
      diffOps(current, target, [], writeOps)
      if (ops.length === 0) {
        if (writeOps.length > 0) {
          runMutation(() => writePatch({ kind: 'ops', ops: writeOps, direction: 'forward' }))
        }
        return
      }
    }

    if (writeOps.length > 0) {
      runMutation(() => writePatch({ kind: 'ops', ops: writeOps, direction: 'forward' }))
    }
    clearAllRedo()
    let event: Event
    if (scope) {
      event = pushEvent({
        kind: 'reset',
        scope,
        key: scope,
        sealed: true,
        ops,
      })
    } else {
      // Whole-page Reset invalidates scoped stacks; page Undo keeps this step.
      clearAllScoped()
      event = pushEvent({
        kind: 'reset',
        scope: null,
        key: 'reset-all',
        sealed: true,
        ops,
      })
    }
    lastRecordedAt = Number.NEGATIVE_INFINITY
    bump()
    emitChange({
      kind: 'reset',
      scope: event.scope,
      key: event.key,
      ops: event.ops,
      direction: 'forward',
    })
  }

  const step = (direction: 'undo' | 'redo', scope?: Scope): void => {
    const stack = scope ? scoped.get(scope) : page
    if (!stack) return
    const sourceDir = direction === 'undo' ? 'undo' : 'redo'
    const targetDir = direction === 'undo' ? 'redo' : 'undo'
    const source = stack[sourceDir]
    const event = source[source.length - 1]
    if (!event) return
    runMutation(() =>
      writePatch({
        kind: 'ops',
        ops: event.ops,
        direction: direction === 'undo' ? 'inverse' : 'forward',
      }),
    )
    moveEvent(event, sourceDir, targetDir)
    lastRecordedAt = Number.NEGATIVE_INFINITY
    bump()
    emitChange({
      kind: direction,
      scope: event.scope,
      key: event.key,
      ops: event.ops,
      direction: direction === 'undo' ? 'inverse' : 'forward',
      ...(event.meta !== undefined ? { meta: event.meta } : {}),
    })
  }

  const run = <R>(fn: () => R, meta: HistoryMutationMeta<Scope> = {}): R => {
    const before = snapshotState()
    assertRootStateKind(before as unknown)
    let result: R
    try {
      result = runSilently(fn)
    } catch (error) {
      const rolledBack = rollbackTo(before)
      if (!rolledBack) reportRollbackFailure('run', error)
      if (options.mode === 'observe') {
        observedBefore = rolledBack ? before : snapshotState()
      }
      throw error
    }
    const after = snapshotState()
    const ops: HistoryOp[] = []
    diffOps(before, after, [], ops)
    try {
      validateRootOps(before, ops)
    } catch (error) {
      const rolledBack = rollbackTo(before)
      if (!rolledBack) reportRollbackFailure('run validation', error)
      if (options.mode === 'observe') {
        observedBefore = rolledBack ? before : snapshotState()
      }
      throw error
    }
    if (options.mode === 'observe') observedBefore = after
    const requested = meta && 'scope' in meta ? (meta.scope ?? null) : (options.scopeOf?.(before, after) ?? null)
    recordOps(ops, requested, meta.key, meta.meta, meta.coalesce)
    return result
  }

  const set = (path: HistoryPath, value: unknown, meta: HistoryMutationMeta<Scope> = {}): void => {
    assertSafePath(path)
    const beforeValue = readPathValue(path)
    const root = validationRoot()
    let hadKey: boolean | undefined
    if (root !== undefined) {
      const parent = getPath(root, path.slice(0, -1)) as Record<string | number, unknown>
      if (parent !== null && typeof parent === 'object') {
        hadKey = Object.prototype.hasOwnProperty.call(parent, path[path.length - 1] as string | number)
      }
      validateOpAgainst(root, {
        kind: 'set',
        path,
        before: beforeValue,
        after: value,
        ...(hadKey === false ? { hadKey: false } : {}),
      })
    }
    const afterValue = cloneValue(value)
    if (hadKey !== false && equalValue(beforeValue, afterValue)) return
    const ops: HistoryOp[] = [
      {
        kind: 'set',
        path: [...path],
        before: cloneValue(beforeValue),
        after: afterValue,
        ...(hadKey === false ? { hadKey: false } : {}),
      },
    ]
    const requested =
      meta && 'scope' in meta
        ? (meta.scope ?? null)
        : path.length === 1 && typeof path[0] === 'string'
          ? (path[0] as Scope)
          : null
    runMutation(() => writePatch({ kind: 'ops', ops, direction: 'forward' }))
    recordOps(ops, requested, meta.key, meta.meta, meta.coalesce)
  }

  const apply = (ops: readonly HistoryOp[], meta: HistoryMutationMeta<Scope> = {}): void => {
    if (ops.length === 0) return
    for (const op of ops) {
      if (op.kind === 'set' && op.hadKey !== undefined && op.hadKey !== false) {
        throw new Error('useHistory: hadKey may only be false (absent key)')
      }
      assertSafePath(op.path, op.kind !== 'delete')
      if ((op.kind === 'insert' || op.kind === 'remove') && !Array.isArray(op.values)) {
        throw new Error('useHistory: insert/remove ops need a values array')
      }
    }
    const prepared = ops.map(cloneOp)
    const root = validationRoot()
    if (root !== undefined) {
      // Validate the whole batch against a simulated clone first, so a bad
      // op throws before anything is written or recorded.
      const simulation = cloneValue(root)
      for (const op of prepared) {
        if (op.kind === 'set' && op.hadKey === undefined && op.path.length > 0) {
          const parent = getPath(simulation, op.path.slice(0, -1)) as Record<string | number, unknown>
          if (
            parent !== null &&
            typeof parent === 'object' &&
            !Object.prototype.hasOwnProperty.call(parent, op.path[op.path.length - 1] as string | number)
          ) {
            op.hadKey = false
          }
        }
        validateOpAgainst(simulation, op)
        applyHistoryOp(simulation, op, 'forward')
      }
    }
    const requested =
      meta && 'scope' in meta
        ? (meta.scope ?? null)
        : prepared.every(op => typeof op.path[0] === 'string' && op.path[0] === prepared[0]?.path[0])
          ? (prepared[0]?.path[0] as Scope)
          : null
    runMutation(() => writePatch({ kind: 'ops', ops: prepared, direction: 'forward' }))
    recordOps(prepared, requested, meta.key, meta.meta, meta.coalesce)
  }

  const makeControls = (scope: Scope | undefined): HistoryControls => {
    const currentStack = (): Stack | undefined => (scope ? scoped.get(scope) : page)
    return {
      get canUndo() {
        revision.value
        return Boolean(currentStack()?.undo.length)
      },
      get canRedo() {
        revision.value
        return Boolean(currentStack()?.redo.length)
      },
      get canReset() {
        revision.value
        return canResetInternal(scope)
      },
      undo: () => step('undo', scope),
      redo: () => step('redo', scope),
      reset: () => reset(scope),
    }
  }

  const history: HistoryController<Scope> = {
    get page(): HistoryControls {
      if (!pageControls) pageControls = makeControls(undefined)
      return pageControls
    },
    scope(scope: Scope): HistoryControls {
      let controls = controlsCache.get(scope)
      if (controls) {
        controlsCache.delete(scope)
        controlsCache.set(scope, controls)
      }
      if (!controls) {
        controls = makeControls(scope)
        controlsCache.set(scope, controls)
        // Bound the cache so dynamically generated scope names cannot leak;
        // identity is stable for the 256 most recent scopes.
        while (controlsCache.size > 256) {
          const oldest = controlsCache.keys().next().value as Scope
          if (oldest === scope) break
          controlsCache.delete(oldest)
        }
      }
      return controls
    },
    isDirty(scope?: Scope): boolean {
      revision.value
      return isDirtyInternal(scope)
    },
    run,
    set,
    apply,
    clearScoped(): void {
      const last = page.undo[page.undo.length - 1]
      if (last) last.sealed = true // don't coalesce into an event whose scope stack was cleared
      lastRecordedAt = Number.NEGATIVE_INFINITY
      clearAllScoped()
      bump()
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      for (const teardown of teardowns) teardown()
    },
  }

  let disposed = false

  const teardowns: Array<() => void> = []
  if (options.mode === 'observe') {
    $effect(() => {
      if (disposed) return
      const current = snapshotState()
      if (applying) return
      const before = observedBefore
      const ops: HistoryOp[] = []
      diffOps(before, current, [], ops)
      if (ops.length === 0) {
        observedBefore = current
        return
      }
      try {
        validateRootOps(before, ops)
      } catch (error) {
        const rolledBack = rollbackTo(before)
        if (!rolledBack) reportRollbackFailure('observe', error)
        observedBefore = rolledBack ? before : snapshotState()
        throw error
      }
      observedBefore = current
      const requested = options.scopeOf?.(before, current) ?? null
      recordOps(ops, requested)
    })
  }

  const stopHotkeys = registerHistoryHotkeys(options.hotkeys, history)
  if (stopHotkeys) teardowns.push(stopHotkeys)
  if (teardowns.length > 0) {
    onDestroy(() => history.dispose())
  }

  return history
}
