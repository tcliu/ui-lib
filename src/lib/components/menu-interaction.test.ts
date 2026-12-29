import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import Harness from './menu-typeahead.harness.svelte'

interface Item {
  id: string
  label: string
  disabled?: boolean
}

const items: Item[] = [
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two' },
  { id: 'three', label: 'Three' },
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

function mountMenu(props: Record<string, unknown> = {}): void {
  instance = mount(Harness, { target, props: { items, onSelect: () => {}, ...props } })
  flushSync()
}

function trigger(): HTMLButtonElement {
  const button = document.querySelector('button[aria-haspopup=menu]')
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error('menu trigger not found')
  }
  return button
}

function menuItems(): HTMLButtonElement[] {
  return [...document.querySelectorAll('[role=menu] [role=menuitem], [role=menu] [role=menuitemradio]')] as HTMLButtonElement[]
}

function panelOpen(): boolean {
  return document.querySelector('[role=menu]') !== null
}

async function openPanel(): Promise<void> {
  trigger().click()
  flushSync()
  await tick()
}

describe('Menu interaction', () => {
  it('opens and closes from its trigger', async () => {
    mountMenu()
    expect(panelOpen()).toBe(false)
    await openPanel()
    expect(panelOpen()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    trigger().click()
    flushSync()
    expect(panelOpen()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('selects an item and closes', async () => {
    const onSelect = vi.fn()
    mountMenu({ onSelect })
    await openPanel()
    menuItems()[1].click()
    flushSync()
    expect(onSelect).toHaveBeenCalledWith(1)
    expect(panelOpen()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('ignores a click on a disabled item', async () => {
    const onSelect = vi.fn()
    mountMenu({
      onSelect,
      items: items.map(entry => (entry.id === 'two' ? { ...entry, disabled: true } : entry)),
    })
    await openPanel()
    const disabled = menuItems().find(el => el.textContent?.trim() === 'Two')
    expect(disabled?.disabled).toBe(true)
    disabled!.click()
    flushSync()
    expect(onSelect).not.toHaveBeenCalled()
    expect(panelOpen()).toBe(true)
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    mountMenu()
    await openPanel()
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(panelOpen()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('closes when focus leaves the menu panel', async () => {
    mountMenu()
    await openPanel()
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

  it('opens onto the first item from the trigger arrows and moves the highlight', async () => {
    mountMenu()
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    flushSync()
    await tick()
    expect(panelOpen()).toBe(true)
    expect(document.activeElement?.textContent?.trim()).toBe('One')
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    flushSync()
    expect(document.activeElement?.textContent?.trim()).toBe('Two')
  })

  it('jumps to the ends with Home and End', async () => {
    mountMenu()
    await openPanel()
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(document.activeElement?.textContent?.trim()).toBe('Three')
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(document.activeElement?.textContent?.trim()).toBe('One')
  })

  it('marks the checked radio item and opens onto it', async () => {
    mountMenu({ itemRole: 'menuitemradio', itemChecked: (entry: Item) => entry.id === 'two' })
    await openPanel()
    const rows = menuItems()
    expect(rows.map(row => row.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(document.activeElement?.textContent?.trim()).toBe('Two')
  })
})
