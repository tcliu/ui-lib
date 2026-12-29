import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness, { type PlaygroundHistoryHarnessApi } from './use-playground-history.harness.svelte'
import { fieldHistory, fieldHistoryScope } from './use-playground-history.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null
let api: PlaygroundHistoryHarnessApi

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

function open(options: { resolveScope?: (scope: string) => string } = {}): PlaygroundHistoryHarnessApi {
  instance = mount(Harness, {
    target,
    props: {
      ready: (next: PlaygroundHistoryHarnessApi) => (api = next),
      ...(options.resolveScope ? { resolveScope: options.resolveScope } : {}),
    },
  })
  flushSync()
  return api
}

describe('usePlaygroundHistory', () => {
  it('tracks page state, restores on undo/redo, and never records the restore', () => {
    open()
    expect(api.history.canUndo).toBe(false)
    expect(api.history.canRedo).toBe(false)

    api.setValue('b')
    api.addItem('one')
    flushSync()
    expect(api.history.canUndo).toBe(true)
    expect(api.history.canRedo).toBe(false)
    expect(api.writeCount()).toBe(0)

    api.history.undo()
    flushSync()
    expect(api.state()).toEqual({ value: 'a', items: [], hidden: new Set(), nested: { text: 'start' } })
    expect(api.history.canUndo).toBe(false)
    expect(api.history.canRedo).toBe(true)
    expect(api.writeCount()).toBe(1)

    // Flushing after the restore must not add a history step.
    flushSync()
    expect(api.history.canUndo).toBe(false)
    expect(api.history.canRedo).toBe(true)

    api.history.redo()
    flushSync()
    expect(api.state()).toEqual({ value: 'b', items: ['one'], hidden: new Set(), nested: { text: 'start' } })
    expect(api.history.canUndo).toBe(true)
    expect(api.history.canRedo).toBe(false)
    expect(api.writeCount()).toBe(2)
  })

  it('tracks Set-backed state changes', () => {
    open()
    api.setHidden(new Set(['col']))
    flushSync()
    expect(api.history.canUndo).toBe(true)
    api.history.undo()
    flushSync()
    expect(api.state().hidden).toEqual(new Set())
    api.history.redo()
    flushSync()
    expect(api.state().hidden).toEqual(new Set(['col']))
  })

  it('keeps array and Set props in their own scoped stacks', () => {
    open()
    const items = api.history.propHistory('items')
    const hidden = api.history.propHistory('hidden')

    api.addItem('one')
    flushSync()
    expect(items.canUndo).toBe(true)
    expect(items.canReset).toBe(true)
    api.setHidden(new Set(['col']))
    flushSync()
    expect(hidden.canUndo).toBe(true)
    expect(hidden.canReset).toBe(true)

    items.undo()
    flushSync()
    expect(api.state()).toEqual({ value: 'a', items: [], hidden: new Set(['col']), nested: { text: 'start' } })
    expect(hidden.canUndo).toBe(true)
    items.redo()
    flushSync()
    expect(api.state().items).toEqual(['one'])
    items.reset()
    flushSync()
    expect(api.state().items).toEqual([])
    expect(items.canReset).toBe(false)
    expect(items.canUndo).toBe(true)
  })

  it('exposes per-prop scoped undo, redo, and reset alongside page history', () => {
    open()
    const value = api.history.propHistory('value')
    const items = api.history.propHistory('items')

    expect(value.canUndo).toBe(false)
    expect(value.canReset).toBe(false)
    expect(fieldHistoryScope({ name: 'value' })).toBe('value')
    expect(fieldHistoryScope({ name: 'children', historyScope: 'label' })).toBe('label')
    expect(fieldHistory(api.history, { name: 'value' })).toBe(api.history.propHistory('value'))

    api.setValue('b')
    flushSync()
    expect(value.canUndo).toBe(true)
    expect(value.canReset).toBe(true)
    expect(items.canUndo).toBe(false)
    expect(items.canReset).toBe(false)

    api.addItem('one')
    flushSync()
    expect(items.canUndo).toBe(true)
    expect(items.canReset).toBe(true)

    value.undo()
    flushSync()
    expect(api.state()).toEqual({ value: 'a', items: ['one'], hidden: new Set(), nested: { text: 'start' } })
    expect(value.canUndo).toBe(false)
    expect(value.canRedo).toBe(true)
    expect(items.canUndo).toBe(true)

    value.redo()
    flushSync()
    expect(api.state()).toEqual({ value: 'b', items: ['one'], hidden: new Set(), nested: { text: 'start' } })

    value.reset()
    flushSync()
    expect(api.state()).toEqual({ value: 'a', items: ['one'], hidden: new Set(), nested: { text: 'start' } })
    expect(value.canReset).toBe(false)
    expect(value.canRedo).toBe(false)
    expect(value.canUndo).toBe(true)

    value.undo()
    flushSync()
    expect(api.state()).toEqual({ value: 'b', items: ['one'], hidden: new Set(), nested: { text: 'start' } })
    expect(value.canReset).toBe(true)
  })

  it('resolves a prop scope alias to its state path', () => {
    open({ resolveScope: scope => (scope === 'alias' ? 'value' : scope) })
    const alias = api.history.propHistory('alias')
    expect(alias.canUndo).toBe(false)
    api.setValue('b')
    flushSync()
    expect(alias.canUndo).toBe(true)
    expect(alias.canReset).toBe(true)
    alias.undo()
    flushSync()
    expect(api.state().value).toBe('a')
  })

  it('resets the whole page as one undoable step and clears per-prop stacks', () => {
    open()
    const value = api.history.propHistory('value')
    const items = api.history.propHistory('items')
    expect(api.history.canUndo).toBe(false)
    expect(value.canReset).toBe(false)

    api.setValue('b')
    api.addItem('one')
    flushSync()
    expect(value.canReset).toBe(true)
    expect(items.canReset).toBe(true)

    api.history.reset()
    flushSync()
    expect(api.state()).toEqual({ value: 'a', items: [], hidden: new Set(), nested: { text: 'start' } })
    expect(value.canReset).toBe(false)
    expect(items.canReset).toBe(false)
    expect(api.history.canUndo).toBe(true)
    expect(value.canUndo).toBe(false)
    expect(items.canUndo).toBe(false)

    // A no-op reset records no extra step.
    api.history.reset()
    flushSync()
    api.history.undo()
    flushSync()
    expect(api.state().value).toBe('b')
    expect(api.state().items).toEqual(['one'])
  })

  it('rewrites a clean page on Reset without recording a step', () => {
    open()
    expect(api.history.canUndo).toBe(false)
    expect(api.writeCount()).toBe(0)
    api.history.reset()
    flushSync()
    // The page snapshot is replaced so controlled components reconcile their
    // uncommitted drafts, but no history entry is recorded.
    expect(api.writeCount()).toBe(1)
    expect(api.history.canUndo).toBe(false)
    expect(api.history.canRedo).toBe(false)
    expect(api.state()).toEqual({ value: 'a', items: [], hidden: new Set(), nested: { text: 'start' } })
  })

  it('tracks each scope’s reset baseline against the initial snapshot', () => {
    open()
    const value = api.history.propHistory('value')
    const items = api.history.propHistory('items')
    api.setValue('b')
    flushSync()
    expect(value.canReset).toBe(true)
    expect(items.canReset).toBe(false)
    value.reset()
    flushSync()
    expect(value.canReset).toBe(false)
    // Reset is itself undoable within the prop stack.
    expect(value.canUndo).toBe(true)
    value.undo()
    flushSync()
    expect(api.state().value).toBe('b')
  })

  it('tracks nested reactive state mutations through page and scope history', () => {
    open()
    const nested = api.history.propHistory('nested')
    expect(nested.canUndo).toBe(false)

    api.setNested('b')
    flushSync()
    expect(api.state().nested).toEqual({ text: 'b' })
    expect(api.history.canUndo).toBe(true)
    expect(nested.canUndo).toBe(true)
    expect(nested.canReset).toBe(true)

    nested.undo()
    flushSync()
    expect(api.state().nested).toEqual({ text: 'start' })
    expect(nested.canUndo).toBe(false)
    expect(nested.canRedo).toBe(true)

    nested.redo()
    flushSync()
    expect(api.state().nested).toEqual({ text: 'b' })
    nested.reset()
    flushSync()
    expect(api.state().nested).toEqual({ text: 'start' })
    expect(nested.canReset).toBe(false)
  })

  it('records an unregistered root as a page-only edit', () => {
    open()
    api.setHidden(new Set(['col']))
    flushSync()
    expect(api.history.canUndo).toBe(true)
    // Registering the scope after the edit cannot retroactively move it into
    // the scoped stack.
    const hidden = api.history.propHistory('hidden')
    expect(hidden.canUndo).toBe(false)
    api.history.undo()
    flushSync()
    expect(api.state().hidden).toEqual(new Set())
    expect(api.history.canUndo).toBe(false)
    expect(api.history.canRedo).toBe(true)
  })

  it('keeps a mixed-root edit page-only and clears the scoped stacks it touches', () => {
    open()
    const value = api.history.propHistory('value')
    const items = api.history.propHistory('items')
    const hidden = api.history.propHistory('hidden')

    api.setValue('b')
    flushSync()
    api.addItem('one')
    flushSync()
    api.setHidden(new Set(['col']))
    flushSync()
    expect(value.canUndo).toBe(true)
    expect(items.canUndo).toBe(true)
    expect(hidden.canUndo).toBe(true)

    api.setMixed()
    flushSync()
    expect(api.state()).toEqual({
      value: 'c',
      items: ['one', 'two'],
      hidden: new Set(['col']),
      nested: { text: 'start' },
    })
    expect(api.history.canUndo).toBe(true)
    // The mixed-root edit is page-only and clears the scoped stacks for the
    // roots it touched, leaving an untouched scope's stack intact.
    expect(value.canUndo).toBe(false)
    expect(value.canRedo).toBe(false)
    expect(items.canUndo).toBe(false)
    expect(items.canRedo).toBe(false)
    expect(hidden.canUndo).toBe(true)

    api.history.undo()
    flushSync()
    expect(api.state()).toEqual({
      value: 'b',
      items: ['one'],
      hidden: new Set(['col']),
      nested: { text: 'start' },
    })
    expect(hidden.canUndo).toBe(true)
  })
})
