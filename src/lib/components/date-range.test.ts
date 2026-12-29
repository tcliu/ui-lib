import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import DateRange from './DateRange.svelte'
import RangeHarness from './date-range.harness.svelte'
import RangeTimeHarness from './date-range-time.harness.svelte'
import { todayIso } from './date-input-core'
import { DATE_RANGE_RATIOS, PICKER_RATIOS } from './date-input-metrics'
import { NUMBER_RANGE_RATIOS } from './NumberRange.svelte'
import { dayOrdinal, refitDateWindow } from './date-range-core'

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

function openTrigger(): void {
  // A field renders exactly one button while its panel is closed: its calendar
  // affordance (the first field's, in a range pair).
  const trigger = target.querySelector('button') as HTMLButtonElement
  trigger.click()
  flushSync()
}

function field(index = 0): HTMLInputElement {
  const input = target.querySelectorAll('input')[index]
  if (!(input instanceof HTMLInputElement)) throw new Error(`no field ${index}`)
  return input
}

function dayButton(label: string): HTMLButtonElement {
  const button = [...document.querySelectorAll('button')].find(node => node.textContent?.trim() === label)
  if (!(button instanceof HTMLButtonElement)) throw new Error(`no day button ${label}`)
  return button
}

describe('DateRange range', () => {
  const rangeProps = { from: '', to: '', onFrom: () => {}, onTo: () => {} }

  it('renders one editable field per range end, each self-labelled', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', to: '2026-09-19' },
    })
    flushSync()
    expect(field(0).value).toBe('2026-09-01')
    expect(field(1).value).toBe('2026-09-19')
    expect(field(0).getAttribute('aria-label')).toBe('From: 2026-09-01')
    expect(field(1).getAttribute('aria-label')).toBe('To: 2026-09-19')
  })

  it('applies the format pattern to both range ends', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', to: '2026-09-19', format: 'D MMM' },
    })
    flushSync()
    expect(field(0).value).toBe('1 Sep')
    expect(field(1).value).toBe('19 Sep')
  })

  it('carries the shared calendar metrics on the root', () => {
    instance = mount(DateRange, { target, props: rangeProps })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    expect(root.getAttribute('style')).toContain(`--pick-font: ${16 * PICKER_RATIOS.font}px`)
  })

  it('picks each end in its own panel', () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    openTrigger()
    dayButton('10').click()
    flushSync()
    // The filled end hands the focus over, so the empty end's own panel is the
    // one open now: the pick lands in that end.
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.textContent).toContain('To')
    dayButton('20').click()
    flushSync()
    const [year, month] = todayIso().split('-')
    expect(target.querySelector('[data-range]')?.textContent).toBe(`${year}-${month}-10 – ${year}-${month}-20`)
  })

  it('hands the focus and the calendar to the empty end when the other one is filled', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const input = field(0)
    input.value = '2026-09-10'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    // The focus hand-off lands after the flush.
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-10 – ')
    expect(document.activeElement).toBe(field(1))
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.textContent).toContain('To')
  })

  it('hands the focus back to the empty start when the end is filled', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const input = field(1)
    input.value = '2026-09-19'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe(' – 2026-09-19')
    expect(document.activeElement).toBe(field(0))
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.textContent).toContain('From')
  })

  it('keeps the focus in the filled end once the pair is complete', async () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', to: '2026-09-19' },
    })
    flushSync()
    const input = field(0)
    input.focus()
    input.value = '2026-09-05'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    // The other end already holds a value, so nothing hands the focus over.
    expect(document.activeElement).toBe(field(0))
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps the panel and the focus in a time field when a day is picked', () => {
    instance = mount(RangeTimeHarness, { target, props: {} })
    flushSync()
    openTrigger()
    // The start is filled while the end is empty, yet a time field keeps the
    // panel open after a pick, so nothing hands the focus to the other end.
    dayButton('10').click()
    flushSync()
    const [year, month] = todayIso().split('-')
    expect(target.querySelector('[data-range]')?.textContent).toBe(`${year}-${month}-10T00:00:00 – `)
    expect(field(0).value).toBe(`${year}-${month}-10 00:00:00`)
    // The start's own panel stays open and the end takes no focus.
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(field(1).value).toBe('')
    expect(document.activeElement).not.toBe(field(1))
  })

  it('highlights the days between the two ends', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', to: '2026-09-19', highlightRange: true },
    })
    flushSync()
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    const day = (label: string) =>
      [...panel.querySelectorAll('button[aria-label]')].find(node => node.textContent?.trim() === label)
    // The ends read as the selected days, the days between them as one span.
    expect(day('1')?.className).toContain('text-onaccent')
    expect(day('19')?.className).toContain('text-onaccent')
    expect(day('10')?.className).toContain('bg-cyan-500/15')
    expect(day('2')?.className).toContain('bg-cyan-500/15')
    // The span carries a shape cue beside the tint, so it is not color alone.
    expect(day('10')?.className).toContain('underline')
    // AT reads the whole span as selected cells, not just the field's own day.
    const cell = (label: string) => day(label)?.closest('[role="gridcell"]')
    expect(cell('1')?.getAttribute('aria-selected')).toBe('true')
    expect(cell('10')?.getAttribute('aria-selected')).toBe('true')
    expect(cell('19')?.getAttribute('aria-selected')).toBe('true')
    expect(panel.querySelector('[role="grid"]')?.getAttribute('aria-multiselectable')).toBe('true')
    // A day outside the span keeps the plain day color.
    expect(day('25')?.className).not.toContain('bg-cyan-500')
    expect(cell('25')?.getAttribute('aria-selected')).toBe('false')
  })

  it('orders the highlight span for an inverted external pair', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-19', to: '2026-09-01', highlightRange: true },
    })
    flushSync()
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    const day = (label: string) =>
      [...panel.querySelectorAll('button[aria-label]')].find(node => node.textContent?.trim() === label)
    expect(day('1')?.className).toContain('text-onaccent')
    expect(day('10')?.className).toContain('bg-cyan-500/15')
    expect(day('19')?.className).toContain('text-onaccent')
  })

  it('leaves the days plain until the range highlight is on', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', to: '2026-09-19' },
    })
    flushSync()
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    const day = (label: string) =>
      [...panel.querySelectorAll('button[aria-label]')].find(node => node.textContent?.trim() === label)
    expect(day('10')?.className).not.toContain('bg-cyan-500')
    // The other end's day reads as a plain day, not as a selected one.
    expect(day('19')?.className).not.toContain('text-onaccent')
    // Without a highlight there is no span to announce.
    expect(panel.querySelector('[role="grid"]')?.hasAttribute('aria-multiselectable')).toBe(false)
  })

  it('does not announce a highlight span while only one end is set', () => {
    instance = mount(DateRange, {
      target,
      props: { ...rangeProps, from: '2026-09-01', highlightRange: true },
    })
    flushSync()
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.querySelector('[role="grid"]')?.hasAttribute('aria-multiselectable')).toBe(false)
    const cell = [...panel.querySelectorAll('[role="gridcell"]')].find(
      node => node.textContent?.trim() === '10',
    )
    expect(cell?.getAttribute('aria-selected')).toBe('false')
  })

  it('swaps the two days when the end commits one before the start', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const start = field(0)
    start.value = '2026-09-19'
    start.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))

    // An end committed before the start becomes the start, and the old start
    // becomes the end: the pair keeps its days in order.
    const end = field(1)
    end.value = '2026-09-01'
    end.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    end.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-01 – 2026-09-19')
    expect(field(0).value).toBe('2026-09-01')
    expect(field(1).value).toBe('2026-09-19')
  })

  it('swaps the two days when the start commits one after the end', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const end = field(1)
    end.value = '2026-09-10'
    end.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    end.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))

    const start = field(0)
    start.value = '2026-09-25'
    start.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-10 – 2026-09-25')
  })

  it('swaps the two days when a pick lands before the start', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const start = field(0)
    start.value = '2026-09-19'
    start.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    // The end's own calendar is open on the start's month; a pick before the
    // start becomes the start, and the old start becomes the end.
    dayButton('5').click()
    flushSync()
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-05 – 2026-09-19')
  })

  it('keeps a commit that already sits in order', async () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    const start = field(0)
    start.value = '2026-09-01'
    start.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))

    const end = field(1)
    end.value = '2026-09-19'
    end.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    end.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-01 – 2026-09-19')
  })

  it('keeps a date-time range valid when the ends swap', async () => {
    instance = mount(RangeTimeHarness, {
      target,
      props: { from: '2026-09-05T00:00:00', to: '2026-09-05T00:00:00' },
    })
    flushSync()
    // The end's own panel, with the time row.
    const buttons = [...target.querySelectorAll('button')]
    buttons[1]!.click()
    flushSync()
    const hour = document.querySelector('input[aria-label="Hour"]') as HTMLInputElement
    hour.focus()
    // Stepping the hour below midnight rolls the date back a day, so the end
    // lands before the start.
    hour.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    // The two instants exchange, so both values stay date-times the fields can
    // read (a bare day would read as unset).
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-04T23:00:00 – 2026-09-05T00:00:00')
    expect(field(0).value).toBe('2026-09-04 23:00:00')
    expect(field(1).value).toBe('2026-09-05 00:00:00')
  })

  it('swaps the ends when a clock steps past the other end', async () => {
    instance = mount(RangeTimeHarness, {
      target,
      props: { from: '2026-10-14T00:00:00', to: '2026-10-14T00:05:00' },
    })
    flushSync()
    // The start's own panel, with the time row.
    const buttons = [...target.querySelectorAll('button')]
    buttons[0]!.click()
    flushSync()
    const hour = document.querySelector('input[aria-label="Hour"]') as HTMLInputElement
    hour.focus()
    // The start's hour steps past the end's clock, so the two ends exchange.
    hour.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-10-14T00:05:00 – 2026-10-14T01:00:00')
    expect(field(0).value).toBe('2026-10-14 00:05:00')
    expect(field(1).value).toBe('2026-10-14 01:00:00')
  })

  it('keeps a time adjustment in order when it stays inside the other end', async () => {
    instance = mount(RangeTimeHarness, {
      target,
      props: { from: '2026-09-05T10:00:00', to: '2026-09-05T10:00:00' },
    })
    flushSync()
    const buttons = [...target.querySelectorAll('button')]
    buttons[1]!.click()
    flushSync()
    const hour = document.querySelector('input[aria-label="Hour"]') as HTMLInputElement
    hour.focus()
    // The hour steps down within the same day, so the end lands before the
    // start: the two instants exchange and the pair stays in order.
    hour.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    flushSync()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(target.querySelector('[data-range]')?.textContent).toBe('2026-09-05T09:00:00 – 2026-09-05T10:00:00')
  })

  it('checks a range and a time coexist as two date-time fields', () => {
    instance = mount(DateRange, {
      target,
      props: {
        ...rangeProps,
        time: true,
        from: '2026-09-01T08:30:00',
        to: '2026-09-19T17:00:00',
      },
    })
    flushSync()
    expect(field(0).value).toBe('2026-09-01 08:30:00')
    expect(field(1).value).toBe('2026-09-19 17:00:00')
    expect(field(0).getAttribute('aria-label')).toBe('From: 2026-09-01 08:30:00')
    // Each panel carries its own time row, down to the second.
    openTrigger()
    expect((document.querySelector('input[aria-label="Hour"]') as HTMLInputElement).value).toBe('08')
    expect((document.querySelector('input[aria-label="Minute"]') as HTMLInputElement).value).toBe('30')
    expect((document.querySelector('input[aria-label="Second"]') as HTMLInputElement).value).toBe('00')
  })

  it('moves the roving focus with the arrow keys', () => {
    instance = mount(RangeHarness, { target, props: {} })
    flushSync()
    openTrigger()
    const focusable = document.querySelector('button[tabindex="0"]') as HTMLButtonElement
    const start = focusable.getAttribute('aria-label')
    focusable.focus()
    focusable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    const moved = document.querySelector('button[tabindex="0"]') as HTMLButtonElement
    expect(moved.getAttribute('aria-label')).not.toBe(start)
  })
})

describe('DateRange clearable', () => {
  it('renders a clear cross after the fields row and resets both ends', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        clearable: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    expect(root.getAttribute('style')).toMatch(/--clear-box:/)
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    expect(clear).toBeTruthy()
    const clearRow = clear.parentElement!
    expect(clearRow.contains(field(0))).toBe(true)
    expect(clearRow.contains(field(1))).toBe(true)
    clear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(field(0).value).toBe('')
    expect(field(1).value).toBe('')
    expect(document.activeElement).toBe(field(0))
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('resets to defaultValue and hides the cross while at it', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        defaultValue: { from: '2026-09-01', to: '2026-09-30' },
        clearable: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    clear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-01')
    expect(onTo).toHaveBeenLastCalledWith('2026-09-30')
    expect(field(0).value).toBe('2026-09-01')
    expect(field(1).value).toBe('2026-09-30')
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('hides the cross while the bounds already match defaultValue', () => {
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-01',
        to: '2026-09-30',
        defaultValue: { from: '2026-09-01', to: '2026-09-30' },
        clearable: true,
      },
    })
    flushSync()
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('delegates clearing to onClear and honors clearLabel', () => {
    const onClear = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        clearable: true,
        clearLabel: 'Reset range',
        onClear,
      },
    })
    flushSync()
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Reset range"]')!
    expect(clear).toBeTruthy()
    clear.click()
    flushSync()
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(field(0).value).toBe('2026-09-10')
    expect(field(1).value).toBe('2026-09-20')
    expect(document.activeElement).toBe(field(0))
  })

  it('routes a panel footer clear through the range default baseline', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        defaultValue: { from: '2026-09-01', to: '2026-09-30' },
        clearable: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    openTrigger()
    const footerClear = document.querySelector<HTMLButtonElement>('button[aria-label="Clear date"]')!
    expect(footerClear).toBeTruthy()
    footerClear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-01')
    expect(onTo).toHaveBeenLastCalledWith('2026-09-30')
    expect(field(0).value).toBe('2026-09-01')
    expect(field(1).value).toBe('2026-09-30')
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
    expect(document.activeElement).toBe(field(0))
  })

  it('routes a panel footer clear through the range onClear handler', () => {
    const onClear = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        clearable: true,
        onClear,
      },
    })
    flushSync()
    openTrigger()
    document.querySelector<HTMLButtonElement>('button[aria-label="Clear date"]')!.click()
    flushSync()
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(field(0).value).toBe('2026-09-10')
    expect(field(1).value).toBe('2026-09-20')
    expect(document.activeElement).toBe(field(0))
  })

  it('treats a defaultValue that does not parse under the value format as unset', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        defaultValue: { from: '2026-02-31', to: 'not-a-date' },
        clearable: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    expect(clear).toBeTruthy()
    clear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(field(0).value).toBe('')
    expect(field(1).value).toBe('')
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('clears an uncommitted draft on an end whose value already matches the default', () => {
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-01',
        to: '2026-09-20',
        defaultValue: { from: '2026-09-01', to: '2026-09-30' },
        clearable: true,
      },
    })
    flushSync()
    const start = field(0)
    start.value = '2026-09-05'
    start.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    clear.click()
    flushSync()
    expect(field(0).value).toBe('2026-09-01')
    expect(field(1).value).toBe('2026-09-30')
  })

  it('reserves the clear slot beside the slider row too', () => {
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        slider: true,
        clearable: true,
      },
    })
    flushSync()
    const clear = target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    const clearRow = clear.parentElement!
    expect(clearRow.contains(field(0))).toBe(true)
    expect(clearRow.contains(target.querySelector('[role="slider"]')!)).toBe(false)
    const spacer = [...target.querySelectorAll<HTMLElement>('span[aria-hidden="true"]')].find(
      node =>
        node.className.includes('h-[var(--clear-box)]') &&
        node.className.includes('w-[var(--clear-box)]'),
    )
    expect(spacer).toBeTruthy()
    const sliderRow = spacer!.parentElement!
    expect(sliderRow.contains(target.querySelector('[role="presentation"]')!)).toBe(true)
  })
})

describe('DateRange slider', () => {
  it('keeps the outside clear gap on DateRange only', () => {
    expect(DATE_RANGE_RATIOS.clearGap).toBe(NUMBER_RANGE_RATIOS.clearGap)
    expect('clearGap' in PICKER_RATIOS).toBe(false)
  })

  it('aligns the fields-to-slider gap with NumberRange', () => {
    expect(PICKER_RATIOS.sliderGap).toBe(NUMBER_RANGE_RATIOS.sliderGap)
    expect(PICKER_RATIOS.sliderGap).toBe(0.04)
  })

  function slider(name: string): HTMLElement {
    const thumb = target.querySelector<HTMLElement>(`[role="slider"][aria-label="${name}"]`)
    if (!thumb) throw new Error(`no slider ${name}`)
    return thumb
  }

  function rect(left: number, width: number): DOMRect {
    return {
      x: left,
      y: 0,
      left,
      top: 0,
      right: left + width,
      bottom: 1,
      width,
      height: 1,
      toJSON: () => ({}),
    } as DOMRect
  }

  it('renders empty fields when from and to are omitted', () => {
    instance = mount(DateRange, { target, props: {} })
    flushSync()
    expect(field(0).value).toBe('')
    expect(field(1).value).toBe('')
  })

  it('renders only when slider is on and labels both thumbs', () => {
    instance = mount(DateRange, { target, props: { from: '', to: '' } })
    flushSync()
    expect(target.querySelector('[role="slider"]')).toBeNull()

    instance = mount(DateRange, {
      target,
      props: { from: '2026-09-01', to: '2026-09-19', slider: true },
    })
    flushSync()
    expect(slider('Date range Min slider')).toBeTruthy()
    expect(slider('Date range Max slider')).toBeTruthy()
  })

  it('clears each end to undefined when its thumb is dragged to the domain edge', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const track = target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))

    slider('Date range Min slider').dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 30, bubbles: true }),
    )
    flushSync()
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 0, bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(field(0).value).toBe('')
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    flushSync()

    slider('Date range Max slider').dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 70, bubbles: true }),
    )
    flushSync()
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(field(1).value).toBe('')
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  })

  it('clears an end when its thumb reaches an open window edge', () => {
    const onFrom = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        slider: true,
        onFrom,
      },
    })
    flushSync()
    slider('Date range Min slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    )
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(field(0).value).toBe('')
  })

  it('maps an inverted external pair to its physical thumb ends', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-20',
        to: '2026-09-10',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const lower = slider('Date range Min slider')
    const upper = slider('Date range Max slider')
    expect(lower.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-10')))
    expect(upper.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-20')))

    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith('2026-09-11')
    expect(onFrom).not.toHaveBeenCalled()
    expect(lower.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-11')))
    expect(upper.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-20')))

    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-19')
    expect(lower.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-11')))
    expect(upper.getAttribute('aria-valuenow')).toBe(String(dayOrdinal('2026-09-19')))
  })

  it('normalizes the bounds when clearing the lower thumb of an inverted pair', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-20',
        to: '2026-09-10',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    slider('Date range Min slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    )
    flushSync()
    expect(field(0).value).toBe('')
    expect(field(1).value).toBe('2026-09-20')
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(onTo).toHaveBeenLastCalledWith('2026-09-20')
    expect(slider('Date range Min slider').getAttribute('aria-valuenow')).toBe(
      String(dayOrdinal('2026-09-01')),
    )
    expect(slider('Date range Max slider').getAttribute('aria-valuenow')).toBe(
      String(dayOrdinal('2026-09-20')),
    )
  })

  it('normalizes the bounds when clearing the upper thumb of an inverted pair', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-20',
        to: '2026-09-10',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    slider('Date range Max slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    )
    flushSync()
    expect(field(0).value).toBe('2026-09-10')
    expect(field(1).value).toBe('')
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-10')
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(slider('Date range Min slider').getAttribute('aria-valuenow')).toBe(
      String(dayOrdinal('2026-09-10')),
    )
    expect(slider('Date range Max slider').getAttribute('aria-valuenow')).toBe(
      String(dayOrdinal('2026-09-30')),
    )
  })

  it('steps an end by day through the Slider by default when time is on and preserves minutes', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10T08:30:00',
        to: '2026-09-20T17:45:00',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        time: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const lower = slider('Date range Min slider')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-11T08:30:00')

    const upper = slider('Date range Max slider')
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith('2026-09-19T17:45:00')
  })

  it('steps an end by one hour when step is 1 with time', () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10T08:30:00',
        to: '2026-09-20T17:45:00',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        step: 1,
        time: true,
        onFrom,
        onTo,
      },
    })
    flushSync()
    const lower = slider('Date range Min slider')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-10T09:30:00')

    const upper = slider('Date range Max slider')
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith('2026-09-20T16:45:00')
  })

  it('steps hours within the same day when step is 1 and time is on', () => {
    const onFrom = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10T08:00:00',
        to: '2026-09-10T12:00:00',
        slider: true,
        step: 1,
        time: true,
        onFrom,
      },
    })
    flushSync()
    slider('Date range Min slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-10T09:00:00')
  })

  it('supports arrow-key stepping on date-only ranges', () => {
    const onFrom = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        to: '2026-09-20',
        min: '2026-09-01',
        max: '2026-09-30',
        slider: true,
        onFrom,
      },
    })
    flushSync()
    slider('Date range Min slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    )
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-09')
  })

  it('steps one whole day after an open single-end refit', () => {
    const onFrom = vi.fn()
    instance = mount(DateRange, {
      target,
      props: {
        from: '2026-09-10',
        slider: true,
        onFrom,
      },
    })
    flushSync()
    const lower = slider('Date range Min slider')
    expect(Number.isInteger(Number(lower.getAttribute('aria-valuemin')))).toBe(true)
    expect(Number.isInteger(Number(lower.getAttribute('aria-valuemax')))).toBe(true)
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith('2026-09-11')
  })
})

describe('DateRange manual refit', () => {
  function slider(name: string): HTMLElement {
    const thumb = target.querySelector<HTMLElement>(`[role="slider"][aria-label="${name}"]`)
    if (!thumb) throw new Error(`no slider ${name}`)
    return thumb
  }

  it('refits the slider window at 25%/75% after a typed from edit', async () => {
    const fromText = '2026-09-01'
    const toText = '2026-09-19'
    instance = mount(RangeHarness, { target, props: { slider: true, from: fromText, to: toText } })
    flushSync()
    const initial = refitDateWindow({ from: dayOrdinal(fromText)!, to: dayOrdinal(toText)! })!
    const next = refitDateWindow({
      from: dayOrdinal('2026-09-10')!,
      to: dayOrdinal(toText)!,
      previous: initial,
      edited: 'from',
    })!
    const input = field(0)
    input.value = '2026-09-10'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(Number(slider('Date range Min slider').getAttribute('aria-valuemin'))).toBe(next.min)
    expect(Number(slider('Date range Max slider').getAttribute('aria-valuemax'))).toBe(next.max)
    expect(slider('Date range Min slider').getAttribute('style')).toContain('left: 25%')
    expect(slider('Date range Max slider').getAttribute('style')).toContain('left: 75%')
  })
})
