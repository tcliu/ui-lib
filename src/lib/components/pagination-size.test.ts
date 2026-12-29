import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import Pagination from './Pagination.svelte'
import PaginationHarness from './pagination.harness.svelte'
import type { PageSizeValue } from './pagination-options'
import { INPUT_LEADING } from './input-chrome'
import { SELECT_RATIOS } from './select-dropdown-styles'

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

describe('Pagination numeric size', () => {
  it('scales chrome continuously while the inner dropdown interpolates', () => {
    instance = mount(Pagination, {
      target,
      props: { total: 100, pageSize: 10, currentPage: 1, size: 14, onPageChange: () => {}, onPageSizeChange: () => {} },
    })
    flushSync()
    // Numeric sizes scale every metric by a constant ratio; the page line
    // derives from the select trigger's own font, so the block height tracks it.
    const nav = target.querySelector('nav')
    expect(nav?.getAttribute('style')).toContain(`--pg-font: ${14 * SELECT_RATIOS.font}px`)
    expect(nav?.getAttribute('style')).toContain(`--pg-line: ${14 * (SELECT_RATIOS.font * INPUT_LEADING)}px`)
    expect(nav?.getAttribute('style')).toContain(`--pg-pad-y: ${14 * SELECT_RATIOS.padY}px`)
    // The row gap and the page-size group's section gap scale too; 0.375× and
    // 0.4× of the 14px dimension resolve at this size.
    expect(nav?.getAttribute('style')).toContain('--pg-gap: 5.25px')
    expect(nav?.getAttribute('style')).toContain(`--pg-page-size-gap: ${14 * 0.4}px`)
    expect(nav?.className).toContain('gap-[var(--pg-gap)]')
    expect(
      [...target.querySelectorAll('div')].some(element =>
        element.classList.contains('ml-[var(--pg-page-size-gap)]'),
      ),
    ).toBe(true)
    // The block height matches the page-size dropdown trigger's box.
    expect(nav?.getAttribute('style')).toContain(
      '--pg-btn: calc(var(--pg-line) + 2 * var(--pg-pad-y) + 2px)',
    )
    const trigger = target.querySelector('[aria-label="Page size"]')
    expect(trigger?.getAttribute('style')).toContain(`--input-font: ${14 * SELECT_RATIOS.font}px`)
    // Both sides derive the line from that one font, so they cannot drift.
    expect(trigger?.getAttribute('style')).toContain(`--input-line: ${14 * (SELECT_RATIOS.font * INPUT_LEADING)}px`)
  })

  it('renders named sizes through the same var path', () => {
    instance = mount(Pagination, {
      target,
      props: { total: 100, pageSize: 10, currentPage: 1, size: 'sm', onPageChange: () => {}, onPageSizeChange: () => {} },
    })
    flushSync()
    const nav = target.querySelector('nav')
    expect(nav?.getAttribute('style')).toContain(`--pg-font: ${14 * SELECT_RATIOS.font}px`)
    // The inner dropdown resolves the sm dimension through the same var path.
    const trigger = target.querySelector('[aria-label="Page size"]')
    expect(trigger?.getAttribute('style')).toContain(`--input-font: ${14 * SELECT_RATIOS.font}px`)
  })

  it('forwards the font, padY, and radius overrides to the page-size trigger', () => {
    const size = 16
    const font = size * 0.5
    const padY = size * 0.25
    const radius = size * 0.5
    instance = mount(Pagination, {
      target,
      props: {
        total: 100,
        pageSize: 10,
        currentPage: 1,
        size,
        ratios: { font: 0.5, padY: 0.25, radius: 0.5 },
        onPageChange: () => {},
        onPageSizeChange: () => {},
      },
    })
    flushSync()
    const nav = target.querySelector('nav')
    const trigger = target.querySelector('[aria-label="Page size"]')
    const line = font * INPUT_LEADING
    expect(nav?.getAttribute('style')).toContain(`--pg-font: ${font}px`)
    expect(nav?.getAttribute('style')).toContain(`--pg-line: ${line}px`)
    expect(nav?.getAttribute('style')).toContain(`--pg-pad-y: ${padY}px`)
    expect(nav?.getAttribute('style')).toContain(`--pg-radius: ${radius}px`)
    // The select trigger keeps the same line, vertical padding, and corner as
    // the page blocks, so the shared `--pg-btn` height still tracks both.
    expect(trigger?.getAttribute('style')).toContain(`--input-font: ${font}px`)
    expect(trigger?.getAttribute('style')).toContain(`--input-line: ${line}px`)
    expect(trigger?.getAttribute('style')).toContain(`--input-pad-y: ${padY}px`)
    expect(trigger?.getAttribute('style')).toContain(`--input-radius: ${radius}px`)
  })
})

// Every page cell sizes itself in CSS: a page button from its own text (floored
// square by `min-w-[var(--pg-btn)]`), the active jump field from its value
// through `field-sizing`. No caller computes a width.
describe('Pagination page cells', () => {
  function mountPages(): void {
    instance = mount(Pagination, {
      target,
      props: { total: 200, pageSize: 10, currentPage: 3, onPageChange: () => {} },
    })
    flushSync()
  }

  function pageButton(label: string): HTMLButtonElement | undefined {
    return [...target.querySelectorAll('button')].find(
      button => button.textContent?.trim() === label && button.className.includes('min-w-[var(--pg-btn)]'),
    )
  }

  it('sizes every page cell in CSS, with no per-cell width computation', () => {
    mountPages()
    // A page button carries no inline width: one digit is floored square, two
    // digits widen it from its own text.
    expect(pageButton('1')?.getAttribute('style')).toBeNull()
    expect(pageButton('20')?.getAttribute('style')).toBeNull()
    // The active cell is the same box: the square floor plus the button's
    // padding, with `field-sizing` tracking its own value.
    const jump = target.querySelector('input')!
    // No inline width declaration; the `--input-*` metric vars are allowed.
    expect(jump.getAttribute('style') ?? '').not.toMatch(/(^|;)\s*width:/)
    expect(jump.className).toContain('min-w-[var(--pg-btn)]')
    expect(jump.className).toContain('px-[var(--pg-pad-x)]')
    expect(jump.className).toContain('[@supports(field-sizing:content)]:field-sizing-content')
  })
})

describe('Pagination page-size options', () => {
  function openPageSizeOptions(): string[] {
    target.querySelector('[aria-label="Page size"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()
    return [...document.querySelectorAll('[role=listbox] [role=option]')].map(
      element => element.textContent?.trim() ?? '',
    )
  }

  it('offers the default choices without the prop', () => {
    instance = mount(Pagination, {
      target,
      props: { total: 100, pageSize: 10, currentPage: 1, onPageChange: () => {}, onPageSizeChange: () => {} },
    })
    flushSync()
    expect(openPageSizeOptions()).toEqual(['10', '20', '50', '100', 'All'])
  })

  it('offers custom choices through pageSizeOptions', () => {
    instance = mount(Pagination, {
      target,
      props: {
        total: 100,
        pageSize: 5,
        currentPage: 1,
        pageSizeOptions: [5, 15, 30],
        onPageChange: () => {},
        onPageSizeChange: () => {},
      },
    })
    flushSync()
    expect(openPageSizeOptions()).toEqual(['5', '15', '30'])
  })

  it('offers All as the last option and reports the all selection', async () => {
    const onPageSizeChange = vi.fn()
    instance = mount(Pagination, {
      target,
      props: {
        total: 100,
        pageSize: 10,
        currentPage: 1,
        pageSizeOptions: [10, 20, 'all'],
        onPageChange: () => {},
        onPageSizeChange,
      },
    })
    flushSync()
    expect(openPageSizeOptions()).toEqual(['10', '20', 'All'])
    const option = [...document.querySelectorAll('[role=option]')].find(
      element => element.textContent?.trim() === 'All',
    )
    if (!(option instanceof HTMLElement)) {
      throw new Error('page-size option "All" not found')
    }
    option.click()
    flushSync()
    await tick()
    expect(onPageSizeChange).toHaveBeenCalledWith('all')
  })

  it('renders one page with the All label when pageSize is all', () => {
    const onPageSizeChange = vi.fn()
    instance = mount(Pagination, {
      target,
      props: {
        total: 100,
        pageSize: 'all',
        currentPage: 1,
        pageSizeOptions: [10, 20, 'all'],
        onPageChange: () => {},
        onPageSizeChange,
      },
    })
    flushSync()
    expect(target.querySelector('[aria-label="Page size"]')?.textContent).toContain('All')
    expect(target.querySelectorAll('input').length).toBe(1)
    expect(target.querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(true)
  })

  it('lets labels.all override the All choice in the trigger and options', () => {
    instance = mount(Pagination, {
      target,
      props: {
        total: 100,
        pageSize: 'all',
        currentPage: 1,
        labels: { all: 'Everything' },
        onPageChange: () => {},
        onPageSizeChange: () => {},
      },
    })
    flushSync()
    expect(target.querySelector('[aria-label="Page size"]')?.textContent).toContain('Everything')
    expect(openPageSizeOptions()).toEqual(['10', '20', '50', '100', 'Everything'])
  })
})

describe('Pagination page-size phone sheet', () => {
  it('presents the page-size picker as a titled listbox sheet on phones', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 39.999rem)',
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }))
    instance = mount(Pagination, {
      target,
      props: { total: 100, pageSize: 10, currentPage: 1, onPageChange: () => {}, onPageSizeChange: () => {} },
    })
    flushSync()
    await tick()
    target.querySelector('[aria-label="Page size"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy()
    expect(dialog?.textContent).toContain('Page size')
    // The sheet's scrolling panel is the listbox, with the same option rows.
    const listbox = dialog?.querySelector('[role="listbox"]')
    expect(listbox).not.toBeNull()
    expect([...(listbox?.querySelectorAll('[role="option"]') ?? [])].map(option => option.textContent?.trim())).toEqual([
      '10',
      '20',
      '50',
      '100',
      'All',
    ])
  })
})

interface PaginationHarnessApi {
  getState: () => { pageSize: PageSizeValue; currentPage: number }
  setPageSize: (size: PageSizeValue) => void
  setCurrentPage: (page: number) => void
}

function mountHarness(props: Record<string, unknown> = {}): PaginationHarnessApi {
  instance = mount(PaginationHarness, { target, props })
  flushSync()
  return instance as unknown as PaginationHarnessApi
}

describe('Pagination page-size transitions', () => {
  function nav(): HTMLElement {
    return target.querySelector('nav') as HTMLElement
  }

  function pageLabels(): string[] {
    return [...nav().querySelectorAll('button')]
      .filter(button => !button.hasAttribute('role'))
      .map(button => button.textContent?.trim() ?? '')
  }

  it('moves between numeric and all page sizes and recomputes total pages', () => {
    const api = mountHarness({ total: 100, initialPageSize: 10, initialCurrentPage: 3 })
    // Numeric: 10 pages, page 3 active, next enabled.
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(false)
    expect(nav().querySelector('input')?.value).toBe('3')

    // All: one page, currentPage reset to 1, All label, no further pages.
    api.setPageSize('all')
    flushSync()
    expect(api.getState()).toEqual({ pageSize: 'all', currentPage: 1 })
    expect(nav().querySelector('[aria-label="Page size"]')?.textContent).toContain('All')
    expect(nav().querySelector('input')?.value).toBe('1')
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(true)
    expect(pageLabels()).not.toContain('10')

    // Back to numeric: 100 / 20 = 5 pages, still on page 1, next enabled.
    api.setPageSize(20)
    flushSync()
    expect(api.getState()).toEqual({ pageSize: 20, currentPage: 1 })
    expect(nav().querySelector('[aria-label="Page size"]')?.textContent).toContain('20')
    expect(nav().querySelector('input')?.value).toBe('1')
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(false)
    expect(pageLabels()).toContain('5')
  })

  it('starts on all and switches back to a numeric size', () => {
    const api = mountHarness({ total: 50, initialPageSize: 'all', initialCurrentPage: 1 })
    expect(api.getState()).toEqual({ pageSize: 'all', currentPage: 1 })
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(true)
    expect(pageLabels()).not.toContain('5')

    api.setPageSize(10)
    flushSync()
    expect(api.getState()).toEqual({ pageSize: 10, currentPage: 1 })
    expect(nav().querySelector('[aria-label="Page size"]')?.textContent).toContain('10')
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(false)
    expect(pageLabels()).toContain('5')
  })

  it('floors total pages at one when total is zero', () => {
    mountHarness({ total: 0, initialPageSize: 'all', initialCurrentPage: 1 })
    expect(nav().querySelector('input')?.value).toBe('1')
    expect(nav().querySelector('[aria-label="Next page"]')?.hasAttribute('disabled')).toBe(true)
    expect(nav().querySelector('[aria-label="Previous page"]')?.hasAttribute('disabled')).toBe(true)
  })
})
