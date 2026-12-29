import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import DateInput from './DateInput.svelte'
import DateRange from './DateRange.svelte'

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

function openPanel(): HTMLElement {
  flushSync()
  const trigger = target.querySelector('button') as HTMLButtonElement
  trigger.click()
  flushSync()
  return document.querySelector('[role="dialog"]') as HTMLElement
}

function openDateInput(theme: Record<string, string> = {}) {
  instance = mount(DateInput, {
    target,
    props: { value: '', onChange: () => {}, theme },
  })
  return openPanel()
}

// `DateRange` renders two fields, so opening the first field's panel covers the
// themed pair: the theme reaches every field's panel.
function openDateRange(theme: Record<string, string> = {}) {
  instance = mount(DateRange, {
    target,
    props: { from: '', to: '', onFrom: () => {}, onTo: () => {}, theme },
  })
  return openPanel()
}

function byLabel(label: string): HTMLElement {
  const element = document.querySelector(`[aria-label="${label}"]`)
  if (!(element instanceof HTMLElement)) throw new Error(`no element labelled ${label}`)
  return element
}

function expectDefaultPalette(panel: HTMLElement) {
  expect(byLabel('Previous month').className).toContain('text-slate-400')
  expect(panel.querySelector('[role="columnheader"]')?.className).toContain('text-slate-500')
  expect(panel.querySelector('button[aria-current="date"]')?.className).toContain('text-cyan-300')
}

function expectThemeOverrides(panel: HTMLElement, summaryText: string) {
  const prev = byLabel('Previous month')
  expect(prev.className).toContain('text-fuchsia-400')
  expect(prev.className).not.toContain('text-slate-400')

  const columnHeader = panel.querySelector('[role="columnheader"]') as HTMLElement
  expect(columnHeader.className).toContain('text-fuchsia-400')

  const today = panel.querySelector('button[aria-current="date"]') as HTMLElement
  expect(today.className).toContain('text-fuchsia-400')

  const clear = panel.querySelector('button[aria-label="Clear date"]') as HTMLElement
  // The clear affordance is an icon-only Button now, so the per-part color
  // reaches the summary text and not the button's own ghost palette.
  expect(clear.className).not.toContain('text-fuchsia-400')
  const summary = [...panel.querySelectorAll('span')].find(
    span => span.textContent?.trim() === summaryText,
  )
  expect(summary?.className).toContain('text-fuchsia-400')
}

const theme = {
  navButton: 'text-fuchsia-400',
  columnHeader: 'text-fuchsia-400',
  today: 'text-fuchsia-400',
  metaText: 'text-fuchsia-400',
}

describe('DateInput theme', () => {
  it('leaves every part on its default palette without a theme', () => {
    expectDefaultPalette(openDateInput())
  })

  it('applies each theme override and drops the default for that part', () => {
    expectThemeOverrides(openDateInput(theme), 'Select date')
  })
})

describe('DateRange theme', () => {
  it('leaves every part on its default palette without a theme', () => {
    expectDefaultPalette(openDateRange())
  })

  it('applies each theme override and drops the default for that part', () => {
    expectThemeOverrides(openDateRange(theme), 'From')
  })
})
