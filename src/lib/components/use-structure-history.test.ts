import { describe, expect, it } from 'vitest'
import { readAtPath, renameKeyAtPath, setAtPath } from './structure-value'
import {
  changedNodePaths,
  createStructureHistory,
  structuralNodePaths,
  structureChanged,
} from './use-structure-history.svelte'

function setup(initial: Record<string, unknown>) {
  let root: unknown = initial
  const writes: Array<{ path: string[]; value: unknown }> = []
  const history = createStructureHistory({
    getValue: () => root,
    onChange: (path, value) => {
      writes.push({ path, value })
      root = setAtPath(root, path, value)
    },
  })
  const apply = (path: string[], value: unknown) => {
    root = setAtPath(root, path, value)
    history.sync(root)
  }
  return { history, writes, apply, root: () => root }
}

describe('readAtPath', () => {
  it('reads own keys with array bounds and canonical index semantics', () => {
    const sparse: unknown[] = []
    sparse[1] = 'present'
    const opaque = Object.create({ inherited: 1 }) as Record<string, unknown>
    expect(readAtPath({ name: 'Ada', list: [10, 20], missing: undefined }, ['name'])).toEqual({
      found: true,
      value: 'Ada',
    })
    expect(readAtPath({ list: [10, 20] }, ['list', '1'])).toEqual({ found: true, value: 20 })
    expect(readAtPath({}, ['toString'])).toEqual({ found: false, value: undefined })
    expect(readAtPath({ opaque }, ['opaque', 'inherited'])).toEqual({ found: false, value: undefined })
    expect(readAtPath({ missing: undefined }, ['missing'])).toEqual({ found: true, value: undefined })
    expect(readAtPath({ list: [10, 20] }, ['list', '2'])).toEqual({ found: false, value: undefined })
    expect(readAtPath({ list: [10, 20] }, ['list', '01'])).toEqual({ found: false, value: undefined })
    expect(readAtPath({ list: [10, 20] }, ['list', '-1'])).toEqual({ found: false, value: undefined })
    expect(readAtPath(sparse, ['0'])).toEqual({ found: false, value: undefined })
    expect(readAtPath(sparse, ['1'])).toEqual({ found: true, value: 'present' })
    expect(readAtPath({ name: 'Ada' }, ['name', 'first'])).toEqual({ found: false, value: undefined })
    const root = { name: 'Ada' }
    expect(readAtPath(root, [])).toEqual({ found: true, value: root })
  })
})

describe('changedNodePaths', () => {
  it('lists existing descendants whose values changed', () => {
    expect(
      changedNodePaths(
        { city: 'London', postcode: 'E1', nested: { a: 1, b: 2 } },
        { city: 'Paris', postcode: 'E1', nested: { a: 1, b: 3 } },
        ['address'],
      ),
    ).toEqual([
      ['address', 'city'],
      ['address', 'nested'],
      ['address', 'nested', 'b'],
    ])
  })

  it('skips added, removed, and unchanged descendants', () => {
    expect(
      changedNodePaths(
        { kept: 1, removed: 2, nested: { changed: 'a', same: true } },
        { kept: 1, added: 3, nested: { changed: 'b', same: true } },
        [],
      ),
    ).toEqual([['nested'], ['nested', 'changed']])
  })

  it('reports structurally changed descendants without descending into them', () => {
    const before = { nested: { a: 1 }, list: [1], stable: { x: 1 } }
    const after = { nested: { a: 1, b: 2 }, list: [1, 2], stable: { x: 1 } }
    expect(changedNodePaths(before, after, ['root'])).toEqual([
      ['root', 'nested'],
      ['root', 'list'],
    ])
    expect(structuralNodePaths(before, after, ['root'])).toEqual([
      ['root', 'nested'],
      ['root', 'list'],
    ])
  })

  it('detects object key-set and array-length structure changes', () => {
    expect(structureChanged({ a: 1 }, { a: 1, b: 2 })).toBe(true)
    expect(structureChanged({ a: 1, b: 2 }, { a: 1 })).toBe(true)
    expect(structureChanged([1], [1, 2])).toBe(true)
    expect(structureChanged({ a: 1 }, { a: 2 })).toBe(false)
    expect(structureChanged([1, 2], [1, 2])).toBe(false)
    expect(structureChanged([1, 2], [2, 1])).toBe(false)
  })
})

describe('createStructureHistory', () => {
  it('records a node transition and restores it through onChange on undo/redo', () => {
    const { history, writes, apply, root } = setup({ name: 'Ada', nested: { n: 1 } })
    expect(history.canUndo(['name'])).toBe(false)
    expect(history.canRedo(['name'])).toBe(false)

    expect(history.record(['name'], 'Grace')).toBe(true)
    apply(['name'], 'Grace')
    expect(history.canUndo(['name'])).toBe(true)
    expect(history.canUndo(['nested', 'n'])).toBe(false)

    history.undo(['name'])
    expect(writes.at(-1)).toEqual({ path: ['name'], value: 'Ada' })
    expect((root() as { name: string }).name).toBe('Ada')
    expect(history.canUndo(['name'])).toBe(false)
    expect(history.canRedo(['name'])).toBe(true)

    history.redo(['name'])
    expect(writes.at(-1)).toEqual({ path: ['name'], value: 'Grace' })
    expect((root() as { name: string }).name).toBe('Grace')
    expect(history.canRedo(['name'])).toBe(false)
  })

  it('records whole subtree transitions atomically for containers', () => {
    const { history, writes, apply, root } = setup({ nested: { a: 1 }, other: 2 })
    history.record(['nested'], { a: 2, b: 3 })
    apply(['nested'], { a: 2, b: 3 })

    history.undo(['nested'])
    expect(writes.at(-1)).toEqual({ path: ['nested'], value: { a: 1 } })
    expect(root()).toEqual({ nested: { a: 1 }, other: 2 })
  })

  it('ignores an unchanged value and rejects a missing path', () => {
    const { history, apply } = setup({ name: 'Ada' })
    expect(history.record(['name'], 'Ada')).toBe(false)
    expect(history.record(['missing'], 'x')).toBe(false)
    apply(['name'], 'Ada')
    expect(history.canUndo(['name'])).toBe(false)
  })

  it('keeps a container undoable after one of its edited children is undone', () => {
    let root: unknown = { address: { city: 'London', postcode: 'E1' } }
    const history = createStructureHistory({
      getValue: () => root,
      onChange: (path, value) => {
        root = setAtPath(root, path, value)
      },
    })
    const nextAddress = { city: 'Paris', postcode: 'W1' }
    const nextRoot = { address: nextAddress }
    history.record([], nextRoot)
    history.record(['address'], nextAddress)
    history.record(['address', 'city'], 'Paris')
    history.record(['address', 'postcode'], 'W1')
    root = nextRoot
    history.sync(root)

    // Undo one child field; the container still has an intermediate value and
    // remains undoable.
    history.undo(['address', 'city'])
    history.sync(root)
    expect(root).toEqual({ address: { city: 'London', postcode: 'W1' } })
    expect(history.canUndo(['address'])).toBe(true)
    expect(history.canUndo([])).toBe(true)
    expect(history.canUndo(['address', 'postcode'])).toBe(true)
    expect(history.canRedo(['address', 'city'])).toBe(true)

    // Undoing the container restores its full pre-edit snapshot.
    history.undo(['address'])
    history.sync(root)
    expect(root).toEqual({ address: { city: 'London', postcode: 'E1' } })
    expect(history.canRedo(['address'])).toBe(true)
    expect(history.canRedo(['address', 'city'])).toBe(true)
    expect(history.canRedo(['address', 'postcode'])).toBe(true)

    // Redoing the container restores the full edited snapshot and child pointers.
    history.redo(['address'])
    history.sync(root)
    expect(root).toEqual({ address: { city: 'Paris', postcode: 'W1' } })
    expect(history.canUndo(['address', 'city'])).toBe(true)
    expect(history.canUndo(['address', 'postcode'])).toBe(true)
  })

  it('clears descendant histories when a container is reset', () => {
    let root: unknown = { nested: { a: 1, b: 2 }, other: 3 }
    const history = createStructureHistory({
      getValue: () => root,
      onChange: (path, value) => {
        root = setAtPath(root, path, value)
      },
    })
    history.record([], { nested: { a: 10, b: 2 }, other: 3 })
    history.record(['nested'], { a: 10, b: 2 })
    history.record(['nested', 'a'], 10)
    root = { nested: { a: 10, b: 2 }, other: 3 }
    history.sync(root)
    expect(history.canUndo(['nested', 'a'])).toBe(true)
    expect(history.canUndo(['nested'])).toBe(true)

    history.reset(['nested'])
    history.sync(root)
    expect(root).toEqual({ nested: { a: 1, b: 2 }, other: 3 })
    // Reset restores the container baseline as an undoable step and clears
    // its descendants' histories so no child redo can re-enter the subtree.
    expect(history.canUndo(['nested'])).toBe(true)
    expect(history.canRedo(['nested'])).toBe(false)
    expect(history.canReset(['nested'])).toBe(false)
    expect(history.hasHistory(['nested', 'a'])).toBe(false)
    expect(history.canUndo(['nested', 'a'])).toBe(false)
    expect(history.canRedo(['nested', 'a'])).toBe(false)
  })

  it('resets a node to its initial value and records the reset', () => {
    const { history, writes, apply, root } = setup({ name: 'Ada' })
    history.record(['name'], 'Grace')
    apply(['name'], 'Grace')
    expect(history.canReset(['name'])).toBe(true)

    history.reset(['name'])
    expect(writes.at(-1)).toEqual({ path: ['name'], value: 'Ada' })
    expect((root() as { name: string }).name).toBe('Ada')
    expect(history.canReset(['name'])).toBe(false)
    expect(history.canUndo(['name'])).toBe(true)
    history.undo(['name'])
    expect((root() as { name: string }).name).toBe('Grace')
  })

  it('resets a node history when an external change replaces its value', () => {
    const { history, apply } = setup({ name: 'Ada' })
    history.record(['name'], 'Grace')
    apply(['name'], 'Grace')
    history.undo(['name'])
    expect(history.canRedo(['name'])).toBe(true)

    apply(['name'], 'External')
    expect(history.canUndo(['name'])).toBe(false)
    expect(history.canRedo(['name'])).toBe(false)
  })

  it('restores rename-only trees through onRenameKey, including multi-step reset', () => {
    let root: unknown = { nested: { oldKey: 42 } }
    const renames: Array<{ parentPath: string[]; oldKey: string; newKey: string }> = []
    const history = createStructureHistory({
      getValue: () => root,
      onRenameKey: (parentPath, oldKey, newKey) => {
        renames.push({ parentPath, oldKey, newKey })
        root = renameKeyAtPath(root, parentPath, oldKey, newKey)
      },
    })

    const first = renameKeyAtPath(root, ['nested'], 'oldKey', 'newKey')
    history.record([], first)
    history.record(['nested'], { newKey: 42 })
    root = first
    history.sync(root)

    history.undo(['nested'])
    history.sync(root)
    expect(root).toEqual({ nested: { oldKey: 42 } })
    expect(renames.at(-1)).toEqual({ parentPath: ['nested'], oldKey: 'newKey', newKey: 'oldKey' })
    history.redo(['nested'])
    history.sync(root)
    expect(root).toEqual({ nested: { newKey: 42 } })

    const second = renameKeyAtPath(root, [], 'nested', 'renamed')
    history.forgetDescendants([])
    history.record([], second)
    root = second
    history.sync(root)
    expect(history.canUndo(['nested'])).toBe(false)
    expect(history.canUndo([])).toBe(true)

    history.reset([])
    history.sync(root)
    expect(root).toEqual({ nested: { oldKey: 42 } })
    expect(renames.slice(-2)).toEqual([
      { parentPath: [], oldKey: 'renamed', newKey: 'nested' },
      { parentPath: ['nested'], oldKey: 'newKey', newKey: 'oldKey' },
    ])
    expect(history.canReset([])).toBe(false)
    expect(history.canUndo([])).toBe(true)
  })

  it('drops a node history when its path disappears', () => {
    const { history, apply } = setup({ nested: { a: 1 } })
    history.record(['nested'], { a: 2 })
    apply(['nested'], { a: 2 })
    history.record(['nested'], { a: 3 })
    apply(['nested'], { a: 3 })
    expect(history.canUndo(['nested'])).toBe(true)

    apply([], { other: true })
    expect(history.canUndo(['nested'])).toBe(false)
  })
})
