import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import DateInput from './DateInput.svelte'
import ValueHarness from './date-value.harness.svelte'
import { todayIso } from './date-input-core'
import { dayOrdinal } from './date-range-core'
import { PICKER_RATIOS, resolvePickerRatios } from './date-input-metrics'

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
  // affordance.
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

describe('DateInput', () => {
  it('hugs the pattern text and the chrome the field carries', () => {
    instance = mount(DateInput, { target, props: { value: '' } })
    flushSync()
    // The field is exactly as wide as its text plus its own padding and the
    // calendar gutter, so no slack opens between the value and the affordance.
    expect(field().style.width).toBe(
      'calc(9.2ch + var(--input-pad-x) + var(--pick-pad-x) + var(--pick-icon) + var(--pick-icon-gap) + 2px)',
    )
    expect(field().style.minWidth).toBe('')
    unmount(instance)
    instance = mount(DateInput, { target, props: { value: '', time: true } })
    flushSync()
    expect(field().style.width).toContain('calc(16.7ch')
    unmount(instance)
    // A custom prompt names the field; it never widens it past the text.
    instance = mount(DateInput, { target, props: { value: '', placeholder: 'Choose a start date' } })
    flushSync()
    expect(field().getAttribute('placeholder')).toBe('Choose a start date')
    expect(field().style.width).toContain('calc(9.2ch')
  })

  it('appends className after an inputClass override and keeps the calendar gutter', () => {
    instance = mount(DateInput, {
      target,
      props: { value: '', inputClass: 'custom-input', className: 'text-cyan-200' },
    })
    flushSync()
    expect(field().className).toContain('custom-input')
    expect(field().className).toContain(
      'pr-[calc(var(--pick-pad-x)+var(--pick-icon)+var(--pick-icon-gap))]',
    )
    expect(field().className).toContain('text-cyan-200')
    expect(field().className).not.toContain('border-slate-700')
  })

  it('names the single field from ariaLabel while keeping the visible prompt', () => {
    instance = mount(DateInput, {
      target,
      props: { value: '', placeholder: 'Start date', ariaLabel: 'Project start' },
    })
    flushSync()
    expect(field().getAttribute('aria-label')).toBe('Project start')
    expect(field().getAttribute('placeholder')).toBe('Start date')
  })

  it('carries a stepped time segment into the next unit and rolls the date', () => {
    let next = ''
    instance = mount(DateInput, {
      target,
      props: { time: true, value: '2026-09-05T10:59:30', onChange: (v: string) => (next = v) },
    })
    flushSync()
    openTrigger()
    const minute = document.querySelector('input[aria-label="Minute"]') as HTMLInputElement
    minute.focus()
    minute.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    expect(next).toBe('2026-09-05T11:00:30')

    unmount(instance)
    // The top of the day rolls the date, so the clock never clamps or rewinds.
    instance = mount(DateInput, {
      target,
      props: { time: true, value: '2026-09-05T23:59:59', onChange: (v: string) => (next = v) },
    })
    flushSync()
    openTrigger()
    const second = document.querySelector('input[aria-label="Second"]') as HTMLInputElement
    second.focus()
    second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    expect(next).toBe('2026-09-06T00:00:00')
  })

  it('reads an appended segment entry as its last two digits', () => {
    let next = ''
    instance = mount(DateInput, {
      target,
      props: { time: true, value: '2026-09-05T10:08:00', onChange: (v: string) => (next = v) },
    })
    flushSync()
    openTrigger()
    const minute = document.querySelector('input[aria-label="Minute"]') as HTMLInputElement
    // The box shows two digits and typing appends after focus, so the entry
    // reads as its last two (85 minutes carries into the hour).
    minute.value = '085'
    minute.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(next).toBe('2026-09-05T11:25:00')
  })

  it('scales the fields and the calendar from the size', () => {
    instance = mount(DateInput, { target, props: { value: '' } })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    expect(resolvePickerRatios().iconGap).toBe(0.6)
    expect(resolvePickerRatios({ gap: 1 }).iconGap).toBeCloseTo(1.2)
    expect(root.getAttribute('style')).toContain(`--pick-font: ${16 * PICKER_RATIOS.font}px`)
    expect(root.getAttribute('style')).toContain('--pick-icon-gap: 9.6px')
    expect(root.getAttribute('style')).toContain('--pick-panel-width: 272px')
    expect(root.getAttribute('style')).toContain('--pick-cell-size: 32px')
  })

  it('merges a partial ratios override over the fields and the calendar', () => {
    instance = mount(DateInput, {
      target,
      props: { value: '', ratios: { font: 0.5, padX: 0.75, panelWidth: 10 } },
    })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    expect(root.getAttribute('style')).toContain('--pick-font: 8px')
    expect(root.getAttribute('style')).toContain('--pick-pad-x: 12px')
    expect(root.getAttribute('style')).toContain('--pick-panel-width: 160px')
    // The field text follows the same font and padding.
    expect(target.querySelector('input')?.getAttribute('style')).toContain('--input-font: 8px')
  })

  it('selects a single date and reflects it in the field', () => {
    let next = ''
    instance = mount(DateInput, { target, props: { value: '', onChange: (v: string) => (next = v) } })
    flushSync()
    openTrigger()
    const today = document.querySelector('button[aria-current="date"]') as HTMLButtonElement
    today.click()
    flushSync()
    expect(next).toBe(todayIso())
    // A single pick closes the panel.
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps the calendar open when focus moves between day buttons', async () => {
    let next = ''
    instance = mount(DateInput, { target, props: { value: '', onChange: (v: string) => (next = v) } })
    flushSync()
    openTrigger()
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [role="gridcell"] button')]
    const from = buttons[0]!
    const to = buttons[1]!
    // A pointer press records the owned surface before the focus hand-off.
    to.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    from.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }))
    await Promise.resolve()
    flushSync()
    // The focus hand-off within the portalled panel does not dismiss it
    // before the click lands.
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    to.click()
    to.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(next).not.toBe('')
  })

  it('clears the committed value from the panel footer', () => {
    let next = 'x'
    instance = mount(DateInput, { target, props: { value: '2026-09-19', onChange: (v: string) => (next = v) } })
    flushSync()
    openTrigger()
    const clear = document.querySelector('button[aria-label="Clear date"]') as HTMLButtonElement
    clear.click()
    flushSync()
    expect(next).toBe('')
  })

  it('clears a value through the clearable cross and hides it at the default', () => {
    instance = mount(ValueHarness, {
      target,
      props: { initialValue: '2026-09-19', clearable: true },
    })
    flushSync()
    const clear = target.querySelector('button[aria-label="Clear"]') as HTMLButtonElement
    expect(clear).toBeTruthy()
    expect(clear.parentElement?.className).toContain('items-center')
    // The default cross sits outside the field, like NumberInput's: it is a
    // sibling of the field frame, not an overlay inside it.
    const input = field()
    expect(input.parentElement?.contains(clear)).toBe(false)
    clear.click()
    flushSync()
    expect(field().value).toBe('')
    expect(target.querySelector('[data-value]')?.textContent).toBe('')
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
    expect(document.activeElement).toBe(field())
  })

  it('resets to defaultValue and hides the cross while at it', () => {
    instance = mount(ValueHarness, {
      target,
      props: { initialValue: '2026-09-19', clearable: true, defaultValue: '2026-09-01' },
    })
    flushSync()
    const clear = target.querySelector('button[aria-label="Clear"]') as HTMLButtonElement
    clear.click()
    flushSync()
    expect(field().value).toBe('2026-09-01')
    expect(target.querySelector('[data-value]')?.textContent).toBe('2026-09-01')
    expect(target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('delegates clearing to onClear and honors clearLabel and clearPlacement', () => {
    const onClear = vi.fn()
    instance = mount(ValueHarness, {
      target,
      props: {
        initialValue: '2026-09-19',
        clearable: true,
        clearLabel: 'Reset date',
        clearPlacement: 'inside',
        onClear,
      },
    })
    flushSync()
    const clear = target.querySelector('button[aria-label="Reset date"]') as HTMLButtonElement
    expect(clear).toBeTruthy()
    // The explicit inside clear sits left of the calendar affordance instead of
    // covering it; the offset custom property rides the TextInput frame.
    const input = field()
    const frame = input.parentElement as HTMLElement
    expect(frame.getAttribute('style')).toMatch(
      /--input-clear-offset:\s*calc\(var\(--pick-icon\) \+ var\(--pick-icon-gap\)\)/,
    )
    expect(input.getAttribute('style')).toMatch(
      /padding-right:\s*calc\(var\(--clear-gutter\) \+ var\(--input-clear-offset, 0px\)\)/,
    )
    // The field width reserves the inside clear's gutter instead of the
    // calendar's inset padding, so the text never clips under the cross.
    expect(input.style.width).toBe(
      'calc(9.2ch + var(--input-pad-x) + var(--clear-gutter) + var(--pick-icon) + var(--pick-icon-gap) + 2px)',
    )
    clear.click()
    flushSync()
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('2026-09-19')
  })

  it('treats an unparseable defaultValue as empty when clearing', () => {
    let next = 'seed'
    instance = mount(DateInput, {
      target,
      props: {
        value: '2026-09-19',
        clearable: true,
        defaultValue: '2026-02-31',
        onChange: (v: string) => (next = v),
      },
    })
    flushSync()
    const clear = target.querySelector('button[aria-label="Clear"]') as HTMLButtonElement
    expect(clear).toBeTruthy()
    clear.click()
    flushSync()
    expect(next).toBe('')
    expect(field().value).toBe('')
  })

  it('resets the panel footer clear to the default baseline when clearable', () => {
    instance = mount(ValueHarness, {
      target,
      props: { initialValue: '2026-09-19', clearable: true, defaultValue: '2026-09-01' },
    })
    flushSync()
    const trigger = target.querySelector('button[aria-label="Choose a date"]') as HTMLButtonElement
    trigger.click()
    flushSync()
    const clear = document.querySelector('button[aria-label="Clear date"]') as HTMLButtonElement
    clear.click()
    flushSync()
    expect(field().value).toBe('2026-09-01')
    expect(target.querySelector('[data-value]')?.textContent).toBe('2026-09-01')
  })

  it('re-anchors the open calendar when the value is updated from outside', () => {
    instance = mount(ValueHarness, { target })
    flushSync()
    const input = field()
    const commitText = (text: string) => {
      input.value = text
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      flushSync()
    }

    commitText('2026-09-19')
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.textContent).toContain('September 2026')

    // A commit in another month changes the value from outside the panel, and
    // the still-open grid follows it rather than keeping the old month.
    commitText('2027-03-04')
    expect(target.querySelector('[data-value]')?.textContent).toBe('2027-03-04')
    expect(panel.textContent).toContain('March 2027')
  })

  it('previews a valid typed date in the open calendar before it commits', () => {
    instance = mount(ValueHarness, { target })
    flushSync()
    const input = field()
    const type = (text: string) => {
      input.value = text
      input.dispatchEvent(new Event('input', { bubbles: true }))
      flushSync()
    }
    type('2026-09-19')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    openTrigger()
    const panel = document.querySelector('[role="dialog"]') as HTMLElement
    expect(panel.textContent).toContain('September 2026')

    // Retyping the year moves the grid as soon as the text is a valid date,
    // and the previewed day is highlighted in it, while the value itself stays
    // uncommitted until the field commits.
    type('2025-10-22')
    expect(panel.textContent).toContain('October 2025')
    expect(target.querySelector('[data-value]')?.textContent).toBe('2026-09-19')
    const selected = panel.querySelector('[role="gridcell"][aria-selected="true"]')
    expect(selected?.textContent?.trim()).toBe('22')
  })

  it('keeps a time segment focused when a step rolls the date', async () => {
    instance = mount(ValueHarness, { target, props: { time: true } })
    flushSync()
    const input = field()
    input.value = '2026-09-05 23:59:59'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    openTrigger()
    // The panel hands focus to its anchor day after the flush; wait for that
    // before moving into the time row.
    await new Promise(resolve => setTimeout(resolve, 0))

    const second = document.querySelector('input[aria-label="Second"]') as HTMLInputElement
    second.focus()
    second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    // A focus hand-off would land after the flush, so wait for it before
    // asserting that the segment still holds the focus.
    await new Promise(resolve => setTimeout(resolve, 0))
    // The step rolled the date, and the segment keeps the focus: only a day
    // grid that had it hands it to the new day.
    expect(target.querySelector('[data-value]')?.textContent).toBe('2026-09-06T00:00:00')
    expect(document.activeElement).toBe(second)
  })

  it('formats the field text with the format pattern', () => {
    instance = mount(DateInput, { target, props: { value: '2026-09-19', format: 'MMM D, YYYY', onChange: () => {} } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    expect(field.value).toContain('Sep 19, 2026')
  })

  it('commits a typed date and reverts an impossible one', () => {
    let next = 'seed'
    instance = mount(DateInput, { target, props: { value: '2026-09-19', onChange: (v: string) => (next = v) } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    field.value = '2026-10-05'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(next).toBe('2026-10-05')
    // A rollover (Feb 31) is rejected, not normalized: the text reverts.
    next = 'seed'
    field.value = '2026-02-31'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(next).toBe('seed')
    expect(field.value).toBe('2026-09-19')
  })

  it('defaults the time when a date-time field is typed a date alone', () => {
    let next = 'seed'
    instance = mount(DateInput, { target, props: { time: true, value: '', onChange: (v: string) => (next = v) } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    field.value = '2026-10-14'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    // The date commits with the time defaulted to midnight.
    expect(next).toBe('2026-10-14T00:00:00')
    // The field shows the pattern's own text again.
    expect(field.value).toBe('2026-10-14 00:00:00')
  })

  it('defaults the missing clock units when a partial time is typed', () => {
    let next = 'seed'
    instance = mount(DateInput, { target, props: { time: true, value: '', onChange: (v: string) => (next = v) } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    field.value = '2026-01-12 03'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    // The hours commit with the minutes and seconds defaulted to zero.
    expect(next).toBe('2026-01-12T03:00:00')
    expect(field.value).toBe('2026-01-12 03:00:00')
  })

  it('still reverts a date-only entry in a date field', () => {
    let next = 'seed'
    instance = mount(DateInput, { target, props: { value: '2026-09-19', onChange: (v: string) => (next = v) } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    // A date field has no clock to default, so an entry that does not parse
    // still reverts.
    field.value = '2026-10'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(next).toBe('seed')
    expect(field.value).toBe('2026-09-19')
  })

  it('keeps the field free of characters the pattern cannot contain', () => {
    instance = mount(DateInput, { target, props: { value: '', onChange: () => {} } })
    flushSync()
    const field = target.querySelector('input') as HTMLInputElement
    field.value = '2026-09-19abc'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(field.value).toBe('2026-09-19')
  })

  it('carries the size metrics on the portalled panel so it resizes with size', () => {
    instance = mount(DateInput, { target, props: { value: '', size: 'lg' } })
    flushSync()
    openTrigger()
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement
    expect(dialog.style.getPropertyValue('--pick-font')).toBe(`${18 * PICKER_RATIOS.font}px`)
    expect(dialog.style.getPropertyValue('--pick-panel-width')).toBe('306px')
  })
})


describe('DateInput slider', () => {
  function sliderInput(): HTMLInputElement {
    return target.querySelector('input[type="range"]') as HTMLInputElement
  }

  it('renders only when slider is on and maps bounded days', () => {
    instance = mount(DateInput, { target, props: { value: '2026-09-10' } })
    flushSync()
    expect(target.querySelector('input[type="range"]')).toBeNull()

    instance = mount(DateInput, {
      target,
      props: { value: '2026-09-10', slider: true, min: '2026-09-01', max: '2026-09-30' },
    })
    flushSync()
    const range = sliderInput()
    expect(range.min).toBe(String(dayOrdinal('2026-09-01')))
    expect(range.max).toBe(String(dayOrdinal('2026-09-30')))
    expect(range.value).toBe(String(dayOrdinal('2026-09-10')))
    expect(range.getAttribute('aria-label')).toBe('Select date slider')
  })

  it('writes a picked day back through onChange and preserves a time clock', () => {
    let next = ''
    instance = mount(DateInput, {
      target,
      props: {
        value: '2026-09-10T08:30:00',
        time: true,
        slider: true,
        min: '2026-09-01',
        max: '2026-09-30',
        onChange: (value: string) => (next = value),
      },
    })
    flushSync()
    const range = sliderInput()
    range.value = String(dayOrdinal('2026-09-12'))
    range.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(next).toBe('2026-09-12T08:30:00')
  })

  it('steps days by keyboard with modifier acceleration', () => {
    let next = ''
    instance = mount(DateInput, {
      target,
      props: { value: '2026-09-10', slider: true, onChange: (value: string) => (next = value) },
    })
    flushSync()
    sliderInput().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()
    expect(next).toBe('2026-09-20')
  })

  it('updates a controlled field value from the slider', () => {
    instance = mount(ValueHarness, {
      target,
      props: { slider: true, min: '2026-09-01', max: '2026-09-30' },
    })
    flushSync()
    const range = sliderInput()
    range.value = String(dayOrdinal('2026-09-19'))
    range.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(target.querySelector('[data-value]')?.textContent).toBe('2026-09-19')
    expect((target.querySelector('input:not([type="range"])') as HTMLInputElement).value).toBe('2026-09-19')
  })

  it('opens an unbounded day window around the current value', () => {
    instance = mount(DateInput, {
      target,
      props: { value: '2026-09-10', slider: true },
    })
    flushSync()
    const ordinal = dayOrdinal('2026-09-10')!
    const range = sliderInput()
    expect(Number(range.min)).toBe(ordinal - 15)
    expect(Number(range.max)).toBe(ordinal + 15)
  })
})
