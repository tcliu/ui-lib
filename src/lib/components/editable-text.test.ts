import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import EditableText from './EditableText.svelte'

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

// Double-clicking the display text opens the edit field.
function enterEditMode(onChange: (text: string) => void | boolean = () => {}): HTMLInputElement {
  instance = mount(EditableText, { target, props: { text: 'hi', onChange } })
  flushSync()
  const display = target.querySelector('button')
  if (!(display instanceof HTMLButtonElement)) throw new Error('display button not found')
  display.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  flushSync()
  const input = target.querySelector('input')
  if (!(input instanceof HTMLInputElement)) throw new Error('edit field not found')
  return input
}

function type(value: string): void {
  const input = target.querySelector('input')
  if (!(input instanceof HTMLInputElement)) throw new Error('edit field not found')
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function press(key: string): void {
  target.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  flushSync()
}

describe('EditableText edit field', () => {
  it('rides TextInput and keeps its own chrome', () => {
    const input = enterEditMode()
    // The shared metrics still drive the field's font and padding.
    expect(input.className).toContain('var(--input-font)')
    // The field keeps EditableText's own skin — an outline ring standing in
    // for the text — rather than the shared border.
    expect(input.className).toContain('outline-slate-700')
    expect(input.className).not.toContain('border-slate-700')
  })

  it('keeps the escape-capture marker so an open dialog can claim the key', () => {
    const input = enterEditMode()
    expect(input.getAttribute('data-escape-capture')).not.toBeNull()
  })

  it('closes on an unchanged commit instead of treating it as a rejection', () => {
    const onChange = vi.fn(() => false)
    enterEditMode(onChange)
    press('Enter')

    expect(onChange).not.toHaveBeenCalled()
    expect(target.querySelector('input')).toBeNull()
    expect(target.querySelector('button')!.textContent).toContain('hi')
  })

  it('trims the committed text', () => {
    const onChange = vi.fn(() => true)
    enterEditMode(onChange)
    type('  next  ')
    press('Enter')

    expect(onChange).toHaveBeenCalledWith('next')
    expect(target.querySelector('input')).toBeNull()
  })

  it('cancels with Escape without committing', () => {
    const onChange = vi.fn(() => true)
    enterEditMode(onChange)
    type('next')
    press('Escape')

    expect(onChange).not.toHaveBeenCalled()
    expect(target.querySelector('input')).toBeNull()
    expect(target.querySelector('button')!.textContent).toContain('hi')
  })

  it('keeps editing and restores the previous text when onChange rejects', () => {
    const onChange = vi.fn(() => false)
    enterEditMode(onChange)
    type('next')
    press('Enter')

    expect(onChange).toHaveBeenCalledWith('next')
    const input = target.querySelector('input')
    expect(input).toBeInstanceOf(HTMLInputElement)
    expect((input as HTMLInputElement).value).toBe('hi')
  })
})
