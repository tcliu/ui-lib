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

  it('drops the bordered chrome for the embedded variant', () => {
    render({ variant: 'embedded' })
    expect(input().className).toContain('bg-transparent')
    expect(input().className).not.toContain('border-slate-700')
  })

  it('adds the fullWidth stretch without dropping wrapperClass', () => {
    render({ fullWidth: true, wrapperClass: 'sm:flex-1' })
    const wrapper = target.firstElementChild
    expect(wrapper?.className).toContain('sm:flex-1')
    expect(wrapper?.className).toContain('w-full')
    expect(wrapper?.className).toContain('min-w-0')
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

  it('hides the browser native search cancel glyph', () => {
    render()
    // WebKit paints its own cancel button on `type="search"`; the shared clear
    // cross must be the only one `clearable` shows.
    expect(input().className).toContain('[&::-webkit-search-cancel-button]:hidden')
    expect(input().className).toContain('[&::-webkit-search-decoration]:hidden')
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
