import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import FieldTable, { type FieldConfig, type FieldHistoryControls } from './FieldTable.svelte'
import { iconOnlyBoxPx } from './Button.svelte'
import { INPUT_RATIOS } from './input-chrome'
import { SELECT_RATIOS } from './select-dropdown-styles'
import Harness from './field-table.harness.svelte'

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

function fields(overrides: Partial<Record<string, Partial<FieldConfig>>> = {}): FieldConfig[] {
  const base: FieldConfig[] = [
    {
      name: 'variant',
      type: "'primary' | 'secondary'",
      defaultValue: "'secondary'",
      note: 'Look.',
      editor: 'enum',
      options: [{ value: 'primary', label: 'primary' }],
    },
    { name: 'badge', type: 'string', defaultValue: "''", note: 'Pill.', editor: 'text' },
    {
      name: 'notes',
      type: 'string',
      defaultValue: "''",
      note: 'Long text.',
      editor: 'textarea',
      value: '',
      onChange: () => {},
    },
    { name: 'disabled', type: 'boolean', defaultValue: 'false', note: 'Off.', editor: 'boolean' },
    {
      name: 'options',
      type: 'Option[]',
      defaultValue: '—',
      note: 'Rows.',
      editor: 'options-json',
    },
    { name: 'onClick', type: '() => void', defaultValue: '—', note: 'Tap.' },
  ]
  return base.map(field => ({ ...field, ...overrides[field.name] }))
}

function render(
  list: FieldConfig[],
  override = false,
  rowHistory?: (field: FieldConfig) => FieldHistoryControls | undefined,
): HTMLElement {
  instance = mount(Harness, {
    target,
    props: { fields: list, override, ...(rowHistory ? { rowHistory } : {}) },
  })
  flushSync()
  return target.firstElementChild as HTMLElement
}

describe('FieldTable', () => {
  it('renders the docs headers and one row per field', () => {
    const table = render(fields())
    const headers = [...table.querySelectorAll('thead th')].map(th => th.textContent?.trim())
    expect(headers).toEqual(['Prop', 'Type', 'Default', 'Value', 'Notes'])
    expect(table.querySelectorAll('tbody tr')).toHaveLength(6)
  })

  it('renders no pagination footer without pagination props', () => {
    const table = render(fields())
    expect(table.querySelector('nav')).toBeNull()
  })

  it('filters rows by the Prop, Type, and Default columns', () => {
    const table = render(fields())
    const triggers = [...table.querySelectorAll('th button[aria-label^="Filter "]')]
    expect(triggers.map(button => button.getAttribute('aria-label'))).toEqual([
      'Filter Prop',
      'Filter Type',
      'Filter Default',
    ])
    // The props table hides its search box, so no empty clear-filters row.
    expect(table.querySelector('button[aria-label="Clear filters"]')).toBeNull()

    function openFilter(column: string): HTMLInputElement {
      const trigger = table.querySelector(`th button[aria-label="Filter ${column}"]`) as HTMLButtonElement
      trigger.click()
      flushSync()
      const panel = document.body.querySelector(`[role=group][aria-label="Filter ${column}"]`) as HTMLElement
      return panel.querySelector('input[role=combobox]') as HTMLInputElement
    }

    function typeInto(input: HTMLInputElement, value: string): void {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
      flushSync()
    }

    function closeFilter(column: string): void {
      const trigger = table.querySelector(`th button[aria-label="Filter ${column}"]`) as HTMLButtonElement
      if (trigger.getAttribute('aria-expanded') === 'true') {
        trigger.click()
        flushSync()
      }
    }

    const rowNames = () =>
      [...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent?.trim())

    function clearFilter(column: string): void {
      const panel = document.body.querySelector(`[role=group][aria-label="Filter ${column}"]`) as HTMLElement
      ;(panel.querySelector(`button[aria-label="Clear ${column}"]`) as HTMLButtonElement).click()
      flushSync()
      expect(table.querySelectorAll('tbody tr')).toHaveLength(6)
      closeFilter(column)
    }

    typeInto(openFilter('Prop'), 'badge')
    expect(rowNames()).toEqual(['badge'])
    clearFilter('Prop')

    typeInto(openFilter('Type'), 'boolean')
    expect(rowNames()).toEqual(['disabled'])
    clearFilter('Type')

    // Default compares against the row's `defaultValue`, not the column key.
    typeInto(openFilter('Default'), "'secondary'")
    expect(rowNames()).toEqual(['variant'])
  })

  it('combines the Prop, Type, and Default column filters', () => {
    const table = render(fields())
    const rowNames = () =>
      [...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent?.trim())
    const trigger = (column: string) =>
      table.querySelector(`th button[aria-label="Filter ${column}"]`) as HTMLButtonElement

    function setFilter(column: string, text: string): void {
      trigger(column).click()
      flushSync()
      const panel = document.body.querySelector(`[role=group][aria-label="Filter ${column}"]`) as HTMLElement
      const input = panel.querySelector('input[role=combobox]') as HTMLInputElement
      input.value = text
      input.dispatchEvent(new Event('input', { bubbles: true }))
      flushSync()
      trigger(column).click()
      flushSync()
    }

    function clearFilter(column: string): void {
      trigger(column).click()
      flushSync()
      const panel = document.body.querySelector(`[role=group][aria-label="Filter ${column}"]`) as HTMLElement
      ;(panel.querySelector(`button[aria-label="Clear ${column}"]`) as HTMLButtonElement).click()
      flushSync()
      if (trigger(column).getAttribute('aria-expanded') === 'true') {
        trigger(column).click()
        flushSync()
      }
    }

    setFilter('Prop', 's')
    expect(rowNames()).toEqual(['notes', 'disabled', 'options'])
    setFilter('Default', "''")
    expect(rowNames()).toEqual(['notes'])
    clearFilter('Default')
    expect(rowNames()).toEqual(['notes', 'disabled', 'options'])
    setFilter('Type', 'string')
    expect(rowNames()).toEqual(['notes'])
    clearFilter('Prop')
    expect(rowNames()).toEqual(['badge', 'notes'])
    clearFilter('Type')
    expect(rowNames()).toHaveLength(6)
  })

  it('wraps the Value cell history and toggle controls when a narrow cell cannot fit them', () => {
    const controls: FieldHistoryControls = {
      canUndo: true,
      canRedo: false,
      canReset: true,
      undo: vi.fn(),
      redo: vi.fn(),
      reset: vi.fn(),
    }
    const table = render(
      fields({
        variant: {
          value: 'primary',
          onChange: () => {},
          toggle: { enabled: true, onToggle: () => {} },
        },
      }),
      false,
      field => (field.name === 'variant' ? controls : undefined),
    )
    const undo = table.querySelector('button[aria-label="Undo variant"]') as HTMLButtonElement
    const outer = undo.closest('div.flex.min-w-0') as HTMLElement
    expect(outer.className).toContain('flex-wrap')
    expect(outer.className).toContain('items-center')
    expect(outer.style.getPropertyValue('--ftb-editor-min')).toBe(`${16 * SELECT_RATIOS.minW}px`)
    const editor = outer.firstElementChild as HTMLElement
    expect(editor.className).toContain('min-w-[var(--ftb-editor-min)]')
    const history = undo.closest('div.shrink-0') as HTMLElement
    expect(history).not.toBeNull()
    expect(history.parentElement).toBe(outer)
    // The history group follows the toggle eye in the same row, and the
    // editor keeps its floor so the controls wrap instead of overflowing the
    // Note column when a narrow cell cannot fit them all.
    const eye = table.querySelector('button[aria-label="Unapply variant"]') as HTMLButtonElement
    const eyeWrap = eye.parentElement as HTMLElement
    expect(eyeWrap.parentElement).toBe(outer)
    expect(eyeWrap.nextElementSibling).toBe(history)
  })

  it('appends per-prop Undo, Redo, and Reset controls inside the Value cell only for editable rows', () => {
    const controls = new Map<string, FieldHistoryControls>()
    for (const name of ['variant', 'badge', 'notes', 'disabled', 'options']) {
      controls.set(name, {
        canUndo: name === 'badge',
        canRedo: name === 'variant',
        canReset: name === 'badge',
        undo: vi.fn(),
        redo: vi.fn(),
        reset: vi.fn(),
      })
    }
    const table = render(fields(), false, field => controls.get(field.name))
    const headers = [...table.querySelectorAll('thead th')].map(th => th.textContent?.trim())
    expect(headers).toEqual(['Prop', 'Type', 'Default', 'Value', 'Notes'])
    expect(table.querySelector('button[aria-label="Undo variant"]')).toHaveProperty('disabled', true)
    expect(table.querySelector('button[aria-label="Redo variant"]')).toHaveProperty('disabled', false)
    expect(table.querySelector('button[aria-label="Reset variant"]')).toHaveProperty('disabled', true)
    expect(table.querySelector('button[aria-label="Undo badge"]')).toHaveProperty('disabled', false)
    expect(table.querySelector('button[aria-label="Reset badge"]')).toHaveProperty('disabled', false)
    expect(table.querySelector('button[aria-label="Undo onClick"]')).toBeNull()
    const valueHeaders = [...table.querySelectorAll('thead th')].map(th => th.textContent?.trim())
    expect(valueHeaders.indexOf('Value')).toBe(3)
    const badgeRow = [...table.querySelectorAll('tbody tr')].find(tr => tr.textContent?.includes('badge'))
    expect(badgeRow?.querySelectorAll('td')).toHaveLength(5)
    const badgeValueCell = badgeRow?.querySelectorAll('td')[3]
    expect(badgeValueCell?.querySelector('button[aria-label="Undo badge"]')).not.toBeNull()
    ;(table.querySelector('button[aria-label="Undo badge"]') as HTMLButtonElement).click()
    ;(table.querySelector('button[aria-label="Redo variant"]') as HTMLButtonElement).click()
    ;(table.querySelector('button[aria-label="Reset badge"]') as HTMLButtonElement).click()
    flushSync()
    expect(controls.get('badge')!.undo).toHaveBeenCalledTimes(1)
    expect(controls.get('variant')!.redo).toHaveBeenCalledTimes(1)
    expect(controls.get('badge')!.reset).toHaveBeenCalledTimes(1)
  })

  it('top-aligns per-prop history buttons with a tall area editor eye', () => {
    const controls: FieldHistoryControls = {
      canUndo: true,
      canRedo: false,
      canReset: true,
      undo: vi.fn(),
      redo: vi.fn(),
      reset: vi.fn(),
    }
    const table = render(
      fields({
        badge: {
          value: 'a'.repeat(35),
          onChange: () => {},
          toggle: { enabled: true, onToggle: () => {} },
        },
      }),
      false,
      field => (field.name === 'badge' ? controls : undefined),
    )
    const undo = table.querySelector('button[aria-label="Undo badge"]') as HTMLButtonElement
    const outer = undo.closest('div.flex.min-w-0') as HTMLElement
    expect(outer.className).toContain('items-start')
    const eye = table.querySelector('button[aria-label="Unapply badge"]') as HTMLButtonElement
    expect(eye.closest('.flex.items-start')).not.toBeNull()
  })

  it('renders a dash for read-only rows', () => {
    const table = render(fields())
    const row = [...table.querySelectorAll('tbody tr')].find(tr => tr.textContent?.includes('onClick'))
    expect(row?.textContent).toContain('—')
    expect(row?.querySelector('input, [role="combobox"], button')).toBeNull()
  })

  it('commits text edits through onChange', () => {
    const onChange = vi.fn()
    const table = render(fields({ badge: { value: '', onChange } }))
    const input = table.querySelector('input[aria-label="badge value"]') as HTMLInputElement
    input.value = 'new'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(onChange).toHaveBeenCalledWith('new')
  })

  it('commits textarea edits through onChange', () => {
    const onChange = vi.fn()
    const table = render(fields({ notes: { value: 'a\nb', onChange } }))
    const area = table.querySelector('textarea[aria-label="notes value"]') as HTMLTextAreaElement
    expect(area.value).toBe('a\nb')
    area.value = 'c'
    area.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(onChange).toHaveBeenCalledWith('c')
  })

  it('renders an area filling the cell for long text values', () => {
    const table = render(fields({ badge: { value: 'a'.repeat(35), onChange: () => {} } }))
    const area = table.querySelector('textarea[aria-label="badge value"]') as HTMLTextAreaElement
    expect(area).not.toBeNull()
    expect(area.classList.contains('absolute')).toBe(true)
    const cell = area.closest('td') as HTMLElement
    expect(cell.classList.contains('relative')).toBe(true)
    // The in-flow spacer holds the natural two-row floor, so a row whose
    // area is its tallest content keeps its height.
    const spacer = cell.querySelector('[aria-hidden="true"]') as HTMLElement
    const expectedHeight = 16 * (INPUT_RATIOS.line * 2 + INPUT_RATIOS.padY * 2) + 2
    expect(Number.parseFloat(spacer.style.minHeight)).toBeCloseTo(expectedHeight, 3)
    expect(table.querySelector('input[aria-label="badge value"]')).toBeNull()
  })

  it('forwards a ratios override to the rendered cell padding and area inset', () => {
    instance = mount(FieldTable, {
      target,
      props: {
        fields: fields({
          badge: {
            value: 'a'.repeat(35),
            onChange: () => {},
            toggle: { enabled: true, onToggle: () => {} },
          },
        }),
        size: 16,
        ratios: { cellPadX: 1.5, cellPadY: 1 },
      },
    })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    const style = root.getAttribute('style') ?? ''
    expect(style).toContain('--table-pad-x: 24px')
    expect(style).toContain('--table-pad-y: 16px')
    const cell = root.querySelector('tbody td') as HTMLElement
    expect(cell.className).toContain('pr-[var(--table-pad-x)]')
    expect(cell.className).toContain('py-[var(--table-pad-y)]')
    const row = root.querySelector('div[style*="--area-right"]') as HTMLElement
    expect(parseFloat(row.style.getPropertyValue('--area-right'))).toBeCloseTo(24 + 8 + iconOnlyBoxPx(16), 6)
  })

  it('keeps the apply eye inside the cell on a long toggle row', () => {
    const table = render(
      fields({ badge: { value: 'a'.repeat(35), onChange: () => {}, toggle: { enabled: false, onToggle: () => {} } } }),
    )
    expect(table.querySelector('textarea[aria-label="badge value"]')).not.toBeNull()
    expect(table.querySelector('button[aria-label="Apply badge"]')).not.toBeNull()
    // The row reserves the eye zone (cell padding + row gap + the eye's own
    // rendered box), so the absolute area never runs under the eye. The box is
    // the icon slot floored at the button's text row height; assuming the slot
    // alone leaves the inset ~2.6px short at md.
    const row = table.querySelector('div[style*="--area-right"]') as HTMLElement
    expect(parseFloat(row.style.getPropertyValue('--area-right'))).toBeCloseTo(12 + 8 + iconOnlyBoxPx('md'), 6)
  })

  it('keeps a short text value on a single-line input', () => {
    const table = render(fields({ badge: { value: 'hi', onChange: () => {} } }))
    expect(table.querySelector('input[aria-label="badge value"]')).not.toBeNull()
    expect(table.querySelector('textarea[aria-label="badge value"]')).toBeNull()
  })

  it('shows a clear button on an optional text value and commits empty on clear', () => {
    const onChange = vi.fn()
    const table = render(fields({ badge: { value: 'hi', onChange, clearable: true } }))
    const clear = table.querySelector('button[aria-label="Clear badge"]') as HTMLButtonElement
    expect(clear).not.toBeNull()
    clear.click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('')
  })

  it('hides the clear button while a text value matches its default', () => {
    const table = render(
      fields({
        badge: {
          defaultValue: "'hi'",
          editorDefaultValue: 'hi',
          value: 'hi',
          onChange: () => {},
          clearable: true,
        },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear badge"]')).toBeNull()
  })

  it('shows the clear button while a text value differs from its default', () => {
    const table = render(
      fields({
        badge: {
          defaultValue: "'hi'",
          editorDefaultValue: 'hi',
          value: 'bye',
          onChange: () => {},
          clearable: true,
        },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear badge"]')).not.toBeNull()
  })

  it('ignores marker defaults when deciding the clear baseline', () => {
    const table = render(
      fields({
        badge: {
          defaultValue: 'locale',
          value: 'Close pane',
          onChange: () => {},
          clearable: true,
        },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear badge"]')).not.toBeNull()
  })

  it('hides the clear button while a number value matches its default', () => {
    const table = render([
      ...fields(),
      {
        name: 'qty',
        type: 'number?',
        defaultValue: '480',
        editorDefaultValue: '480',
        note: 'Count.',
        editor: 'number',
        value: '480',
        onChange: () => {},
        clearable: true,
      },
    ])
    expect(table.querySelector('button[aria-label="Clear qty"]')).toBeNull()
  })

  it('passes a field step through to its decimal number editor', () => {
    const table = render([
      {
        name: 'scale',
        type: 'number?',
        defaultValue: '1',
        editorDefaultValue: '1',
        note: 'Scale.',
        editor: 'number',
        step: 0.01,
        value: '1',
        onChange: () => {},
      },
    ])
    const input = table.querySelector('input[aria-label="scale value"]') as HTMLInputElement
    expect(input.getAttribute('inputmode')).toBe('decimal')
    input.focus()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    expect(input.value).toBe('1.01')
  })

  it('hides the clear button while a multi-word value matches its default', () => {
    const table = render(
      fields({
        badge: {
          defaultValue: "'a b c'",
          editorDefaultValue: 'a b c',
          value: 'a b c',
          onChange: () => {},
          clearable: true,
        },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear badge"]')).toBeNull()
  })

  it('restores the default and unapplies the eye on clear', () => {
    const onChange = vi.fn()
    const onToggle = vi.fn()
    const table = render(
      fields({
        badge: {
          defaultValue: "'hi'",
          editorDefaultValue: 'hi',
          value: 'bye',
          onChange,
          clearable: true,
          toggle: { enabled: true, onToggle },
        },
      }),
    )
    ;(table.querySelector('button[aria-label="Clear badge"]') as HTMLButtonElement).click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('hi')
    expect(onToggle).toHaveBeenCalledWith(false)
  })

  it('unsets on clear when the row has no literal default', () => {
    const onChange = vi.fn()
    const table = render(
      fields({
        badge: {
          defaultValue: 'locale',
          value: 'Close pane',
          onChange,
          clearable: true,
        },
      }),
    )
    ;(table.querySelector('button[aria-label="Clear badge"]') as HTMLButtonElement).click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('')
  })

  it('reads the placeholder as the literal default for the clear baseline', () => {
    const table = render(
      fields({
        badge: { defaultValue: "'hi'", placeholder: 'hi', value: 'hi', onChange: () => {}, clearable: true },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear badge"]')).toBeNull()
  })

  it('restores the placeholder default on clear', () => {
    const onChange = vi.fn()
    const table = render(
      fields({
        badge: { defaultValue: "'hi'", placeholder: 'hi', value: 'bye', onChange, clearable: true },
      }),
    )
    ;(table.querySelector('button[aria-label="Clear badge"]') as HTMLButtonElement).click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('hi')
  })

  it('hides the enum clear cross while the value matches its literal default', () => {
    const table = render(
      fields({
        variant: { defaultValue: "'info'", placeholder: 'info', value: 'info', onChange: () => {} },
      }),
    )
    expect(table.querySelector('button[aria-label="Clear variant"]')).toBeNull()
  })

  it('restores the numeric default on clear', () => {
    const onChange = vi.fn()
    const table = render([
      ...fields(),
      {
        name: 'qty',
        type: 'number?',
        defaultValue: '480',
        editorDefaultValue: '480',
        note: 'Count.',
        editor: 'number',
        value: '481',
        onChange,
        clearable: true,
      },
    ])
    ;(table.querySelector('button[aria-label="Clear qty"]') as HTMLButtonElement).click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('480')
  })

  it('renders no clear button on a required text value', () => {
    const table = render(fields({ badge: { value: 'hi', onChange: () => {} } }))
    expect(table.querySelector('button[aria-label="Clear badge"]')).toBeNull()
  })

  it('shows a clear button on an optional number value and commits empty on clear', () => {
    const onChange = vi.fn()
    const table = render([
      ...fields(),
      {
        name: 'qty',
        type: 'number',
        defaultValue: '—',
        note: 'Count.',
        editor: 'number',
        value: '3',
        onChange,
        clearable: true,
      },
    ])
    const clear = table.querySelector('button[aria-label="Clear qty"]') as HTMLButtonElement
    expect(clear).not.toBeNull()
    clear.click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('')
  })

  it('maps the boolean editor to yes/no', () => {
    const onChange = vi.fn()
    const table = render(fields({ disabled: { value: '', onChange } }))
    const box = table.querySelector('input[aria-label="disabled value"]') as HTMLInputElement
    expect(box.checked).toBe(false)
    box.click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('yes')
  })

  it('shows the committed enum label on the trigger', () => {
    const table = render(fields({ variant: { value: 'primary', onChange: () => {} } }))
    const trigger = table.querySelector('[aria-label="variant value"]')
    expect(trigger?.textContent).toContain('primary')
  })

  it('offers the named steps on a size editor without options', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    )
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (): void => {},
      removeEventListener: (): void => {},
    }))
    // jsdom lacks scrollIntoView; opening the listbox reveals the active row.
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {}
    }
    try {
      const table = render([
        ...fields(),
        {
          name: 'size',
          type: "'xs' | 'sm' | 'md' | 'lg' | number",
          defaultValue: "'md'",
          note: 'Scale.',
          editor: 'size',
          value: '',
          onChange: () => {},
        },
      ])
      const trigger = table.querySelector('[aria-label="size value"]') as HTMLElement
      trigger.click()
      flushSync()
      // The named steps run xs–xl (the shared size axis).
      expect(document.querySelectorAll('[role="option"]')).toHaveLength(5)
      document.querySelectorAll('[role="listbox"]').forEach(el => el.remove())
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('opens a dialog row whose OK applies the seeded value', () => {
    const onChange = vi.fn()
    const table = render(fields({ options: { value: '["a"]', onChange } }))
    const button = table.querySelector('button[aria-label="Edit options"]') as HTMLButtonElement
    button.click()
    flushSync()
    expect(document.body.textContent).toContain('Edit options')
    const ok = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'OK') as HTMLButtonElement
    // The editor is an action dialog: its OK applies the content, and
    // confirming the unchanged content is still the intended action, so the
    // primary stays enabled while the content is valid.
    expect(ok.disabled).toBe(false)
    ok.click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith('["a"]')
  })

  it('derives JSON validity by default and blocks OK on invalid JSON', () => {
    const onChange = vi.fn()
    const table = render(fields({ options: { value: '{not json', onChange } }))
    ;(table.querySelector('button[aria-label="Edit options"]') as HTMLButtonElement).click()
    flushSync()
    const ok = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'OK') as HTMLButtonElement
    expect(ok.disabled).toBe(true)
    ok.click()
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('honors a custom valid gate and invalid message', () => {
    const onChange = vi.fn()
    const table = render(
      fields({
        options: { value: '["a"]', onChange, dialog: { valid: () => false, invalidMessage: 'Bad JSON.' } },
      }),
    )
    ;(table.querySelector('button[aria-label="Edit options"]') as HTMLButtonElement).click()
    flushSync()
    const ok = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'OK') as HTMLButtonElement
    expect(ok.disabled).toBe(true)
    expect(document.body.textContent).toContain('Bad JSON.')
  })

  it('opens a snippet dialog row through its edit icon', () => {
    const table = render([
      ...fields(),
      {
        name: 'leading',
        type: 'Snippet',
        defaultValue: '—',
        note: 'Adornment.',
        editor: 'snippet',
        value: '',
        onChange: () => {},
      },
    ])
    const button = table.querySelector('button[aria-label="Edit leading"]') as HTMLButtonElement
    button.click()
    flushSync()
    expect(document.body.textContent).toContain('Edit leading')
  })

  it('lets a value snippet override the built-in editor', () => {
    const table = render(fields({ badge: { value: '', onChange: () => {} } }), true)
    const overrides = [...table.querySelectorAll('[data-override]')].map(el => el.textContent)
    expect(overrides).toContain('badge-custom')
    expect(table.querySelector('input[aria-label="badge value"]')).toBeNull()
  })

  it('renders a snippet apply toggle beside the edit icon', () => {
    const onToggle = vi.fn()
    const table = render([
      ...fields(),
      {
        name: 'leading',
        type: 'Snippet',
        defaultValue: '—',
        note: 'Adornment.',
        editor: 'snippet',
        value: '',
        onChange: () => {},
        toggle: { enabled: false, onToggle },
      },
    ])
    const apply = table.querySelector('button[aria-label="Apply leading"]') as HTMLButtonElement
    expect(apply).not.toBeNull()
    apply.click()
    flushSync()
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  it('shows the unapply action while a snippet is applied', () => {
    const table = render([
      ...fields(),
      {
        name: 'leading',
        type: 'Snippet',
        defaultValue: '—',
        note: 'Adornment.',
        editor: 'snippet',
        value: '',
        onChange: () => {},
        toggle: { enabled: true, onToggle: () => {} },
      },
    ])
    expect(table.querySelector('button[aria-label="Unapply leading"]')).not.toBeNull()
  })

  it('renders no apply toggle on a snippet row without toggle config', () => {
    const table = render([
      ...fields(),
      {
        name: 'leading',
        type: 'Snippet',
        defaultValue: '—',
        note: 'Adornment.',
        editor: 'snippet',
        value: '',
        onChange: () => {},
      },
    ])
    expect(table.querySelector('button[aria-label="Apply leading"]')).toBeNull()
    expect(table.querySelector('button[aria-label="Unapply leading"]')).toBeNull()
  })

  it('renders an apply toggle on a text row carrying toggle config', () => {
    const onToggle = vi.fn()
    const table = render(fields({ badge: { value: '', onChange: () => {}, toggle: { enabled: false, onToggle } } }))
    const apply = table.querySelector('button[aria-label="Apply badge"]') as HTMLButtonElement
    expect(apply).not.toBeNull()
    apply.click()
    flushSync()
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  it('renders no apply toggle on a row without toggle config', () => {
    const table = render(fields({ badge: { value: '', onChange: () => {} } }))
    expect(table.querySelector('button[aria-label="Apply badge"]')).toBeNull()
    expect(table.querySelector('button[aria-label="Unapply badge"]')).toBeNull()
  })

  it('shifts a number eye over the empty outside slot without moving the input', async () => {
    for (const value of ['0', '5']) {
      const table = render([
        ...fields(),
        {
          name: 'qty',
          type: 'number?',
          defaultValue: '0',
          editorDefaultValue: '0',
          note: 'Count.',
          editor: 'number',
          value,
          onChange: () => {},
          clearable: true,
          toggle: { enabled: false, onToggle: () => {} },
        },
      ])
      const eye = table.querySelector('button[aria-label="Apply qty"]') as HTMLButtonElement
      // The editor keeps its own compact default width in both states, so the
      // input width is stable and the eye follows the field.
      const shift = eye.parentElement?.parentElement as HTMLElement
      const editorBox = shift.previousElementSibling as HTMLElement
      const editor = editorBox.firstElementChild as HTMLElement
      expect(editor.className).toContain('group')
      expect(editor.getAttribute('style')).toContain('width: var(--num-width)')
      if (value === '0') {
        // Paint-only shift over the reserved slot: the eye sits against the
        // input while its layout footprint (and the input width) never moves.
        expect(shift.style.transform).toBe('translateX(-22px)')
      } else {
        expect(table.querySelector('button[aria-label="Clear qty"]')).not.toBeNull()
        expect(shift.getAttribute('style')).toBeNull()
      }
      await unmount(instance!)
      instance = null
    }
  })

  it('leaves a number eye after a visible clear button', () => {
    const table = render([
      ...fields(),
      {
        name: 'qty',
        type: 'number?',
        defaultValue: '0',
        editorDefaultValue: '0',
        note: 'Count.',
        editor: 'number',
        value: '5',
        onChange: () => {},
        clearable: true,
        toggle: { enabled: false, onToggle: () => {} },
      },
    ])
    expect(table.querySelector('button[aria-label="Clear qty"]')).not.toBeNull()
    const eye = table.querySelector('button[aria-label="Apply qty"]') as HTMLButtonElement
    expect(eye.style.marginLeft).toBe('')
  })

  it('applies no eye shift on a number row without a clear slot', () => {
    const table = render([
      ...fields(),
      {
        name: 'qty',
        type: 'number?',
        defaultValue: '0',
        editorDefaultValue: '0',
        note: 'Count.',
        editor: 'number',
        value: '0',
        onChange: () => {},
        toggle: { enabled: false, onToggle: () => {} },
      },
    ])
    const eye = table.querySelector('button[aria-label="Apply qty"]') as HTMLButtonElement
    const wrap = eye.parentElement?.parentElement as HTMLElement
    expect(wrap.getAttribute('style')).toBeNull()
  })
})
