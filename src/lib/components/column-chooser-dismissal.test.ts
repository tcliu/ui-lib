import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import ColumnChooser from './ColumnChooser.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null
let outside: HTMLButtonElement

beforeEach(() => {
  target = document.createElement('div')
  outside = document.createElement('button')
  outside.textContent = 'outside'
  document.body.append(target, outside)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
  outside.remove()
  vi.unstubAllGlobals()
})

function render(props: Record<string, unknown> = {}) {
  instance = mount(ColumnChooser, {
    target,
    props: {
      triggerLabel: 'Choose columns',
      resetAriaLabel: 'Reset columns',
      columns: [{ key: 'name', header: 'Name', checked: true }],
      onToggle: () => {},
      onReset: () => {},
      ...props,
    },
  })
  flushSync()
  return target.querySelector<HTMLButtonElement>('button[aria-label="Choose columns"]')!
}

function panel(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="group"][aria-label="Choose columns"]')
}

async function settle(): Promise<void> {
  flushSync()
  await Promise.resolve()
  flushSync()
}

describe('ColumnChooser dismissal', () => {
  it('closes on Escape from the trigger and restores trigger focus', async () => {
    const trigger = render()
    trigger.click()
    flushSync()
    expect(panel()).not.toBeNull()

    trigger.focus()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await settle()
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('focuses the first checkbox on keyboard open, toggles it, and closes on Tab out', async () => {
    const onToggle = vi.fn()
    const trigger = render({
      columns: [
        { key: 'name', header: 'Name', checked: true },
        { key: 'status', header: 'Status', checked: false },
      ],
      onToggle,
    })
    // Keyboard activation: Enter/Space on a focused button fires its click.
    trigger.focus()
    trigger.click()
    await settle()
    const portalled = panel()!
    expect(portalled.parentElement).toBe(document.body)
    const checkboxes = [...portalled.querySelectorAll<HTMLInputElement>('input')]
    expect(document.activeElement).toBe(checkboxes[0])

    // Toggling a checkbox from the keyboard fires the same click path.
    checkboxes[0]!.click()
    expect(onToggle).toHaveBeenCalledWith('name', false)

    // Tab past the last checkbox moves focus out to the next page control,
    // and focusout dismisses the panel.
    outside.focus()
    await settle()
    expect(panel()).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('restores trigger focus when Escape closes from inside the panel', async () => {
    const trigger = render()
    trigger.click()
    await settle()
    const checkbox = panel()!.querySelector<HTMLInputElement>('input')!
    expect(document.activeElement).toBe(checkbox)

    checkbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await settle()
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('stays open and keeps focus on a non-first checkbox clicked with the pointer', async () => {
    const onToggle = vi.fn()
    const trigger = render({
      columns: [
        { key: 'name', header: 'Name', checked: true },
        { key: 'status', header: 'Status', checked: false },
      ],
      onToggle,
    })
    trigger.click()
    await settle()
    const checkboxes = [...panel()!.querySelectorAll<HTMLInputElement>('input')]
    expect(document.activeElement).toBe(checkboxes[0])

    const second = checkboxes[1]!
    const pointerDown = new Event('pointerdown', { bubbles: true, cancelable: true })
    second.dispatchEvent(pointerDown)
    expect(pointerDown.defaultPrevented).toBe(false)
    // Simulate the browser's default focus move on the press, then the click
    // that toggles the checkbox.
    second.focus()
    second.click()
    await settle()
    expect(document.activeElement).toBe(second)
    expect(panel()).not.toBeNull()
    expect(onToggle).toHaveBeenCalledWith('status', true)
    // Clear the pointer latch for the next test without a full timer flush.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }))
  })
})
