import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import ChipDropdown from './ChipDropdown.svelte'

const options = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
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
  instance = mount(ChipDropdown, {
    target,
    props: { label: 'Active', ariaLabel: 'Status', options, onSelect: () => {}, ...props },
  })
  flushSync()
}

function trigger(): HTMLButtonElement {
  const el = target.querySelector('button[role=combobox]')
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error('chip trigger not found')
  }
  return el
}

function openPanel(filterable = false): void {
  if (filterable) {
    // The filterable chip trigger carries no role; its panel opens on click.
    const button = [...target.querySelectorAll('button')].find(el => !el.hasAttribute('role'))
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error('chip trigger not found')
    }
    button.click()
  } else {
    trigger().click()
  }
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

describe('ChipDropdown selection', () => {
  it('opens the option list from the chip', () => {
    render()
    expect(panelOpen()).toBe(false)
    openPanel()
    expect(panelOpen()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })

  it('commits a picked option, closes, and refocuses the chip', async () => {
    const onSelect = vi.fn()
    render({ onSelect })
    openPanel()
    option('Paused').click()
    flushSync()
    await tick()
    expect(onSelect).toHaveBeenCalledOnce()
    expect(onSelect).toHaveBeenCalledWith('paused')
    expect(panelOpen()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('marks the committed option as selected', () => {
    render({ activeValue: 'paused' })
    openPanel()
    const selected = [...document.querySelectorAll('[role=option]')].filter(el => el.getAttribute('aria-selected') === 'true')
    expect(selected.map(el => el.textContent?.trim())).toEqual(['Paused'])
  })

  it('shows the empty row when no option matches the filter', () => {
    render({ filterable: true, emptyLabel: 'Nothing here' })
    openPanel(true)
    const input = document.querySelector('input[role=combobox]')
    if (!(input instanceof HTMLInputElement)) {
      throw new Error('filter input not found')
    }
    input.value = 'zzz'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(document.querySelectorAll('[role=option]')).toHaveLength(0)
    expect(document.body.textContent).toContain('Nothing here')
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

  it('does not open while disabled', () => {
    render({ disabled: true })
    trigger().click()
    flushSync()
    expect(panelOpen()).toBe(false)
  })

  it('closes when focus leaves the trigger and portalled panel', async () => {
    render()
    openPanel()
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
})
