import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import SearchInput from './SearchInput.svelte'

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
  instance = mount(SearchInput, { target, props: { value: '', ariaLabel: 'Search items', ...props } })
  flushSync()
}

function input(): HTMLInputElement {
  const el = target.querySelector('input')
  if (!(el instanceof HTMLInputElement)) {
    throw new Error('search input not found')
  }
  return el
}

function clearButton(): HTMLButtonElement {
  const el = target.querySelector('button[aria-label="Clear"]')
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error('clear button not found')
  }
  return el
}

describe('SearchInput', () => {
  it('renders a search field with the shared default placeholder', () => {
    render()
    expect(input().type).toBe('search')
    expect(input().placeholder).toBe('Search...')
    expect(input().getAttribute('aria-label')).toBe('Search items')
  })

  it('forwards typing through the field', () => {
    const oninput = vi.fn()
    render({ oninput })
    const field = input()
    field.value = 'invoice'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(oninput).toHaveBeenCalledOnce()
    expect(input().value).toBe('invoice')
  })

  it('clears to empty and keeps focus in the field', () => {
    render({ value: 'invoice', clearable: true })
    clearButton().click()
    flushSync()
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
  })

  it('clears back to the supplied default value', () => {
    render({ value: 'draft', defaultValue: 'seed', clearable: true })
    clearButton().click()
    flushSync()
    expect(input().value).toBe('seed')
  })

  it('routes the clear to a caller handler when one is provided', () => {
    const onClear = vi.fn()
    render({ value: 'invoice', clearable: true, onClear })
    clearButton().click()
    flushSync()
    expect(onClear).toHaveBeenCalledOnce()
    expect(input().value).toBe('invoice')
  })

  it('hides the clear affordance while the value matches the default', () => {
    render({ value: 'seed', defaultValue: 'seed', clearable: true })
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('keeps the caller placeholder when one is supplied', () => {
    render({ placeholder: 'Find components' })
    expect(input().placeholder).toBe('Find components')
  })
})
