import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import Pagination from './Pagination.svelte'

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

function render(props: Record<string, unknown> = {}): HTMLElement {
  instance = mount(Pagination, {
    target,
    props: {
      total: 100,
      pageSize: 10,
      currentPage: 3,
      onPageChange: () => {},
      onPageSizeChange: () => {},
      ...props,
    },
  })
  flushSync()
  return target.querySelector('nav') as HTMLElement
}

function pageButton(nav: HTMLElement, label: string): HTMLButtonElement {
  const el = [...nav.querySelectorAll('button')].find(button => button.textContent?.trim() === label)
  if (!(el instanceof HTMLButtonElement)) {
    throw new Error(`page button "${label}" not found`)
  }
  return el
}

function jumpInput(nav: HTMLElement): HTMLInputElement {
  const el = nav.querySelector('input[aria-label="Current page"]')
  if (!(el instanceof HTMLInputElement)) {
    throw new Error('page jump input not found')
  }
  return el
}

function typeJump(input: HTMLInputElement, value: string): void {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function pressKey(input: HTMLInputElement, key: string): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  flushSync()
}

describe('Pagination navigation', () => {
  it('navigates from a page block', () => {
    const onPageChange = vi.fn()
    const nav = render({ onPageChange })
    pageButton(nav, '4').click()
    flushSync()
    expect(onPageChange).toHaveBeenCalledWith(4)
  })

  it('navigates from the previous and next buttons', () => {
    const onPageChange = vi.fn()
    const nav = render({ onPageChange })
    ;(nav.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click()
    flushSync()
    expect(onPageChange).toHaveBeenLastCalledWith(4)
    ;(nav.querySelector('[aria-label="Previous page"]') as HTMLButtonElement).click()
    flushSync()
    expect(onPageChange).toHaveBeenLastCalledWith(2)
  })

  it('disables each direction at its boundary', async () => {
    const nav = render({ currentPage: 1 })
    expect((nav.querySelector('[aria-label="Previous page"]') as HTMLButtonElement).disabled).toBe(true)
    expect((nav.querySelector('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(false)

    await unmount(instance!)
    instance = null
    const last = render({ currentPage: 10 })
    expect((last.querySelector('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(true)
    expect((last.querySelector('[aria-label="Previous page"]') as HTMLButtonElement).disabled).toBe(false)
  })

  it('commits a typed page on Enter', () => {
    const onPageChange = vi.fn()
    const nav = render({ onPageChange })
    const input = jumpInput(nav)
    expect(input.value).toBe('3')
    typeJump(input, '7')
    pressKey(jumpInput(nav), 'Enter')
    expect(onPageChange).toHaveBeenCalledWith(7)
  })

  it('clamps a typed page into range', () => {
    const onPageChange = vi.fn()
    const nav = render({ onPageChange })
    typeJump(jumpInput(nav), '999')
    pressKey(jumpInput(nav), 'Enter')
    expect(onPageChange).toHaveBeenLastCalledWith(10)

    typeJump(jumpInput(nav), '0')
    pressKey(jumpInput(nav), 'Enter')
    expect(onPageChange).toHaveBeenLastCalledWith(1)
  })

  it('gives the editable jump field a neutral resting border and a cyan focus-visible border', () => {
    const nav = render()
    const classes = jumpInput(nav).className.split(/\s+/)
    expect(classes).toContain('border-slate-700')
    expect(classes).not.toContain('border-cyan-500')
    expect(classes).not.toContain('hover:border-cyan-500')
    expect(classes).toContain('hover:border-slate-600')
    expect(classes).toContain('focus-visible:border-cyan-500')
    expect(classes).toContain('bg-slate-950')
    expect(classes).not.toContain('bg-transparent')
  })

  it('disables transitions under reduced motion on every page control', () => {
    const nav = render()
    for (const control of [
      pageButton(nav, '4'),
      nav.querySelector('[aria-label="Previous page"]') as HTMLButtonElement,
      nav.querySelector('[aria-label="Next page"]') as HTMLButtonElement,
      jumpInput(nav),
    ]) {
      const classes = control.className.split(/\s+/)
      expect(classes).toContain('transition')
      expect(classes).toContain('motion-reduce:transition-none')
    }
  })

  it('keeps page controls hover styling distinct from keyboard focus', () => {
    const nav = render()
    for (const control of [
      pageButton(nav, '4'),
      nav.querySelector('[aria-label="Previous page"]') as HTMLButtonElement,
    ]) {
      const classes = control.className.split(/\s+/)
      expect(classes).not.toContain('hover:border-cyan-500')
      expect(classes).toContain('hover:border-slate-600')
      expect(classes).toContain('focus-visible:border-cyan-500')
    }
    const pageSize = nav.querySelector('[aria-label="Page size"]') as HTMLButtonElement
    const pageSizeClasses = pageSize.className.split(/\s+/)
    expect(pageSizeClasses).not.toContain('hover:border-cyan-500')
    expect(pageSizeClasses).toContain('hover:border-slate-600')
    expect(pageSizeClasses).toContain('focus:border-cyan-500')
  })

  it('reverts an unparseable jump and Escape restores the current page', () => {
    const onPageChange = vi.fn()
    const nav = render({ onPageChange })
    typeJump(jumpInput(nav), 'abc')
    pressKey(jumpInput(nav), 'Enter')
    expect(onPageChange).not.toHaveBeenCalled()
    expect(jumpInput(nav).value).toBe('3')

    typeJump(jumpInput(nav), '6')
    pressKey(jumpInput(nav), 'Escape')
    expect(jumpInput(nav).value).toBe('3')
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('elides the middle of a long run and reaches the last page', () => {
    const onPageChange = vi.fn()
    const nav = render({ total: 200, currentPage: 3, onPageChange })
    expect(nav.textContent).toContain('…')
    // The page-size trigger also reads "10"; only a page block is out of range.
    const pageBlocks = [...nav.querySelectorAll('button')].filter(button => !button.hasAttribute('role'))
    expect(pageBlocks.some(button => button.textContent?.trim() === '10')).toBe(false)
    pageButton(nav, '20').click()
    flushSync()
    expect(onPageChange).toHaveBeenCalledWith(20)
  })

  it('offers the first page when the window starts late', () => {
    const onPageChange = vi.fn()
    const nav = render({ total: 200, currentPage: 15, onPageChange })
    pageButton(nav, '1').click()
    flushSync()
    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('reports a page-size change from the selector', async () => {
    const onPageSizeChange = vi.fn()
    const nav = render({ onPageSizeChange })
    ;(nav.querySelector('[aria-label="Page size"]') as HTMLButtonElement).click()
    flushSync()
    const option = [...document.querySelectorAll('[role=option]')].find(el => el.textContent?.trim() === '20')
    if (!(option instanceof HTMLElement)) {
      throw new Error('page-size option "20" not found')
    }
    option.click()
    flushSync()
    await tick()
    expect(onPageSizeChange).toHaveBeenCalledWith(20)
  })

  it('keeps compact navigation working without the page-size selector', () => {
    const onPageChange = vi.fn()
    const nav = render({ variant: 'compact', onPageChange })
    expect(nav.textContent).toContain('Page 3 of 10')
    expect(nav.querySelector('[aria-label="Page size"]')).toBeNull()
    ;(nav.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click()
    flushSync()
    expect(onPageChange).toHaveBeenCalledWith(4)
  })
})
