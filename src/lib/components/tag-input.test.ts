import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './tag-input.harness.svelte'

interface TagInputHarness {
  setValue(next: string[]): void
  queueValue(next: string[]): void
  flushPendingCommit(): void
}

let target: HTMLDivElement
let instance: TagInputHarness | null = null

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

function render(props: Record<string, unknown> = {}): void {
  instance = mount(Harness, { target, props })
  flushSync()
}

function input(): HTMLInputElement {
  const el = target.querySelector('input[role=combobox]')
  if (!(el instanceof HTMLInputElement)) {
    throw new Error('tag input not found')
  }
  return el
}

// The panel is portalled to `document.body`, so query it off the document.
function optionLabels(): string[] {
  return [...document.querySelectorAll('[role=listbox] [role=option]')].map(el => el.textContent?.trim() ?? '')
}

function type(text: string): void {
  const el = input()
  el.value = text
  el.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function pressKey(key: string): void {
  input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  flushSync()
}

function pointer(target: EventTarget, type: string, init: Record<string, unknown> = {}): void {
  const event =
    typeof PointerEvent === 'function'
      ? new PointerEvent(type, { bubbles: true, ...init })
      : Object.assign(new Event(type, { bubbles: true }), init)
  target.dispatchEvent(event)
  flushSync()
}

// The keyboard-focus caret fix is deferred one frame after the browser's own
// select-all placement.
function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()))
}

function setValue(next: string[]): void {
  instance!.setValue(next)
  flushSync()
}

function openPanel(): void {
  input().focus()
  flushSync()
}

// The chip's pill element, marked by the shared Chip.
function chipSpans(): HTMLElement[] {
  return [...target.querySelectorAll<HTMLElement>('[data-chip]')]
}

// The colour class of each rendered chip (the Chip's inner span).
function chipClasses(): string[] {
  return chipSpans().map(el => el.className)
}

// The inline style of each rendered chip.
function chipStyles(): string[] {
  return chipSpans().map(el => el.getAttribute('style') ?? '')
}

describe('TagInput suggestions', () => {
  it('offers available tags excluding the selected ones', () => {
    render({ value: ['svelte'], options: ['svelte', 'kit', 'icons'] })
    openPanel()
    expect(optionLabels()).toEqual(['kit', 'icons'])
  })

  it('filters suggestions by the typed query', () => {
    render({ value: [], options: ['svelte', 'kit', 'icons'] })
    openPanel()
    type('k')
    expect(optionLabels()).toEqual(['kit'])
  })

  it('dedupes suggestions case-insensitively against the selected tags', () => {
    render({ value: ['Svelte'], options: ['svelte', 'kit'] })
    openPanel()
    expect(optionLabels()).toEqual(['kit'])
  })

  it('renders plain text rows instead of chips', () => {
    render({ value: [], options: ['svelte', 'kit'] })
    openPanel()
    const rows = [...document.querySelectorAll('[role=listbox] [role=option]')]
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.querySelector('.rounded-full')).toBeNull()
    }
  })

  it('emphasizes the matched span while the query is ambiguous', () => {
    render({ value: [], options: ['forms', 'forums', 'tables'] })
    openPanel()
    type('for')
    const rows = [...document.querySelectorAll('[role=listbox] [role=option]')]
    expect(rows.map(row => row.textContent?.trim())).toEqual(['forms', 'forums'])
    for (const row of rows) {
      expect(row.querySelector('span.font-semibold')?.textContent).toBe('for')
    }
  })

  it('skips the emphasis for an unambiguous single match', () => {
    render({ value: [], options: ['svelte', 'kit'] })
    openPanel()
    type('kit')
    const rows = [...document.querySelectorAll('[role=listbox] [role=option]')]
    expect(rows.map(row => row.textContent?.trim())).toEqual(['kit'])
    expect(rows[0]!.querySelector('span.font-semibold')).toBeNull()
  })
})

describe('TagInput editing', () => {
  it('commits a comma-separated draft as several tags', () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: [], onChange })
    type('kit, icons')
    pressKey('Enter')
    expect(onChange).toHaveBeenCalledWith(['svelte', 'kit', 'icons'])
  })

  it('skips tags already present, case-insensitively', () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: [], onChange })
    type('Svelte, kit')
    pressKey('Enter')
    expect(onChange).toHaveBeenCalledWith(['svelte', 'kit'])
  })

  it('reports the draft through onQueryChange on every keystroke', () => {
    const onQueryChange = vi.fn()
    render({ value: [], options: [], onQueryChange })
    type('ki')
    expect(onQueryChange).toHaveBeenLastCalledWith('ki')
  })

  it('removes a tag when its chip close button is clicked', () => {
    const onChange = vi.fn()
    render({ value: ['svelte', 'kit'], options: [], onChange })
    const remove = target.querySelector('button[aria-label="Remove svelte"]')
    if (!(remove instanceof HTMLButtonElement)) {
      throw new Error('remove button not found')
    }
    remove.click()
    flushSync()
    expect(onChange).toHaveBeenCalledWith(['kit'])
  })

  it('disables the input when disabled', () => {
    render({ value: [], options: [], disabled: true })
    expect(input().disabled).toBe(true)
  })

  it('renders externally supplied case-variant tags without duplicate keys', () => {
    render({ value: ['A', 'a'], options: [] })
    expect(chipSpans().map(el => el.textContent?.trim())).toEqual(['A', 'a'])
  })

  it('places the caret after the draft on focus and a single click', async () => {
    render({ value: ['svelte'], options: [] })
    const el = input()
    type('draft')
    el.focus()
    await nextFrame()
    expect([el.selectionStart, el.selectionEnd]).toEqual([5, 5])

    el.setSelectionRange(0, 0)
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect([el.selectionStart, el.selectionEnd]).toEqual([5, 5])
  })

  it('shows the hint only while no tag occupies the row', async () => {
    render({ value: [], options: [], placeholder: 'Add a tag' })
    expect(input().placeholder).toBe('Add a tag')
    await unmount(instance!)
    instance = null
    render({ value: ['svelte'], options: [], placeholder: 'Add a tag' })
    expect(input().placeholder).toBe('')
  })

  it('keeps a drag selection when a pointer press focuses the field', async () => {
    render({ value: [], options: [] })
    const el = input()
    type('draft')
    el.setSelectionRange(0, 0)
    pointer(el, 'pointerdown')
    el.focus()
    el.setSelectionRange(1, 4)
    pointer(el, 'pointerup')
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    flushSync()
    await Promise.resolve()
    expect([el.selectionStart, el.selectionEnd]).toEqual([1, 4])
  })

  it('keeps a double-click word selection instead of moving the caret to the end', async () => {
    render({ value: [], options: [] })
    const el = input()
    type('hello world')
    el.setSelectionRange(0, 0)
    pointer(el, 'pointerdown')
    el.focus()
    pointer(el, 'pointerup')
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    // The browser selects the word on the second click; the detail-2 click must
    // leave that selection alone.
    el.setSelectionRange(0, 5)
    pointer(el, 'pointerdown')
    pointer(el, 'pointerup')
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
    flushSync()
    await Promise.resolve()
    expect([el.selectionStart, el.selectionEnd]).toEqual([0, 5])
  })

  it('does not move the caret when focus leaves before the deferred write', async () => {
    render({ value: [], options: [] })
    const el = input()
    type('draft')
    el.setSelectionRange(0, 0)
    el.focus()
    el.blur()
    await nextFrame()
    expect([el.selectionStart, el.selectionEnd]).toEqual([0, 0])
  })

  it('commits and clears the pointer latch on pointercancel', () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    expect(onChange).not.toHaveBeenCalled()
    pointer(outside, 'pointercancel')
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(optionLabels()).toEqual([])
  })

  it('clears the pointer latch when pointerup propagation is stopped', async () => {
    render({ value: [], options: [] })
    const el = input()
    type('draft')
    el.setSelectionRange(0, 0)
    pointer(el, 'pointerdown')
    el.addEventListener('pointerup', event => event.stopPropagation(), { once: true })
    pointer(el, 'pointerup')
    el.focus()
    await nextFrame()
    expect([el.selectionStart, el.selectionEnd]).toEqual([5, 5])
  })

  it('clears a stuck pointer latch on window blur, keydown, and document visibility change', async () => {
    render({ value: [], options: [] })
    const el = input()
    type('draft')
    const resets: (() => void)[] = [
      () => window.dispatchEvent(new Event('blur')),
      () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })),
      () => document.dispatchEvent(new Event('visibilitychange')),
    ]
    for (const reset of resets) {
      el.setSelectionRange(0, 0)
      pointer(el, 'pointerdown')
      reset()
      el.focus()
      await nextFrame()
      expect([el.selectionStart, el.selectionEnd]).toEqual([5, 5])
      el.blur()
    }
  })

  it('flushes a pending outside-close commit when the document becomes hidden', () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    expect(onChange).not.toHaveBeenCalled()

    const descriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState')
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      flushSync()
    } finally {
      if (descriptor) Object.defineProperty(document, 'visibilityState', descriptor)
      else Reflect.deleteProperty(document, 'visibilityState')
    }
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(optionLabels()).toEqual([])
  })

  it('holds an outside-click commit until the pressed control has handled its click', async () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    let committedBeforeClick = true
    outside.addEventListener('click', () => {
      committedBeforeClick = onChange.mock.calls.length > 0
    })
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    // During the press the panel stays open and the draft is not committed.
    expect(optionLabels()).toEqual(['kit'])
    expect(onChange).not.toHaveBeenCalled()

    pointer(outside, 'pointerup')
    outside.click()
    expect(committedBeforeClick).toBe(false)
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(optionLabels()).toEqual([])
  })

  it('keeps the outside-click commit deferred when focus moves to the pressed control', async () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    let committedBeforeClick = true
    outside.addEventListener('click', () => {
      committedBeforeClick = onChange.mock.calls.length > 0
    })
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    outside.focus()
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
    expect(optionLabels()).toEqual(['kit'])

    pointer(outside, 'pointerup')
    outside.click()
    expect(committedBeforeClick).toBe(false)
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
  })

  it('discards an outside-close commit when the controlled value changes first', async () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    expect(onChange).not.toHaveBeenCalled()
    // A Reset/Unapply replaces the controlled value before the deferred close.
    setValue(['kit'])
    pointer(outside, 'pointerup')
    outside.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
    expect(onQueryChange).toHaveBeenLastCalledWith('')
    expect(input().value).toBe('')
    expect(optionLabels()).toEqual([])
  })

  it('discards an outside-close commit when the click target queues a controlled value update', async () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    // Each user interaction is its own task; drain Svelte's earlier flush.
    await Promise.resolve()
    const outside = document.createElement('button')
    outside.addEventListener('click', () => {
      // A parent update queued by the target handler only lands on the next
      // Svelte flush, which must run before the deferred outside-close decides
      // whether the snapshot is stale.
      instance!.queueValue(['kit'])
    })
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    await Promise.resolve()
    pointer(outside, 'pointerup')
    await Promise.resolve()
    outside.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
    expect(onQueryChange).toHaveBeenLastCalledWith('')
    expect(input().value).toBe('')
    expect(optionLabels()).toEqual([])
  })

  it('commits an outside-close draft when the parent passes an equal fresh array', async () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    outside.addEventListener('click', () => {
      // A new array with equal content is not a controlled-value change.
      instance!.setValue(['svelte'])
    })
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    pointer(outside, 'pointerup')
    outside.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(optionLabels()).toEqual([])
  })

  it('commits an outside-close draft when the host unmounts the field', async () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    expect(onQueryChange).toHaveBeenLastCalledWith('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    expect(onChange).not.toHaveBeenCalled()
    // A host popover can close synchronously on the outside pointerdown.
    await unmount(instance!)
    instance = null
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(onQueryChange).toHaveBeenLastCalledWith('')
  })

  it('lets a host flush a pending outside-close commit before state changes', () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    instance!.flushPendingCommit()
    flushSync()
    expect(onChange).toHaveBeenCalledWith(['svelte', 'ki'])
    expect(onQueryChange).toHaveBeenLastCalledWith('')
    expect(optionLabels()).toEqual([])
  })

  it('discards a host-flushed outside-close commit when a queued value update lands first', () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    instance!.queueValue(['kit'])
    instance!.flushPendingCommit()
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
    expect(onQueryChange).toHaveBeenLastCalledWith('')
    expect(input().value).toBe('')
    expect(optionLabels()).toEqual([])
  })

  it('discards an outside-close draft when unmounted after the value changed', async () => {
    const onChange = vi.fn()
    const onQueryChange = vi.fn()
    render({ value: ['svelte'], options: ['kit'], onChange, onQueryChange })
    openPanel()
    type('ki')
    const outside = document.createElement('button')
    target.appendChild(outside)

    pointer(outside, 'pointerdown')
    setValue(['kit'])
    await unmount(instance!)
    instance = null
    expect(onChange).not.toHaveBeenCalled()
    expect(onQueryChange).toHaveBeenLastCalledWith('')
  })
})

describe('TagInput keyboard', () => {
  it('moves the active option on ArrowDown with an instant highlight', () => {
    render({ value: [], options: ['svelte', 'kit', 'icons'] })
    openPanel()
    pressKey('ArrowDown')
    const activeId = input().getAttribute('aria-activedescendant')
    const row = activeId ? document.getElementById(activeId) : null
    expect(row?.textContent?.trim()).toBe('kit')
    // No transition: the highlight must paint instantly on held-key repeat.
    expect(row?.className).toContain('transition-none')
  })

  it('reports an empty query when a committed draft clears the field', () => {
    const onQueryChange = vi.fn()
    render({ value: [], options: [], onQueryChange })
    type('kit')
    pressKey('Enter')
    expect(onQueryChange).toHaveBeenLastCalledWith('')
  })

  it('keeps the draft and dismisses the panel on Escape', () => {
    const onQueryChange = vi.fn()
    render({ value: [], options: ['svelte', 'kit'], onQueryChange })
    openPanel()
    type('ki')
    // Sanity: the query narrowed the list before the dismissal.
    expect(optionLabels()).toEqual(['kit'])
    onQueryChange.mockClear()
    pressKey('Escape')
    expect(input().value).toBe('ki')
    expect(onQueryChange).not.toHaveBeenCalled()
    expect(optionLabels()).toEqual([])
  })

  it('reopens the dismissed panel when typing continues', () => {
    render({ value: [], options: ['svelte', 'kit'] })
    openPanel()
    type('sve')
    pressKey('Escape')
    expect(optionLabels()).toEqual([])
    type('svel')
    expect(optionLabels()).toEqual(['svelte'])
  })

  it('reopens the dismissed panel when the field is clicked', () => {
    render({ value: [], options: ['svelte', 'kit'] })
    openPanel()
    pressKey('Escape')
    expect(optionLabels()).toEqual([])
    // An already-focused input fires no new `focus`, so the click reopens.
    input().click()
    flushSync()
    expect(optionLabels()).toEqual(['svelte', 'kit'])
  })

  it('commits the typed draft on Enter while the panel is dismissed', () => {
    const onChange = vi.fn()
    render({ value: [], options: [], onChange })
    openPanel()
    type('custom')
    pressKey('Escape')
    pressKey('Enter')
    expect(onChange).toHaveBeenCalledWith(['custom'])
    expect(optionLabels()).toEqual([])
  })

  it('accepts the last suggestion when ArrowUp opens the panel', () => {
    const onChange = vi.fn()
    render({ value: [], options: ['svelte', 'sky'], onChange })
    openPanel()
    type('s')
    // Dismiss the list, then reopen it onto the last row: that open is an
    // explicit navigation, so Enter takes the row instead of committing the
    // typed draft.
    pressKey('Escape')
    pressKey('ArrowUp')
    pressKey('Enter')
    expect(onChange).toHaveBeenCalledWith(['sky'])
  })

  it('leaves a modified arrow to the text field', () => {
    render({ value: [], options: ['svelte', 'kit'] })
    openPanel()
    pressKey('ArrowDown')
    const active = input().getAttribute('aria-activedescendant')
    expect(active).toBeTruthy()
    input().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true, cancelable: true }),
    )
    flushSync()
    // Shift+Arrow extends the text selection; the highlight stays put.
    expect(input().getAttribute('aria-activedescendant')).toBe(active)
  })

  it('reports the listbox collapsed while a query matches nothing', () => {
    render({ value: [], options: ['svelte'] })
    openPanel()
    type('sve')
    expect(input().getAttribute('aria-expanded')).toBe('true')
    type('zzz')
    // No panel renders, so the combobox must not claim an expanded list.
    expect(input().getAttribute('aria-expanded')).toBe('false')
    expect(input().getAttribute('aria-controls')).toBeNull()
  })

  it('adds the active suggestion on Enter with an empty draft and no prior navigation', () => {
    const onChange = vi.fn()
    render({ value: ['svelte'], options: ['svelte', 'kit', 'icons'], onChange })
    openPanel()
    pressKey('Enter')
    expect(onChange).toHaveBeenCalledWith(['svelte', 'kit'])
  })
})

describe('TagInput element handle', () => {
  it('exposes the native input through inputRef', () => {
    render({ id: 'tags' })
    expect(document.querySelector('[data-testid=ref-id]')?.textContent).toBe('tags')
  })
})

describe('TagInput accessible name', () => {
  it('uses ariaLabel when set', () => {
    render({ ariaLabel: 'Tags field' })
    expect(input().getAttribute('aria-label')).toBe('Tags field')
  })

  it('falls back to the suggestions label, never the placeholder', () => {
    render({ placeholder: 'Add a tag' })
    expect(input().getAttribute('aria-label')).toBe('Tag suggestions')
    expect(input().getAttribute('placeholder')).toBe('Add a tag')
  })
})

describe('TagInput chip colours', () => {
  it('colours different tags differently by default', () => {
    render({ value: ['svelte', 'kit'], options: [] })
    const classes = chipClasses()
    expect(classes).toHaveLength(2)
    expect(classes[0]).not.toBe(classes[1])
  })

  it('builds the default palette from the shared chip tokens', () => {
    render({ value: ['svelte', 'kit'], options: [] })
    for (const className of chipClasses()) {
      expect(className).toContain('rounded-full')
      expect(className).toMatch(/text-(cyan|sky|violet|amber|fuchsia|emerald|rose|slate)-200/)
    }
  })

  it('replaces the default palette through the palette prop', () => {
    render({ value: ['svelte', 'kit'], options: [], palette: ['border-fuchsia-700'] })
    for (const className of chipClasses()) {
      expect(className).toContain('border-fuchsia-700')
    }
  })

  it('lets a function chipClass override the palette per tag', () => {
    render({ value: ['svelte'], options: [], chipClass: () => 'text-amber-200' })
    expect(chipClasses()[0]).toContain('text-amber-200')
  })

  it('lets a caller chipClass own the whole chip class string', () => {
    render({ value: ['svelte'], options: [], chipClass: 'rounded-md border' })
    expect(chipClasses()[0]).toContain('rounded-md')
    expect(chipClasses()[0]).not.toContain('rounded-full')
  })

  it('applies the caller chip style to the chip', () => {
    render({ value: ['svelte'], options: [], chipStyle: () => 'color: rgb(1, 2, 3)' })
    expect(chipStyles()[0]).toContain('color: rgb(1, 2, 3)')
  })

  it('fits the chip border box to the tag line through CSS alone', () => {
    render({ value: ['svelte'], options: [] })
    const style = chipStyles()[0]!
    expect(style).toContain('box-sizing: border-box')
    expect(style).toContain('height: var(--tag-line)')
    expect(style).toContain('--chip-line: var(--tag-line)')
    expect(style).toContain('--chip-pad-y: 0px')
    expect(style).not.toContain('--chip-border-y')
  })

  it('keeps the CSS line fit for borderless and thicker caller chips', async () => {
    for (const chipClass of ['rounded-full', 'rounded-full border-2']) {
      if (instance) {
        await unmount(instance)
        instance = null
      }
      render({ value: ['svelte'], options: [], chipClass })
      const style = chipStyles()[0]!
      expect(style).toContain('height: var(--tag-line)')
    }
  })

  it('lets chipStyle override the chip line-fit pad', () => {
    render({ value: ['svelte'], options: [], chipStyle: () => '--chip-pad-y: 9px' })
    expect(chipStyles()[0]).toContain('--chip-pad-y: 9px')
  })

  it('renders the caller dot style before the option label', () => {
    render({ value: [], options: ['svelte'], optionDotStyle: () => 'background-color: rgb(1, 2, 3)' })
    openPanel()
    const row = document.querySelector('[role=listbox] [role=option]')
    const dot = row?.querySelector('span.rounded-full')
    expect(dot?.getAttribute('style')).toContain('background-color: rgb(1, 2, 3)')
    // The label keeps the row's own text, so the dot never replaces it.
    expect(row?.textContent?.trim()).toBe('svelte')
  })
})
