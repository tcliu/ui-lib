import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import BaseDialog from './BaseDialog.svelte'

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

function open(props: Record<string, unknown> = {}) {
  instance = mount(BaseDialog, {
    target,
    props: { onCancel: () => {}, ...props },
  })
  flushSync()
  return document.querySelector('[role="dialog"]') as HTMLElement
}

describe('BaseDialog accessible name', () => {
  it('labels the dialog from its title', () => {
    const dialog = open({ title: 'Edit item' })
    const labelledBy = dialog.getAttribute('aria-labelledby')
    expect(labelledBy).toBeTruthy()
    // The id must resolve to the heading that carries the title text: a
    // non-empty attribute pointing at nothing still names no dialog.
    expect(dialog.ownerDocument.getElementById(labelledBy ?? '')?.textContent?.trim()).toBe('Edit item')
    expect(dialog.hasAttribute('aria-label')).toBe(false)
  })

  it('falls back to a generic name when neither title nor header is set', () => {
    const dialog = open()
    expect(dialog.hasAttribute('aria-labelledby')).toBe(false)
    expect(dialog.getAttribute('aria-label')).toBe('Dialog')
  })

  it('prefers a caller ariaLabel over the generic fallback', () => {
    const dialog = open({ ariaLabel: 'Settings' })
    expect(dialog.getAttribute('aria-label')).toBe('Settings')
  })
})

describe('BaseDialog title id', () => {
  it('never reuses a title id across mounts', async () => {
    const first = open({ title: 'First' }).getAttribute('aria-labelledby')
    await unmount(instance!)
    instance = null
    flushSync()
    const second = open({ title: 'Second' }).getAttribute('aria-labelledby')
    expect(second).toBeTruthy()
    expect(second).not.toBe(first)
  })
})

describe('BaseDialog dismissDisabled', () => {
  it('blocks Escape dismissal while disabled', () => {
    const onCancel = vi.fn()
    open({ title: 'Working', onCancel, dismissDisabled: true })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('allows Escape dismissal when enabled', () => {
    const onCancel = vi.fn()
    open({ title: 'Working', onCancel })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('disables the close control while dismissDisabled', () => {
    const onCancel = vi.fn()
    const dialog = open({ title: 'Working', onCancel, dismissDisabled: true })
    const close = [...dialog.querySelectorAll('button')].find(
      button => button.getAttribute('aria-label') === 'Close dialog',
    )
    expect(close?.disabled).toBe(true)
    close?.click()
    flushSync()
    expect(onCancel).not.toHaveBeenCalled()
  })
})

describe('BaseDialog close control', () => {
  function closeButton(dialog: HTMLElement): HTMLButtonElement | undefined {
    return [...dialog.querySelectorAll('button')].find(
      button => button.getAttribute('aria-label') === 'Close dialog',
    )
  }

  it('dismisses the dialog when clicked', () => {
    const onCancel = vi.fn()
    const dialog = open({ title: 'Edit item', onCancel })
    closeButton(dialog)?.click()
    flushSync()
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
