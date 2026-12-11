import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Checkbox from './Checkbox.svelte'

let outer: HTMLDivElement
let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  outer = document.createElement('div')
  target = document.createElement('div')
  outer.appendChild(target)
  document.body.appendChild(outer)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  outer.remove()
  vi.unstubAllGlobals()
})

function render(props: Record<string, unknown> = {}): void {
  instance = mount(Checkbox, { target, props: { checked: false, label: 'Agree', ...props } })
  flushSync()
}

function input(): HTMLInputElement {
  const el = target.querySelector('input[type=checkbox]')
  if (!(el instanceof HTMLInputElement)) {
    throw new Error('checkbox input not found')
  }
  return el
}

describe('Checkbox behavior', () => {
  it('renders a labelled checkbox whose accessible name falls back to the label', () => {
    render({ name: 'terms' })
    expect(input().getAttribute('aria-label')).toBe('Agree')
    expect(input().getAttribute('name')).toBe('terms')
    expect(target.textContent).toContain('Agree')
  })

  it('prefers an explicit ariaLabel over the visible label', () => {
    render({ ariaLabel: 'Accept the terms' })
    expect(input().getAttribute('aria-label')).toBe('Accept the terms')
  })

  it('toggles and reports the new checked state', () => {
    const onChange = vi.fn()
    render({ onChange })
    input().click()
    flushSync()
    expect(input().checked).toBe(true)
    expect(onChange).toHaveBeenCalledWith(true)
    input().click()
    flushSync()
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('reflects the indeterminate prop on the native input', async () => {
    render({ indeterminate: true })
    expect(input().indeterminate).toBe(true)
    await unmount(instance!)
    instance = null
    render({ indeterminate: false })
    expect(input().indeterminate).toBe(false)
  })

  it('does not report a change while disabled', () => {
    const onChange = vi.fn()
    render({ disabled: true, onChange })
    expect(input().disabled).toBe(true)
    input().click()
    flushSync()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops the click from reaching an ancestor by default', () => {
    const ancestorClick = vi.fn()
    outer.addEventListener('click', ancestorClick)
    render()
    input().click()
    flushSync()
    expect(ancestorClick).not.toHaveBeenCalled()
  })

  it('lets the click bubble when stopPropagation is off', () => {
    const ancestorClick = vi.fn()
    outer.addEventListener('click', ancestorClick)
    render({ stopPropagation: false })
    input().click()
    flushSync()
    expect(ancestorClick).toHaveBeenCalledOnce()
  })
})
