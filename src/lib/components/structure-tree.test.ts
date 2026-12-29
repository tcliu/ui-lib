import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './structure-tree.harness.svelte'
import HistoryHarness from './structure-tree-history.harness.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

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

function render(value: unknown, props: Record<string, unknown> = {}): HTMLElement {
  instance = mount(Harness, { target, props: { value, ...props } })
  flushSync()
  return target.firstElementChild as HTMLElement
}

function renderHistory(initialValue: unknown, props: Record<string, unknown> = {}): HTMLElement {
  instance = mount(HistoryHarness, { target, props: { initialValue, ...props } })
  flushSync()
  return target.firstElementChild as HTMLElement
}

function buttonByName(root: ParentNode, pattern: RegExp): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(button =>
    pattern.test(button.getAttribute('aria-label') ?? button.textContent ?? ''),
  )
  if (!(found instanceof HTMLButtonElement)) throw new Error(`button ${pattern} not found`)
  return found
}

function setInputValue(input: HTMLInputElement, value: string): void {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function keydown(input: HTMLInputElement, key: string): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  flushSync()
}

describe('StructureTree', () => {
  it('renders a container tree with the root expanded', () => {
    const root = render({ nested: { a: 1 } })
    expect(root.textContent).toContain('object{1}')
    expect(root.textContent).toContain('nested')
    buttonByName(root, /expand nested/i).click()
    flushSync()
    expect(root.textContent).toContain('1')
  })

  it('renders arrays with an array label', () => {
    const root = render([1, 2])
    expect(root.textContent).toContain('array[2]')
    expect(root.textContent).toContain('0')
    expect(root.textContent).toContain('2')
  })

  it('renders scalar values directly', () => {
    const root = render(42)
    expect(root.textContent).toContain('42')
  })

  it('shows a placeholder for undefined values', () => {
    const root = render(undefined)
    expect(root.textContent).toContain('No content to preview')
  })

  it('reports leaf value edits through onChange', () => {
    const onChange = vi.fn()
    const root = render({ name: 'root' }, { onChange })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')

    expect(onChange).toHaveBeenCalledWith(['name'], 'changed')
  })

  it('reports key renames with onRenameKey', () => {
    const onRenameKey = vi.fn()
    const root = render({ oldKey: 42 }, { onRenameKey })

    const keyButton = [...root.querySelectorAll('button')].find(button => button.textContent === 'oldKey')
    if (!keyButton) throw new Error('key rename button not found')
    keyButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'newKey')
    keydown(input, 'Enter')

    expect(onRenameKey).toHaveBeenCalledWith([], 'oldKey', 'newKey')
  })

  it('renders a read-only tree when no callbacks are provided', () => {
    const root = render({ name: 'root' })
    expect(root.querySelector('button[aria-label="Edit $.name"]')).toBeNull()
    expect(root.querySelector('button[aria-label="Copy $.name"]')).not.toBeNull()
  })

  it('sizes the value field to the text and keeps that width while typing', () => {
    const onChange = vi.fn()
    const root = render({ name: 'root' }, { onChange })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    const width = input.style.width
    setInputValue(input, 'a much longer replacement value')
    // A fixed width means typing scrolls inside the field instead of widening
    // it, so the colon and the rest of the row never move.
    expect(input.style.width).toBe(width)
  })

  it('keeps the row action cluster mounted while a value is edited', () => {
    const root = render({ name: 'root' }, { onChange: vi.fn() })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    // The cluster (with its copy button) sets the row height, so unmounting it
    // while editing would let the row shrink and the tree shift up.
    const row = input.closest('div[class*="w-fit"]')
    expect(row?.querySelector('button[aria-label="Copy $.name"]')).not.toBeNull()
  })

  it('focuses an inline field with the caret at the end of its text', () => {
    const root = render({ name: 'root' }, { onChange: vi.fn() })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    // Not a select-all: an edit continues the text instead of overwriting it.
    expect(input.selectionStart).toBe(input.value.length)
    expect(input.selectionEnd).toBe(input.value.length)
  })

  it('calibrates the default size to the existing 14px row text', () => {
    const root = render({ name: 'root' }, { onChange: vi.fn() })
    const style = root.getAttribute('style') ?? ''
    expect(style).toMatch(/--tree-font:\s*14px/)
    expect(style).toMatch(/--tree-line:\s*19\.25px/)
  })

  it('scales the tree text and its inner controls with size', () => {
    const root = render({ name: 'root' }, { onChange: vi.fn(), size: 'xl' })
    expect(root.getAttribute('style')).toMatch(/--tree-font:\s*17\.5px/)
    expect(root.querySelector('button[aria-expanded]')?.getAttribute('style')).toContain('--btn-font')
    expect(root.querySelector('button[aria-label^="Copy"]')?.getAttribute('style')).toContain('--btn-font')
  })

  it('aligns a leaf key with a container label at the same level', () => {
    const root = render({ nested: { a: 1 }, name: 'root' }, { onChange: vi.fn() })
    const style = root.getAttribute('style') ?? ''
    // The gutter equals the caret button's own box plus the row-gap difference,
    // so a leaf key and a container label share a left edge.
    const gutter = Number.parseFloat(/--tree-gutter:\s*([\d.]+)px/.exec(style)?.[1] ?? '0')
    expect(gutter).toBeGreaterThan(16)
  })

  it('leaves no measured text in the hidden measure span after editing', () => {
    const onChange = vi.fn()
    const root = render({ name: 'root' }, { onChange })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')

    expect(onChange).toHaveBeenCalledWith(['name'], 'changed')
    const measure = root.querySelector('span[aria-hidden="true"]')
    expect(measure?.textContent).toBe('')
  })

  function openNestedObjectDialog(onChange: ReturnType<typeof vi.fn>) {
    const root = render({ nested: { a: 1 } }, { onChange })
    buttonByName(root, /^Edit \$\.nested$/).click()
    flushSync()
    const dialog = document.body.querySelector('[role="dialog"]')
    if (!(dialog instanceof HTMLElement)) throw new Error('object dialog not found')
    return { root, dialog }
  }

  function footerButtonNames(dialog: ParentNode): string[] {
    return [...dialog.querySelectorAll('button')].map(
      button => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
    )
  }

  it('shows an object edit button on the root and nested containers', () => {
    const root = render({ nested: { a: 1 } }, { onChange: vi.fn() })
    expect(root.querySelector('button[aria-label="Edit $.nested"]')).not.toBeNull()
    expect(root.querySelector('button[aria-label="Edit $"]')).not.toBeNull()
    const names = [...root.querySelectorAll('button')].map(
      button => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
    )
    expect(names.indexOf('Edit $.nested')).toBeLessThan(names.indexOf('Copy $.nested'))
  })

  it('opens a JSON dialog for a nested object with Format before OK', () => {
    const { dialog } = openNestedObjectDialog(vi.fn())
    expect(dialog.textContent).toContain('$.nested')
    expect(dialog.querySelector('button[aria-label="Copy to clipboard"]')).not.toBeNull()
    const names = footerButtonNames(dialog)
    expect(names).toContain('Format')
    expect(names.indexOf('Format')).toBeLessThan(names.indexOf('OK'))
    expect(buttonByName(dialog, /^Format$/).disabled).toBe(false)
  })

  // Portal teardown does not detach in jsdom (the Close path shows the same),
  // so dialog dismissal is covered by the browser e2e spec instead.
  it('keeps OK disabled while the object draft is clean', () => {
    const { dialog } = openNestedObjectDialog(vi.fn())
    // Editable form dialogs disable the primary action while the draft matches
    // the open-time snapshot, so an untouched draft is not re-saved.
    expect(buttonByName(dialog, /^OK$/).disabled).toBe(true)
  })

  it('keeps Reset disabled while the object draft is clean', () => {
    const { dialog } = openNestedObjectDialog(vi.fn())
    const reset = [...dialog.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Reset')
    expect(reset?.disabled).toBe(true)
  })

  it('renames a nested container key through double-click', () => {
    const onRenameKey = vi.fn()
    const root = render({ nested: { a: 1 } }, { onRenameKey })

    const keyButton = [...root.querySelectorAll('button')].find(button => button.textContent === 'nested')
    if (!keyButton) throw new Error('nested key rename button not found')
    keyButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'renamed')
    keydown(input, 'Enter')

    expect(onRenameKey).toHaveBeenCalledWith([], 'nested', 'renamed')
  })

  it('does not offer rename for the root or containers inside arrays', () => {
    const root = render({ teams: [{ x: 1 }] }, { onRenameKey: vi.fn() })
    buttonByName(root, /expand teams/i).click()
    flushSync()
    const keyNames = [...root.querySelectorAll('button')].map(button => button.textContent)
    expect(keyNames).toContain('teams')
    expect(keyNames).not.toContain('0')
    expect(keyNames.find(name => name?.startsWith('object'))).toBeUndefined()
  })

  it('does not offer rename for scalar entries inside an array', () => {
    const root = render([1, 2], { onRenameKey: vi.fn(), onChange: vi.fn() })
    expect(root.querySelectorAll('button[data-structure-key]')).toHaveLength(0)
    const keys = [...root.querySelectorAll('span[data-structure-key]')].map(span => span.textContent)
    expect(keys).toEqual(expect.arrayContaining(['0', '1']))
  })

  it('renders the built-in row classes by default', () => {
    const root = render({ nested: { a: 1 } }, { onChange: vi.fn() })
    const header = buttonByName(root, /^Edit \$\.nested$/).closest('div')
    expect(header?.getAttribute('class')).toContain('gap-[var(--tree-row-gap,0.5rem)]')
  })

  it('applies custom container and leaf row classes', () => {
    const root = render(
      { nested: { a: 1 } },
      { onChange: vi.fn(), containerRowClass: 'custom-container', leafRowClass: 'custom-leaf' },
    )
    const header = buttonByName(root, /^Edit \$\.nested$/).closest('div')
    expect(header?.getAttribute('class')).toContain('custom-container')
    expect(header?.getAttribute('class')).not.toContain('gap-[var(--tree-row-gap,0.5rem)]')
    buttonByName(root, /expand nested/i).click()
    flushSync()
    expect(root.innerHTML).toContain('custom-leaf')
  })

  it('shows per-node Undo, Redo, and Reset after Copy only once the node is edited', () => {
    const root = render({ name: 'root' }, { onChange: vi.fn() })
    const names = [...root.querySelectorAll('button')]
      .map(button => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '')
      .filter(Boolean)
    const copy = names.indexOf('Copy $.name')
    expect(copy).toBeGreaterThanOrEqual(0)
    expect(names).not.toContain('Undo $.name')
    expect(names).not.toContain('Redo $.name')
    expect(names).not.toContain('Reset $.name')
  })

  it('undoes and redoes a leaf value edit through its row buttons', () => {
    const onChange = vi.fn()
    const root = renderHistory({ name: 'root' }, { onChange })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('"changed"')

    const names = [...root.querySelectorAll('button')]
      .map(button => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '')
      .filter(Boolean)
    expect(names.indexOf('Undo $.name')).toBeGreaterThan(names.indexOf('Copy $.name'))
    expect(names.indexOf('Redo $.name')).toBeGreaterThan(names.indexOf('Undo $.name'))
    expect(names.indexOf('Reset $.name')).toBeGreaterThan(names.indexOf('Redo $.name'))
    const undo = buttonByName(root, /^Undo \$\.name$/)
    const redo = buttonByName(root, /^Redo \$\.name$/)
    expect(undo.disabled).toBe(false)
    expect(redo.disabled).toBe(true)
    expect(buttonByName(root, /^Reset \$\.name$/).disabled).toBe(false)
    // The edit also populates the parent node's history.
    expect(buttonByName(root, /^Undo \$$/).disabled).toBe(false)

    undo.click()
    flushSync()
    expect(root.textContent).toContain('"root"')
    expect(onChange).toHaveBeenLastCalledWith(['name'], 'root')
    expect(undo.disabled).toBe(true)
    expect(redo.disabled).toBe(false)
    // Undoing a child edit moves the parent node's history pointer too, so its
    // Redo becomes available alongside the child's.
    expect(buttonByName(root, /^Redo \$$/).disabled).toBe(false)

    redo.click()
    flushSync()
    expect(root.textContent).toContain('"changed"')
    expect(onChange).toHaveBeenLastCalledWith(['name'], 'changed')
    expect(redo.disabled).toBe(true)
    expect(buttonByName(root, /^Redo \$$/).disabled).toBe(true)
  })

  it('resets a node to its baseline value as an undoable step', () => {
    const root = renderHistory({ name: 'root' })

    buttonByName(root, /^Edit \$\.name$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('"changed"')

    const reset = buttonByName(root, /^Reset \$\.name$/)
    expect(reset.disabled).toBe(false)
    expect(buttonByName(root, /^Reset \$$/).disabled).toBe(false)
    reset.click()
    flushSync()
    expect(root.textContent).toContain('"root"')
    expect(root.textContent).not.toContain('"changed"')
    // Reset stays shown once edited but disables at the baseline.
    expect(buttonByName(root, /^Reset \$\.name$/).disabled).toBe(true)

    // Reset is undoable on the node stack.
    const undo = buttonByName(root, /^Undo \$\.name$/)
    expect(undo.disabled).toBe(false)
    undo.click()
    flushSync()
    expect(root.textContent).toContain('"changed"')
  })

  it('resets a child edit from the parent node reset and clears child history', () => {
    const root = renderHistory({ name: 'root', nested: { value: 'child' } })
    buttonByName(root, /expand nested/i).click()
    flushSync()

    buttonByName(root, /^Edit \$\.nested\.value$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('"changed"')
    expect(buttonByName(root, /^Undo \$\.nested\.value$/).disabled).toBe(false)

    const resetParent = buttonByName(root, /^Reset \$\.nested$/)
    expect(resetParent.disabled).toBe(false)
    resetParent.click()
    flushSync()
    expect(root.textContent).toContain('"child"')
    expect(root.textContent).not.toContain('"changed"')
    expect(resetParent.disabled).toBe(true)
    // Reset restores the subtree baseline and discards descendant histories.
    expect(root.querySelector('button[aria-label="Undo $.nested.value"]')).toBeNull()
    expect(root.querySelector('button[aria-label="Redo $.nested.value"]')).toBeNull()
  })

  it('undoes and redoes a child edit from the parent node history', () => {
    const root = renderHistory({ name: 'root', nested: { value: 'child' } })
    buttonByName(root, /expand nested/i).click()
    flushSync()

    buttonByName(root, /^Edit \$\.nested\.value$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('"changed"')

    const undoParent = buttonByName(root, /^Undo \$\.nested$/)
    expect(undoParent.disabled).toBe(false)
    undoParent.click()
    flushSync()
    expect(root.textContent).toContain('"child"')
    expect(root.textContent).not.toContain('"changed"')

    expect(buttonByName(root, /^Redo \$\.nested$/).disabled).toBe(false)
    buttonByName(root, /^Redo \$\.nested$/).click()
    flushSync()
    expect(root.textContent).toContain('"changed"')
  })

  it('undoes a key rename through the parent node history', () => {
    const root = renderHistory({ oldKey: 42 }, { onChange: vi.fn(), onRenameKey: vi.fn() })
    const keyButton = [...root.querySelectorAll('button')].find(button => button.textContent === 'oldKey')
    if (!keyButton) throw new Error('key rename button not found')
    keyButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'newKey')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('newKey')
    expect(root.textContent).not.toContain('oldKey')

    const undoRoot = buttonByName(root, /^Undo \$$/)
    expect(undoRoot.disabled).toBe(false)
    undoRoot.click()
    flushSync()
    expect(root.textContent).toContain('oldKey')
    expect(root.textContent).not.toContain('newKey')
  })

  it('undoes, redoes, and resets a rename-only tree through onRenameKey', () => {
    const onRenameKey = vi.fn()
    const root = renderHistory({ oldKey: 42 }, { renameOnly: true, onRenameKey })
    // No onChange means no value-edit action, but key renames still carry history.
    expect(root.querySelector('button[aria-label="Edit $.oldKey"]')).toBeNull()
    const keyButton = [...root.querySelectorAll('button')].find(button => button.textContent === 'oldKey')
    if (!keyButton) throw new Error('key rename button not found')
    keyButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'newKey')
    keydown(input, 'Enter')
    flushSync()
    expect(root.textContent).toContain('newKey')
    expect(root.textContent).not.toContain('oldKey')
    expect(onRenameKey).toHaveBeenCalledWith([], 'oldKey', 'newKey')

    const undo = buttonByName(root, /^Undo \$$/)
    const redo = buttonByName(root, /^Redo \$$/)
    const reset = buttonByName(root, /^Reset \$$/)
    expect(undo.disabled).toBe(false)
    undo.click()
    flushSync()
    expect(root.textContent).toContain('oldKey')
    expect(root.textContent).not.toContain('newKey')
    expect(onRenameKey).toHaveBeenLastCalledWith([], 'newKey', 'oldKey')
    expect(redo.disabled).toBe(false)

    redo.click()
    flushSync()
    expect(root.textContent).toContain('newKey')
    expect(root.textContent).not.toContain('oldKey')
    expect(onRenameKey).toHaveBeenLastCalledWith([], 'oldKey', 'newKey')

    reset.click()
    flushSync()
    expect(root.textContent).toContain('oldKey')
    expect(root.textContent).not.toContain('newKey')
    expect(reset.disabled).toBe(true)
  })

  it('clears descendant histories when a key rename restructures its parent', () => {
    const root = renderHistory({ oldKey: 'root' }, { onChange: vi.fn(), onRenameKey: vi.fn() })

    buttonByName(root, /^Edit \$\.oldKey$/).click()
    flushSync()
    const input = root.querySelector('input') as HTMLInputElement
    setInputValue(input, 'changed')
    keydown(input, 'Enter')
    flushSync()
    expect(buttonByName(root, /^Undo \$\.oldKey$/).disabled).toBe(false)

    const keyButton = [...root.querySelectorAll('button')].find(button => button.textContent === 'oldKey')
    if (!keyButton) throw new Error('key rename button not found')
    keyButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    flushSync()
    const renameInput = root.querySelector('input') as HTMLInputElement
    setInputValue(renameInput, 'newKey')
    keydown(renameInput, 'Enter')
    flushSync()

    expect(root.textContent).toContain('newKey')
    expect(root.textContent).not.toContain('oldKey')
    // The renamed subtree's path-keyed history is cleared; the parent keeps
    // the structural transition so the rename remains undoable.
    expect(root.querySelector('button[aria-label="Undo $.oldKey"]')).toBeNull()
    expect(root.querySelector('button[aria-label="Undo $.newKey"]')).toBeNull()
    expect(buttonByName(root, /^Undo \$$/).disabled).toBe(false)
  })
})
