import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import Pagination from './Pagination.svelte'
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
    expect(openPageSizeOptions()).toEqual(['10', '20', '50', '100'])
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
    ])
  })
})
