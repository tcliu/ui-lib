import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyHistoryOps,
  cloneValue,
  DEFAULT_HOTKEYS,
  diffOps,
  equalValue,
  getPath,
  hotkeyBindings,
  hotkeyRegistries,
  IS_MAC_PLATFORM,
  isTextEditingTarget,
  matchesHotkey,
  registerHistoryHotkeys,
  resolveHotkeys,
  validateOpAgainst,
  type HistoryChange,
  type HistoryController,
  type HistoryOp,
  type HistoryOptions,
  type HistoryHotkey,
} from './history'
import { useHistory } from './use-history.svelte'

interface Draft {
  label: { value: string; on: boolean }
  other: number
}

function manualHistory<State>(options: HistoryOptions<State, string>) {
  return useHistory<State, string>({ mode: 'manual', hotkeys: false, ...options })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('cloneValue', () => {
  it('deep clones objects, arrays, dates, regexps, sets, maps, and cycles', () => {
    const original = {
      nested: { value: 1 },
      list: [{ id: 'a' }],
      set: new Set(['x']),
      map: new Map([['k', { n: 1 }]]),
      date: new Date(1000),
      regex: /a+/gi,
      typed: new Uint8Array([1, 2]),
    }
    const clone = cloneValue(original)
    clone.nested.value = 2
    clone.list[0]!.id = 'b'
    clone.set.add('y')
    clone.map.get('k')!.n = 2
    clone.date.setTime(2000)
    clone.regex.lastIndex = 3
    clone.typed[0] = 9
    expect(original.nested.value).toBe(1)
    expect(original.list[0]!.id).toBe('a')
    expect([...original.set]).toEqual(['x'])
    expect(original.map.get('k')!.n).toBe(1)
    expect(original.date.getTime()).toBe(1000)
    expect(original.regex.lastIndex).toBe(0)
    expect(original.typed[0]).toBe(1)

    const cyclic: { self?: unknown } = {}
    cyclic.self = cyclic
    const cyclicClone = cloneValue(cyclic)
    expect(cyclicClone).not.toBe(cyclic)
    expect(cyclicClone.self).toBe(cyclicClone)
  })
})

describe('equalValue', () => {
  it('compares structurally across collections, types, and cycles', () => {
    expect(equalValue({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
    expect(equalValue(new Set(['a', 'b']), new Set(['b', 'a']))).toBe(true)
    expect(equalValue(new Set(['a', 'b']), new Set(['a']))).toBe(false)
    expect(
      equalValue(
        new Map([
          ['a', 1],
          ['b', 2],
        ]),
        new Map([
          ['b', 2],
          ['a', 1],
        ]),
      ),
    ).toBe(true)
    expect(equalValue(new Map([['a', 1]]), new Map([['a', 2]]))).toBe(false)
    expect(equalValue(new Date(1), new Date(2))).toBe(false)
    expect(equalValue(-0, 0)).toBe(false)
    expect(equalValue(Number.NaN, Number.NaN)).toBe(true)
    expect(equalValue(new Uint8Array([1]), new Uint16Array([1]))).toBe(false)
    const a: { self?: unknown; v: number } = { v: 1 }
    a.self = a
    const b: { self?: unknown; v: number } = { v: 1 }
    b.self = b
    expect(equalValue(a, b)).toBe(true)
    expect(equalValue(a, { ...b, v: 2 })).toBe(false)
  })
})

describe('diffOps / applyHistoryOps', () => {
  it('records leaf sets, deletes, array inserts/removes, and restores both directions', () => {
    const before = { a: 1, gone: 'x', rows: ['a', 'b'], nested: { value: 1 } }
    const after = { a: 2, added: true, rows: ['a', 'c', 'd'], nested: { value: 1 } }
    const ops: HistoryOp[] = []
    diffOps(before, after, [], ops)
    expect(ops.some(op => op.kind === 'delete' && op.path.join('.') === 'gone')).toBe(true)
    expect(ops.some(op => op.kind === 'set' && op.path.join('.') === 'added' && op.hadKey === false)).toBe(true)
    expect(ops.some(op => op.kind === 'insert' && op.path.join('.') === 'rows')).toBe(true)
    expect(ops.some(op => op.kind === 'remove' && op.path.join('.') === 'rows')).toBe(true)

    const state = cloneValue(before)
    applyHistoryOps(state, ops, 'forward')
    expect(state).toEqual(after)
    applyHistoryOps(state, ops, 'inverse')
    expect(state).toEqual(before)
  })

  it('handles nested array edits and root replacement', () => {
    const before = { pg: { rows: [{ id: 1 }, { id: 2 }] }, hidden: new Set<string>() }
    const after = { pg: { rows: [{ id: 1 }, { id: 3 }, { id: 2 }] }, hidden: new Set<string>(['x']) }
    const ops: HistoryOp[] = []
    diffOps(before, after, [], ops)
    const state = cloneValue(before)
    applyHistoryOps(state, ops, 'forward')
    expect(state).toEqual(after)
    applyHistoryOps(state, ops, 'inverse')
    expect(state).toEqual(before)

    const rootOps: HistoryOp[] = []
    diffOps({ a: 1 }, { a: 2, b: 3 }, [], rootOps)
    const root: { a: number; b?: number } = { a: 1 }
    applyHistoryOps(root, rootOps, 'forward')
    expect(root).toEqual({ a: 2, b: 3 })
    applyHistoryOps(root, rootOps, 'inverse')
    expect(root).toEqual({ a: 1 })
  })

  it('validates before-values and absent-key deletes against state', () => {
    const state = { a: 1, rows: ['a', 'b'] }
    expect(() => validateOpAgainst(state, { kind: 'delete', path: ['missing'], before: 1 })).toThrow(
      /cannot delete absent/,
    )
    expect(() => validateOpAgainst(state, { kind: 'set', path: ['a'], before: 9, after: 2 })).toThrow(
      /before-value does not match/,
    )
    expect(() => validateOpAgainst(state, { kind: 'remove', path: ['rows'], index: 0, values: ['wrong'] })).toThrow(
      /remove values do not match/,
    )
  })

  it('reports rollback failures without masking the primary op error', () => {
    let stored = 1
    let writes = 0
    const target: { a?: number } = {}
    Object.defineProperty(target, 'a', {
      enumerable: true,
      configurable: true,
      get: () => stored,
      set: (value: number) => {
        writes += 1
        if (writes > 1) throw new Error('rollback setter failed')
        stored = value
      },
    })
    const ops: HistoryOp[] = [
      { kind: 'set', path: ['a'], before: 1, after: 2 },
      { kind: 'set', path: [], before: target, after: 42 },
    ]
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      let caught: unknown
      try {
        applyHistoryOps(target, ops, 'forward')
      } catch (error) {
        caught = error
      }
      expect((caught as Error).message).toMatch(/root replacement needs object state and value/)
      expect(consoleError).toHaveBeenCalledWith('useHistory: rollback failed after a history op threw', {
        error: caught,
        rollbackErrors: [expect.objectContaining({ message: 'rollback setter failed' })],
      })
    } finally {
      consoleError.mockRestore()
    }
  })
})

describe('useHistory', () => {
  it('records manual edits, walks undo/redo, clears redo on a new edit, and bounds history', () => {
    vi.useFakeTimers()
    vi.setSystemTime(100)
    const state: Draft = { label: { value: 'a', on: true }, other: 0 }
    const history = manualHistory({
      state,
      initial: cloneValue(state),
      limit: 3,
    })
    expect(history.page.canUndo).toBe(false)

    history.set(['label', 'value'], 'b')
    expect(history.page.canUndo).toBe(true)
    expect(state.label.value).toBe('b')
    vi.setSystemTime(2000)
    history.set(['other'], 1)
    expect(history.page.canUndo).toBe(true)
    expect(history.page.canRedo).toBe(false)

    history.page.undo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 0 })
    expect(history.page.canRedo).toBe(true)
    history.page.redo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 1 })

    history.page.undo()
    history.set(['other'], 2)
    expect(history.page.canRedo).toBe(false)
    history.page.undo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 0 })
    history.page.undo()
    expect(state).toEqual({ label: { value: 'a', on: true }, other: 0 })
    expect(history.page.canUndo).toBe(false)

    for (let value = 1; value <= 4; value += 1) {
      vi.setSystemTime(2000 + value * 1000)
      history.set(['other'], value)
    }
    expect(state.other).toBe(4)
    history.page.undo()
    expect(state.other).toBe(3)
    history.page.undo()
    expect(state.other).toBe(2)
    history.page.undo()
    expect(state.other).toBe(1)
    expect(history.page.canUndo).toBe(false)
  })

  it('coalesces same-scope edits inside the window and respects the window boundary', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const state: Draft = { label: { value: '', on: true }, other: 0 }
    const history = manualHistory({
      state,
      initial: cloneValue(state),
      coalesceMs: 300,
    })
    history.set(['label', 'value'], 'a', { scope: 'label', key: 'label' })
    expect(history.page.canUndo).toBe(true)
    vi.setSystemTime(1200)
    history.set(['label', 'value'], 'ab', { scope: 'label', key: 'label' })
    history.set(['label', 'value'], 'abc', { scope: 'label', key: 'label' })
    vi.setSystemTime(5000)
    history.set(['other'], 1, { scope: 'other', key: 'other' })
    history.page.undo()
    expect(state.other).toBe(0)
    history.page.undo()
    expect(state.label.value).toBe('')
    expect(history.page.canUndo).toBe(false)

    history.page.redo()
    history.page.redo()
    expect(state.label.value).toBe('abc')
    expect(state.other).toBe(1)

    vi.setSystemTime(5100)
    history.set(['other'], 2, { scope: 'other', key: 'other' })
    history.page.undo()
    expect(state.other).toBe(1)
    expect(state.label.value).toBe('abc')
    expect(history.page.canUndo).toBe(true)
  })

  it('drops a coalesced edit that returns to its starting value', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const state = { value: 'a' }
    const history = manualHistory({ state, initial: { value: 'a' } })
    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    history.set(['value'], 'a', { scope: 'value', key: 'value' })
    expect(history.page.canUndo).toBe(false)
    expect(history.isDirty('value')).toBe(false)
  })

  it('coalesces set, delete, and set on the same path in execution order', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const state = { value: 'a' }
    const history = manualHistory({ state, initial: { value: 'a' } })
    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    history.apply([{ kind: 'delete', path: ['value'], before: 'b' }], { scope: 'value', key: 'value' })
    history.set(['value'], 'c', { scope: 'value', key: 'value' })
    expect(state).toEqual({ value: 'c' })
    expect(history.page.canUndo).toBe(true)
    history.page.undo()
    expect(state).toEqual({ value: 'a' })
    expect(history.page.canRedo).toBe(true)
    history.page.redo()
    expect(state).toEqual({ value: 'c' })
  })

  it('drops a coalesced delete followed by re-adding the same value', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const state = { value: 'a' }
    const history = manualHistory({ state, initial: { value: 'a' } })
    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    history.apply([{ kind: 'delete', path: ['value'], before: 'b' }], { scope: 'value', key: 'value' })
    history.set(['value'], 'a', { scope: 'value', key: 'value' })
    expect(state).toEqual({ value: 'a' })
    expect(history.page.canUndo).toBe(false)
    expect(history.isDirty('value')).toBe(false)
  })

  it('honors forced meta.coalesce and retains effective metadata', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const state = { value: 'a' }
    const changes: HistoryChange<string>[] = []
    const history = manualHistory({
      state,
      initial: { value: 'a' },
      coalesceMs: 100,
      onChange: change => changes.push(change),
    })
    history.set(['value'], 'b', { scope: 'value', key: 'value', meta: { tag: 'first' } })
    vi.setSystemTime(5000)
    history.set(['value'], 'c', { scope: 'value', key: 'value', coalesce: true })
    expect(changes.map(change => ({ coalesced: change.coalesced, meta: change.meta }))).toEqual([
      { coalesced: false, meta: { tag: 'first' } },
      { coalesced: true, meta: { tag: 'first' } },
    ])
    history.set(['value'], 'd', {
      scope: 'value',
      key: 'value',
      coalesce: true,
      meta: { tag: 'second' },
    })
    expect(changes.at(-1)).toMatchObject({ coalesced: true, meta: { tag: 'second' } })
    history.page.undo()
    expect(state.value).toBe('a')
    expect(changes.at(-1)).toMatchObject({ kind: 'undo', meta: { tag: 'second' } })
  })

  it('tracks and resets absent scoped keys with presence-aware ops', () => {
    const absentState: { value?: string } = {}
    const absentHistory = manualHistory({ state: absentState, initial: {} })
    expect(absentHistory.isDirty('value')).toBe(false)
    absentHistory.set(['value'], undefined, { scope: 'value', key: 'value' })
    expect(Object.prototype.hasOwnProperty.call(absentState, 'value')).toBe(true)
    expect(absentHistory.isDirty('value')).toBe(true)
    const absentScope = absentHistory.scope('value')
    expect(absentScope.canReset).toBe(true)
    absentScope.reset()
    expect(Object.prototype.hasOwnProperty.call(absentState, 'value')).toBe(false)
    expect(absentHistory.isDirty('value')).toBe(false)
    absentScope.undo()
    expect(Object.prototype.hasOwnProperty.call(absentState, 'value')).toBe(true)
    expect(absentHistory.isDirty('value')).toBe(true)

    const presentState: { value?: string } = { value: undefined }
    const presentHistory = manualHistory({ state: presentState, initial: { value: undefined } })
    expect(presentHistory.isDirty('value')).toBe(false)
    presentHistory.apply([{ kind: 'delete', path: ['value'], before: undefined }], {
      scope: 'value',
      key: 'value',
    })
    expect(Object.prototype.hasOwnProperty.call(presentState, 'value')).toBe(false)
    expect(presentHistory.isDirty('value')).toBe(true)
    presentHistory.scope('value').reset()
    expect(Object.prototype.hasOwnProperty.call(presentState, 'value')).toBe(true)
    expect(presentHistory.isDirty('value')).toBe(false)
  })

  it('rejects invalid apply batches without writing or recording history', () => {
    const state = { a: 1, rows: ['x'] }
    const history = manualHistory({ state, initial: cloneValue(state) })
    const attempts: Array<HistoryOp[]> = [
      [{ kind: 'set', path: ['a'], before: 9, after: 2 }],
      [{ kind: 'set', path: ['a'], before: 1, after: 2, hadKey: true } as unknown as HistoryOp],
      [{ kind: 'set', path: ['__proto__'], before: undefined, after: {} }],
      [{ kind: 'insert', path: ['rows'], index: 0, values: 'x' } as unknown as HistoryOp],
      [{ kind: 'delete', path: ['missing'], before: 1 }],
      [
        { kind: 'set', path: ['a'], before: 1, after: 2 },
        { kind: 'set', path: ['a'], before: 1, after: 3 },
      ],
    ]
    expect(() => history.apply([])).not.toThrow()
    for (const ops of attempts) expect(() => history.apply(ops)).toThrow()
    expect(state).toEqual({ a: 1, rows: ['x'] })
    expect(history.page.canUndo).toBe(false)
  })

  it('rolls back mutating throw paths and rethrows the original error', () => {
    const state = { value: 'a', other: 0 }
    const boom = new Error('run boom')
    const resetBoom = new Error('reset boom')
    const history = manualHistory({
      state,
      initial: cloneValue(state),
      reset: scope => {
        state.value = 'temp'
        state.other = 5
        throw scope === 'value' ? resetBoom : boom
      },
    })
    let caught: unknown
    try {
      history.run(() => {
        state.value = 'b'
        state.other = 2
        throw boom
      })
    } catch (error) {
      caught = error
    }
    expect(caught).toBe(boom)
    expect(state).toEqual({ value: 'a', other: 0 })
    expect(history.page.canUndo).toBe(false)

    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    caught = undefined
    try {
      history.scope('value').reset()
    } catch (error) {
      caught = error
    }
    expect(caught).toBe(resetBoom)
    expect(state).toEqual({ value: 'b', other: 0 })

    caught = undefined
    try {
      history.page.reset()
    } catch (error) {
      caught = error
    }
    expect(caught).toBe(boom)
    expect(state).toEqual({ value: 'b', other: 0 })
  })

  it('rejects scoped reset side effects after rolling back', () => {
    const state = { value: 'a', other: 0 }
    const history = manualHistory({
      state,
      initial: cloneValue(state),
      reset: () => {
        state.value = 'reset'
        state.other = 9
      },
    })
    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    expect(() => history.scope('value').reset()).toThrow(/changed state outside its scope/)
    expect(state).toEqual({ value: 'b', other: 0 })
  })

  it('reports failed rollbacks while preserving the primary error', () => {
    const state = { value: 'a' }
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const history = manualHistory({
        state,
        initial: cloneValue(state),
        write: patch => {
          if (patch.direction === 'inverse') throw new Error('rollback write failed')
          applyHistoryOps(state, patch.ops, patch.direction)
        },
      })
      const boom = new Error('primary boom')
      let caught: unknown
      try {
        history.run(() => {
          state.value = 'b'
          throw boom
        })
      } catch (error) {
        caught = error
      }
      expect(caught).toBe(boom)
      expect(state.value).toBe('b')
      expect(consoleError).toHaveBeenCalledWith('useHistory: rollback write failed', {
        rollbackError: expect.objectContaining({ message: 'rollback write failed' }),
      })
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('failed to restore state after run threw'),
        { error: boom },
      )
    } finally {
      consoleError.mockRestore()
    }
  })

  it('keeps independent per-scope undo/redo stacks and records resets as undoable steps', () => {
    vi.useFakeTimers()
    vi.setSystemTime(100)
    const state: Draft = { label: { value: 'a', on: true }, other: 0 }
    const history = manualHistory({ state, initial: cloneValue(state) })

    const label = history.scope('label')
    const other = history.scope('other')
    expect(label.canUndo).toBe(false)
    expect(label.canReset).toBe(false)

    history.set(['label', 'value'], 'b', { scope: 'label', key: 'label' })
    vi.setSystemTime(1000)
    history.set(['other'], 1, { scope: 'other', key: 'other' })
    expect(label.canUndo).toBe(true)
    expect(other.canUndo).toBe(true)
    expect(label.canReset).toBe(true)
    expect(history.isDirty('label')).toBe(true)

    label.undo()
    expect(state).toEqual({ label: { value: 'a', on: true }, other: 1 })
    expect(label.canUndo).toBe(false)
    expect(label.canRedo).toBe(true)
    expect(other.canUndo).toBe(true)
    expect(history.page.canUndo).toBe(true)

    label.redo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 1 })

    label.reset()
    expect(state).toEqual({ label: { value: 'a', on: true }, other: 1 })
    expect(label.canReset).toBe(false)
    expect(label.canUndo).toBe(true)
    expect(label.canRedo).toBe(false)
    label.undo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 1 })
    expect(label.canReset).toBe(true)
    expect(history.page.canUndo).toBe(true)
  })

  it('keeps structural array ops page-only while whole-value sets stay scoped', () => {
    const state = { tags: ['a'], other: 0 }
    const history = manualHistory({ state, initial: cloneValue(state) })
    history.set(['tags'], ['a', 'b'], { scope: 'tags', key: 'tags' })
    expect(history.scope('tags').canUndo).toBe(true)
    history.page.undo()
    expect(state.tags).toEqual(['a'])

    history.run(() => state.tags.push('b'), { scope: 'tags' })
    expect(history.scope('tags').canUndo).toBe(false)
    expect(history.page.canUndo).toBe(true)
    expect(history.page.undo()).toEqual(undefined)
    expect(state.tags).toEqual(['a'])
  })

  it('resets the whole page as one sealed step and clears per-prop stacks', () => {
    const state: Draft = { label: { value: 'a', on: true }, other: 0 }
    const history = manualHistory({ state, initial: cloneValue(state) })
    const label = history.scope('label')
    history.set(['label', 'value'], 'b', { scope: 'label', key: 'label' })
    history.set(['other'], 5, { scope: 'other', key: 'other' })
    expect(history.isDirty()).toBe(true)

    expect(history.page.canReset).toBe(true)
    history.page.reset()
    expect(state).toEqual({ label: { value: 'a', on: true }, other: 0 })
    expect(history.isDirty()).toBe(false)
    expect(history.page.canReset).toBe(false)
    expect(label.canUndo).toBe(false)
    expect(history.page.canUndo).toBe(true)

    // A no-op reset records nothing.
    history.page.reset()
    expect(history.page.canUndo).toBe(true)

    history.page.undo()
    expect(state).toEqual({ label: { value: 'b', on: true }, other: 5 })
  })

  it('returns cloned ops through onChange and keeps stored history independent', () => {
    const state: Draft = { label: { value: 'a', on: true }, other: 0 }
    const changes: unknown[] = []
    const history = manualHistory({
      state,
      initial: cloneValue(state),
      onChange: change => {
        changes.push(change)
        // Mutating the delivered payload must not corrupt stored history.
        for (const op of change.ops) if (op.kind === 'set') (op as { after: unknown }).after = 'mutated'
      },
    })
    history.set(['label', 'value'], 'b')
    history.page.undo()
    expect(changes.length).toBe(2)
    expect(state.label.value).toBe('a')
    history.page.redo()
    expect(state.label.value).toBe('b')
  })

  it('exposes default write behavior on a mutable state root', () => {
    vi.useFakeTimers()
    vi.setSystemTime(100)
    const state = { value: 'a' }
    const history = manualHistory({ state, initial: { value: 'a' } })
    history.set(['value'], 'b', { scope: 'value', key: 'value' })
    history.page.undo()
    expect(getPath(state, ['value'])).toBe('a')
    history.page.redo()
    expect(getPath(state, ['value'])).toBe('b')
  })
})

describe('hotkeys', () => {
  it('resolves bindings and matches modifiers', () => {
    expect(hotkeyBindings(false, DEFAULT_HOTKEYS.undo)).toEqual([])
    expect(hotkeyBindings(undefined, DEFAULT_HOTKEYS.undo)).toEqual(DEFAULT_HOTKEYS.undo)
    const single: HistoryHotkey = { key: 'k' }
    expect(hotkeyBindings(single, DEFAULT_HOTKEYS.undo)).toEqual([single])
    const list: HistoryHotkey[] = [single, { key: 'j' }]
    expect(hotkeyBindings(list, DEFAULT_HOTKEYS.undo)).toEqual(list)

    expect(resolveHotkeys(false)).toBeNull()
    const defaults = resolveHotkeys(true)
    expect(defaults?.undo).toEqual(DEFAULT_HOTKEYS.undo)
    expect(defaults?.redo).toEqual(DEFAULT_HOTKEYS.redo)
    expect(defaults?.allowInInputs).toBe(false)
    expect(defaults?.target).toBe(window)

    const target = document.createElement('div')
    const shouldIgnore = () => true
    const custom = resolveHotkeys({ target, undo: false, redo: { key: 'r' }, allowInInputs: true, shouldIgnore })
    expect(custom).toMatchObject({
      undo: [],
      redo: [{ key: 'r' }],
      allowInInputs: true,
      target,
    })
    expect(custom?.shouldIgnore).toBe(shouldIgnore)

    expect(matchesHotkey(new KeyboardEvent('keydown', { key: 'Z' }), { key: 'z' })).toBe(true)
    expect(matchesHotkey(new KeyboardEvent('keydown', { key: 'z' }), { key: 'z', shift: true })).toBe(false)
    expect(
      matchesHotkey(
        new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true }),
        { key: 'Z', ctrl: true, shift: true },
      ),
    ).toBe(true)
    const mod = new KeyboardEvent('keydown', { key: 'z', ctrlKey: !IS_MAC_PLATFORM, metaKey: IS_MAC_PLATFORM })
    expect(matchesHotkey(mod, { key: 'z', mod: true })).toBe(true)
    expect(matchesHotkey(new KeyboardEvent('keydown', { key: 'z' }), { key: 'z', mod: true })).toBe(false)
    expect(
      matchesHotkey(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }), { key: 'y', ctrl: true, meta: false }),
    ).toBe(true)
  })

  it('classifies text-editing targets', () => {
    const text = document.createElement('input')
    text.type = 'text'
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    const textarea = document.createElement('textarea')
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const nested = document.createElement('span')
    editable.appendChild(nested)
    const escapeCapture = document.createElement('div')
    escapeCapture.setAttribute('data-escape-capture', '')
    const button = document.createElement('button')

    expect(isTextEditingTarget(text)).toBe(true)
    expect(isTextEditingTarget(checkbox)).toBe(false)
    expect(isTextEditingTarget(textarea)).toBe(true)
    expect(isTextEditingTarget(editable)).toBe(true)
    expect(isTextEditingTarget(nested)).toBe(true)
    expect(isTextEditingTarget(escapeCapture)).toBe(true)
    expect(isTextEditingTarget(button)).toBe(false)
    expect(isTextEditingTarget(null)).toBe(false)
  })

  it('registers shared targets in stack order and disposes cleanly', () => {
    const target = document.createElement('div')
    document.body.appendChild(target)
    const firstState = { value: 'a' }
    const secondState = { value: 'a' }
    const first = manualHistory({ state: firstState, initial: { value: 'a' } })
    const second = manualHistory({ state: secondState, initial: { value: 'a' } })
    first.set(['value'], 'b')
    second.set(['value'], 'b')
    const options = { target, undo: { key: 'u', ctrl: true }, redo: { key: 'r', ctrl: true } }
    const stopFirst = registerHistoryHotkeys(options, first)
    const stopSecond = registerHistoryHotkeys(options, second)
    const press = (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        ...init,
      })
      target.dispatchEvent(event)
      return event
    }
    try {
      const undoEvent = press('u')
      expect(undoEvent.defaultPrevented).toBe(true)
      expect(secondState.value).toBe('a')
      expect(firstState.value).toBe('b')
      expect(hotkeyRegistries.get(target)?.handlers).toHaveLength(2)

      stopSecond?.()
      expect(hotkeyRegistries.get(target)?.handlers).toHaveLength(1)
      const nextUndo = press('u')
      expect(nextUndo.defaultPrevented).toBe(true)
      expect(firstState.value).toBe('a')
      const redoEvent = press('r')
      expect(redoEvent.defaultPrevented).toBe(true)
      expect(firstState.value).toBe('b')

      stopFirst?.()
      expect(hotkeyRegistries.has(target)).toBe(false)
      press('u')
      expect(firstState.value).toBe('b')
    } finally {
      stopSecond?.()
      stopFirst?.()
      target.remove()
    }
  })

  it('declines text-editing targets and supports allowInInputs and shouldIgnore', () => {
    const target = document.createElement('div')
    const input = document.createElement('input')
    input.type = 'text'
    target.appendChild(input)
    document.body.appendChild(target)
    const state = { value: 'a' }
    const history = manualHistory({ state, initial: { value: 'a' } })
    history.set(['value'], 'b')
    const pressOnInput = () => {
      const event = new KeyboardEvent('keydown', {
        key: 'u',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      })
      input.dispatchEvent(event)
      return event
    }
    let stop = registerHistoryHotkeys({ target, undo: { key: 'u', ctrl: true } }, history)
    try {
      expect(pressOnInput().defaultPrevented).toBe(false)
      expect(state.value).toBe('b')
      stop?.()
      stop = registerHistoryHotkeys({ target, undo: { key: 'u', ctrl: true }, allowInInputs: true }, history)
      expect(pressOnInput().defaultPrevented).toBe(true)
      expect(state.value).toBe('a')
      stop?.()
      stop = registerHistoryHotkeys({ target, undo: { key: 'u', ctrl: true }, shouldIgnore: () => true }, history)
      history.set(['value'], 'c')
      const ignored = pressOnInput()
      expect(ignored.defaultPrevented).toBe(false)
      expect(state.value).toBe('c')
    } finally {
      stop?.()
      target.remove()
    }
  })

  it('returns no teardown when hotkeys are disabled', () => {
    const history = {
      page: { canUndo: false, canRedo: false, canReset: false, undo: () => {}, redo: () => {}, reset: () => {} },
    } as unknown as HistoryController<string>
    expect(registerHistoryHotkeys(false, history)).toBeUndefined()
  })
})
