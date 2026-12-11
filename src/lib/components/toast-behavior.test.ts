import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Toast from './Toast.svelte'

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
  // The toast portals to body; drop any status node left behind.
  document.body.querySelectorAll('[role="status"]').forEach(el => el.remove())
  vi.unstubAllGlobals()
})

function render(props: Record<string, unknown> = {}): void {
  instance = mount(Toast, { target, props: { message: 'Saved', closeLabel: 'Close', onClose: () => {}, ...props } })
  flushSync()
}

function button(name: string): HTMLButtonElement {
  const el = [...document.body.querySelectorAll('[role="status"] button')].find(
    candidate => candidate.getAttribute('aria-label') === name || candidate.textContent?.trim() === name,
  )
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error(`toast button "${name}" not found`)
  }
  return el
}

describe('Toast behavior', () => {
  it('closes from its dismiss button', () => {
    const onClose = vi.fn()
    render({ onClose })
    button('Close').click()
    flushSync()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('renders no action unless one is supplied', () => {
    render()
    expect(document.body.querySelector('[role="status"] button[aria-label="Undo"]')).toBeNull()
  })

  it('renders the action and runs its handler without closing', () => {
    const onClose = vi.fn()
    const onClick = vi.fn()
    render({ action: { label: 'Undo', onClick }, onClose })
    const action = button('Undo')
    expect(action.textContent?.trim()).toBe('Undo')
    action.click()
    flushSync()
    expect(onClick).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('dismisses on Escape', () => {
    const onClose = vi.fn()
    render({ onClose })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('leaves Escape to a dialog that already consumed it', () => {
    const onClose = vi.fn()
    render({ onClose })
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    escape.preventDefault()
    window.dispatchEvent(escape)
    flushSync()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const onClose = vi.fn()
    render({ onClose })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(onClose).not.toHaveBeenCalled()
  })
})
