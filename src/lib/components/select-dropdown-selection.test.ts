import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import SelectDropdown from './SelectDropdown.svelte'

const options = [
  { value: 'one', label: 'One' },
  { value: 'two', label: 'Two' },
  { value: 'three', label: 'Three' },
]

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

function render(props: Record<string, unknown> = {}): void {
  instance = mount(SelectDropdown, {
    target,
    props: { options, ariaLabel: 'Pick', onSelect: () => {}, ...props },
  })
  flushSync()
}

function trigger(): HTMLButtonElement {
  const el = target.querySelector('button[role=combobox]')
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error('select trigger not found')
  }
  return el
}

function openPanel(): void {
  trigger().click()
  flushSync()
}

function option(label: string): HTMLButtonElement {
  const el = [...document.querySelectorAll('[role=option]')].find(row => row.textContent?.trim() === label)
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error(`option "${label}" not found`)
  }
  return el
}

function panelOpen(): boolean {
  return document.querySelector('[role=listbox]') !== null
}

describe('SelectDropdown selection', () => {
  it('commits a clicked option and closes', async () => {
    const onSelect = vi.fn()
    render({ onSelect })
    openPanel()
    option('Three').click()
    flushSync()
    await tick()
    expect(onSelect).toHaveBeenCalledOnce()
    expect(onSelect).toHaveBeenCalledWith('three')
    expect(panelOpen()).toBe(false)
  })

  it('marks the active option as selected', () => {
    render({ activeValue: 'two' })
    openPanel()
    const selected = [...document.querySelectorAll('[role=option]')].filter(el => el.getAttribute('aria-selected') === 'true')
    expect(selected.map(el => el.textContent?.trim())).toEqual(['Two'])
  })

  it('closes on Escape without selecting', () => {
    const onSelect = vi.fn()
    render({ onSelect })
    openPanel()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(panelOpen()).toBe(false)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('closes when focus leaves the trigger and portalled panel', async () => {
    render()
    openPanel()
    await tick()
    trigger().focus()
    flushSync()
    expect(panelOpen()).toBe(true)

    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(panelOpen()).toBe(false)
    } finally {
      outside.remove()
    }
  })

  it('shows the empty label when the option list is empty', () => {
    render({ options: [], emptyLabel: 'No results' })
    openPanel()
    expect(document.querySelectorAll('[role=option]')).toHaveLength(0)
    expect(document.body.textContent).toContain('No results')
  })

  it('moves the highlight with the arrows in non-filterable mode', () => {
    render({ activeValue: 'one' })
    openPanel()
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    flushSync()
    expect(trigger().getAttribute('aria-activedescendant')).toContain('option-1')
  })
})
