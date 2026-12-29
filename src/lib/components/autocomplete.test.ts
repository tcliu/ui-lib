import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import AutoComplete from './AutoComplete.svelte'
import Harness from './autocomplete.harness.svelte'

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
  vi.unstubAllGlobals()
})

function combobox(): HTMLInputElement {
  const input = document.querySelector('input[role=combobox]')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('combobox input not found')
  }
  return input
}

function optionLabels(): string[] {
  return [...document.querySelectorAll('[role=listbox] [role=option]')].map(el => el.textContent?.trim() ?? '')
}

function optionMatches(): { label: string; match: string | null }[] {
  return [...document.querySelectorAll('[role=listbox] [role=option]')].map(el => ({
    label: el.textContent?.trim() ?? '',
    match: el.querySelector('span.font-semibold')?.textContent ?? null,
  }))
}

function text(testid: string): string {
  return document.querySelector(`[data-testid=${testid}]`)?.textContent?.trim() ?? ''
}

function openPanel(): void {
  instance = mount(Harness, { target })
  flushSync()
  combobox().focus()
  flushSync()
}

function type(value: string): void {
  const input = combobox()
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function pressKey(key: string, modifiers: KeyboardEventInit = {}): boolean {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
  combobox().dispatchEvent(event)
  flushSync()
  return event.defaultPrevented
}

function activeOption(): string | null {
  const id = combobox().getAttribute('aria-activedescendant')
  if (!id) return null
  return document.getElementById(id)?.textContent?.trim() ?? null
}

describe('AutoComplete suggestions', () => {
  it('opens on focus showing every option when the field is empty', () => {
    openPanel()
    expect(optionLabels()).toEqual(['United States', 'United Kingdom', 'Canada'])
  })

  it('filters as you type', () => {
    openPanel()
    type('united')
    expect(optionLabels()).toEqual(['United States', 'United Kingdom'])
  })

  it('filters on the option value as well as the label', () => {
    openPanel()
    type('ca')
    expect(optionLabels()).toEqual(['Canada'])
  })

  it('emphasizes the typed part when several options match', () => {
    openPanel()
    type('united')
    expect(optionMatches()).toEqual([
      { label: 'United States', match: 'United' },
      { label: 'United Kingdom', match: 'United' },
    ])
  })

  it('hides the panel when nothing matches', () => {
    openPanel()
    type('zzz')
    expect(optionLabels()).toEqual([])
    expect(document.querySelector('[role=listbox]')).toBeNull()
    expect(combobox().getAttribute('aria-expanded')).toBe('false')
  })
})

describe('AutoComplete value model', () => {
  it('keeps free-typed text as the value', () => {
    openPanel()
    type('Atlantis')
    expect(text('value')).toBe('Atlantis')
    expect(text('picked')).toBe('')
  })

  it('accepts the active option on Enter: value is the label, onSelect gets the value', () => {
    openPanel()
    expect(pressKey('Enter')).toBe(true)
    expect(text('value')).toBe('United States')
    expect(text('picked')).toBe('us')
    // Panel closed after accepting.
    expect(optionLabels()).toEqual([])
  })

  it('accepts the highlighted option after arrowing down', () => {
    openPanel()
    expect(activeOption()).toBe('United States')
    expect(pressKey('ArrowDown')).toBe(true)
    expect(activeOption()).toBe('United Kingdom')
    expect(pressKey('Enter')).toBe(true)
    expect(text('value')).toBe('United Kingdom')
    expect(text('picked')).toBe('uk')
  })

  it('reports live input text through onInput and keeps free text', () => {
    openPanel()
    type('Atlantis')
    expect(text('typed')).toBe('Atlantis')
    // Free text is a valid value even with no matching suggestion.
    expect(text('value')).toBe('Atlantis')
    expect(text('picked')).toBe('')
  })

  it('reports a picked option through onInput as well as onSelect', () => {
    openPanel()
    type('can')
    expect(pressKey('Enter')).toBe(true)
    expect(text('typed')).toBe('Canada')
    expect(text('picked')).toBe('ca')
  })

  it('reports the cleared value through onInput', () => {
    openPanel()
    type('Atlantis')
    const clear = document.querySelector('button[aria-label="Clear"]')
    if (!(clear instanceof HTMLButtonElement)) {
      throw new Error('clear button not found')
    }
    clear.click()
    flushSync()
    expect(text('typed')).toBe('')
    expect(text('value')).toBe('')
  })

  it('reports the cleared value through onInput when a custom onClear owns the clear', () => {
    const onClear = vi.fn()
    const onInput = vi.fn()
    instance = mount(Harness, { target, props: { onClear, onInput } })
    flushSync()
    combobox().focus()
    flushSync()
    type('Atlantis')
    onInput.mockClear()
    const clear = document.querySelector('button[aria-label="Clear"]')
    if (!(clear instanceof HTMLButtonElement)) {
      throw new Error('clear button not found')
    }
    clear.click()
    flushSync()
    expect(onClear).toHaveBeenCalledOnce()
    expect(onInput).toHaveBeenCalledWith('')
    expect(text('value')).toBe('')
  })
})

describe('AutoComplete ratios', () => {
  it('merges a partial override over the field and the panel', () => {
    instance = mount(AutoComplete, {
      target,
      props: {
        value: '',
        options: ['a', 'b'],
        ariaLabel: 'Country',
        onSelect: () => {},
        size: 16,
        ratios: { font: 0.5, padX: 0.75, minW: 10 },
      },
    })
    flushSync()
    expect(combobox().getAttribute('style')).toContain('--input-font: 8px')
    combobox().focus()
    flushSync()
    const row = document.querySelector('[role=listbox] [role=option]')
    expect(row?.getAttribute('style')).toContain('--input-font: 8px')
    expect(row?.getAttribute('style')).toContain('--input-pad-x: 12px')
    expect(row?.getAttribute('style')).toContain('--sel-min-w: 160px')
  })

  it('applies an overridden clear affordance to the field it renders', () => {
    instance = mount(AutoComplete, {
      target,
      props: {
        value: 'Two',
        options: ['a', 'b'],
        ariaLabel: 'Country',
        onSelect: () => {},
        size: 16,
        clearable: true,
        ratios: { clearButton: 0.5, clearGutter: 3, clearBox: 2 },
      },
    })
    flushSync()
    const style = Array.from(target.querySelectorAll('[style]'))
      .map(element => element.getAttribute('style') ?? '')
      .join(';')
    // The clear keys are part of AutoComplete's set, so they must reach the
    // shared field instead of falling back to the defaults.
    expect(Number(/--clear-button:\s*([\d.]+)/.exec(style)?.[1])).toBeCloseTo(8)
    expect(Number(/--clear-gutter:\s*([\d.]+)/.exec(style)?.[1])).toBeCloseTo(48)
    expect(Number(/--clear-box:\s*([\d.]+)/.exec(style)?.[1])).toBeCloseTo(32)
  })

  it('tunes the outside row gap an outside clear renders', () => {
    instance = mount(AutoComplete, {
      target,
      props: {
        value: 'Two',
        options: ['a', 'b'],
        ariaLabel: 'Country',
        onSelect: () => {},
        size: 16,
        clearable: true,
        clearPlacement: 'outside',
        ratios: { trailerGap: 1 },
      },
    })
    flushSync()
    // `clearPlacement="outside"` makes TextInput render the trailer row, so the
    // gap key must be part of the set and reach it.
    const gapStyle = [...target.querySelectorAll<HTMLElement>('[style]')]
      .map(element => element.style.gap)
      .find(Boolean)
    expect(gapStyle).toBe('16px')
  })
})

describe('AutoComplete keyboard behavior', () => {
  it('closes when focus leaves the field and portalled panel', async () => {
    openPanel()
    expect(optionLabels()).not.toEqual([])

    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(document.querySelector('[role=listbox]')).toBeNull()
    } finally {
      outside.remove()
    }
  })

  it('closes the panel on Escape without clearing the value', () => {
    openPanel()
    type('Canada')
    expect(pressKey('Escape')).toBe(true)
    expect(optionLabels()).toEqual([])
    expect(text('value')).toBe('Canada')
  })

  it('leaves modified navigation keys to the text field', () => {
    openPanel()
    expect(pressKey('ArrowDown', { shiftKey: true })).toBe(false)
    expect(activeOption()).toBe('United States')
  })
})

describe('AutoComplete text alignment', () => {
  it('forwards textAlign to the field', () => {
    instance = mount(Harness, { target, props: { textAlign: 'end' } })
    flushSync()
    expect(combobox().className).toContain('text-end')
  })
})

describe('AutoComplete class hooks', () => {
  it('appends className after an inputClass override', () => {
    instance = mount(AutoComplete, {
      target,
      props: {
        value: '',
        options: [],
        ariaLabel: 'Country',
        inputClass: 'custom-input',
        className: 'text-cyan-200',
      },
    })
    flushSync()
    expect(combobox().className).toContain('custom-input')
    expect(combobox().className).toContain('text-cyan-200')
    expect(combobox().className).not.toContain('border-slate-700')
  })
})

describe('AutoComplete native id', () => {
  it('forwards id, name, and required to the combobox input', () => {
    instance = mount(AutoComplete, {
      target,
      props: { value: '', options: [], ariaLabel: 'Country', id: 'country', name: 'country', required: true },
    })
    flushSync()
    expect(combobox().id).toBe('country')
    expect(combobox().name).toBe('country')
    expect(combobox().required).toBe(true)
  })
})

describe('AutoComplete accessible name', () => {
  it('names the listbox from the default dictionary when ariaLabel is omitted', () => {
    instance = mount(AutoComplete, {
      target,
      props: { value: '', options: ['a'], id: 'country' },
    })
    flushSync()
    combobox().focus()
    flushSync()
    expect(document.querySelector('[role=listbox]')?.getAttribute('aria-label')).toBe('Suggestions')
  })

  it('reuses ariaLabel for the listbox when set', () => {
    instance = mount(AutoComplete, {
      target,
      props: { value: '', options: ['a'], ariaLabel: 'Country' },
    })
    flushSync()
    combobox().focus()
    flushSync()
    expect(document.querySelector('[role=listbox]')?.getAttribute('aria-label')).toBe('Country')
  })
})
