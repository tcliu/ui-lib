import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './data-grid-toolbar.harness.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
  vi.useFakeTimers()
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function render(props: Record<string, unknown> = {}): void {
  instance = mount(Harness, { target, props: { onChange: () => {}, ...props } })
  flushSync()
}

function toolbarButton(label: string): HTMLButtonElement {
  const el = [...target.querySelectorAll('button')].find(
    button => button.getAttribute('aria-label') === label || button.textContent?.trim() === label,
  )
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error(`toolbar button "${label}" not found`)
  }
  return el
}

function toolbarButtonOrNull(label: string): HTMLButtonElement | null {
  return (
    ([...target.querySelectorAll('button')].find(
      button => button.getAttribute('aria-label') === label || button.textContent?.trim() === label,
    ) as HTMLButtonElement | undefined) ?? null
  )
}

function cellInput(row: number, col: number): HTMLTextAreaElement {
  const el = target.querySelector(`textarea[data-row="${row}"][data-col="${col}"]`)
  if (!(el instanceof HTMLTextAreaElement)) {
    throw new Error(`cell ${row}:${col} not found`)
  }
  return el
}

function flushCommit(): void {
  vi.advanceTimersByTime(300)
  flushSync()
}

describe('GridToolbar through DataGrid', () => {
  it('renders the mutation controls and the row/column count', () => {
    render()
    expect(toolbarButton('Toggle header')).toBeTruthy()
    expect(toolbarButton('Insert row above')).toBeTruthy()
    expect(toolbarButton('Insert row below')).toBeTruthy()
    expect(toolbarButton('Insert column before')).toBeTruthy()
    expect(toolbarButton('Insert column after')).toBeTruthy()
    expect(toolbarButton('Delete rows')).toBeTruthy()
    expect(toolbarButton('Delete columns')).toBeTruthy()
    expect(toolbarButton('Remove empty trailing rows/columns')).toBeTruthy()
    expect(toolbarButton('Undo')).toBeTruthy()
    expect(toolbarButton('Redo')).toBeTruthy()
    expect(target.textContent).toContain('2 rows · 2 columns')
  })

  it('appends a row from the insert-below button when nothing is selected', () => {
    const onChange = vi.fn()
    render({ onChange })
    toolbarButton('Insert row below').click()
    flushSync()
    flushCommit()
    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.lastCall?.[0]).toHaveLength(3)
  })

  it('keeps delete disabled until a selection exists', () => {
    render()
    expect(toolbarButton('Delete rows').disabled).toBe(true)
    expect(toolbarButton('Delete columns').disabled).toBe(true)
  })

  it('disables every mutation on a read-only grid', () => {
    render({ editable: false })
    expect(toolbarButton('Toggle header').disabled).toBe(true)
    expect(toolbarButton('Insert row below').disabled).toBe(true)
    expect(toolbarButton('Insert row above').disabled).toBe(true)
    expect(toolbarButton('Remove empty trailing rows/columns').disabled).toBe(true)
    expect(toolbarButton('Undo').disabled).toBe(true)
    expect(toolbarButton('Redo').disabled).toBe(true)
  })

  it('omits the header toggle when the caller hides it', () => {
    render({ hideHeaderToggle: true })
    expect(toolbarButtonOrNull('Toggle header')).toBeNull()
    expect(toolbarButtonOrNull('Insert row below')).not.toBeNull()
  })

  it('omits the column controls when the grid caps its columns', () => {
    render({ maxColumns: 2 })
    expect(toolbarButtonOrNull('Insert column before')).toBeNull()
    expect(toolbarButtonOrNull('Insert column after')).toBeNull()
    expect(toolbarButtonOrNull('Delete columns')).toBeNull()
    expect(toolbarButtonOrNull('Insert row below')).not.toBeNull()
  })

  it('commits a typed cell through onChange', () => {
    const onChange = vi.fn()
    render({ onChange })
    const input = cellInput(1, 0)
    input.value = 'beta'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    flushCommit()
    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.lastCall?.[0][1][0]).toBe('beta')
  })
})
