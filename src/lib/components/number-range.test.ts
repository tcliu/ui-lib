import { describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import NumberRange, {
  NUMBER_RANGE_RATIOS,
  type NumberRangeRatioOverrides,
} from './NumberRange.svelte'
import { NUMBER_INPUT_RATIOS } from './NumberInput.svelte'
import Harness from './number-range.harness.svelte'
import { numberInputFixture } from './number-input.harness'

const fixture = numberInputFixture()
const { mountComponent } = fixture

function inputs(): HTMLInputElement[] {
  return [...fixture.target.querySelectorAll<HTMLInputElement>('input[type="text"]')]
}

function input(label: string): HTMLInputElement {
  const field = fixture.target.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)
  if (!field) {
    throw new Error(`input "${label}" not found`)
  }
  return field
}

function sliders(): HTMLElement[] {
  return [...fixture.target.querySelectorAll<HTMLElement>('[role="slider"]')]
}

function slider(name: string): HTMLElement {
  const thumb = fixture.target.querySelector<HTMLElement>(`[role="slider"][aria-label="${name}"]`)
  if (!thumb) {
    throw new Error(`slider "${name}" not found`)
  }
  return thumb
}

function type(field: HTMLInputElement, value: string): void {
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function blur(field: HTMLInputElement): void {
  field.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
  flushSync()
}

function leftPercent(label: string): number {
  const match = /left:\s*([\d.]+)%/.exec(slider(label).getAttribute('style') ?? '')
  return Number(match?.[1] ?? Number.NaN)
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

interface HarnessApi {
  getRange: () => { from?: number; to?: number }
  setRange: (next: { from?: number; to?: number }) => void
  setInputs: (next: { disabled?: boolean }) => void
}

async function mountHarness(): Promise<HarnessApi> {
  return (await mountComponent(Harness)) as HarnessApi
}

describe('NumberRange fields', () => {
  it('renders the group, both NumberInputs, and two slider thumbs', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount' })
    const group = fixture.target.querySelector('[role="group"][aria-label="Amount"]')!
    expect(group).toBeTruthy()
    expect(inputs().map(field => field.getAttribute('aria-label'))).toEqual([
      'Amount Min',
      'Amount Max',
    ])
    expect(inputs().map(field => field.placeholder)).toEqual(['Min', 'Max'])
    expect(sliders().map(thumb => thumb.getAttribute('aria-label'))).toEqual([
      'Amount Min slider',
      'Amount Max slider',
    ])
    const stepperNames = [
      ...fixture.target.querySelectorAll<HTMLButtonElement>('button[aria-label]'),
    ].map(button => button.getAttribute('aria-label'))
    expect(stepperNames).toEqual([
      'Amount Min Increment',
      'Amount Min Decrement',
      'Amount Max Increment',
      'Amount Max Decrement',
    ])
    expect(new Set(stepperNames).size).toBe(stepperNames.length)
  })

  it('hides the slider when slider is false while keeping both fields', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', slider: false })
    expect(inputs()).toHaveLength(2)
    expect(sliders()).toHaveLength(0)
    expect(fixture.target.querySelector('[role="presentation"]')).toBeNull()
  })

  it('does not cap values to a default 0–100 domain when min/max are omitted', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', onFrom })
    type(input('Amount Min'), '150')
    expect(onFrom).toHaveBeenLastCalledWith(150)
    expect(input('Amount Min').value).toBe('150')
    expect(Number(slider('Amount Min slider').getAttribute('aria-valuenow'))).toBe(150)
    expect(Number(slider('Amount Max slider').getAttribute('aria-valuemax'))).toBeGreaterThanOrEqual(150)
  })

  it('frames an initial open range with the handles at 25%/75%', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('frames an initial open range on a non-default step without over-padding', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, step: 10 })
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('refits only the edited side as the user types', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    const minField = input('Amount Min')
    type(minField, '40')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('22.5')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('92.5')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)

    const maxField = input('Amount Max')
    type(maxField, '90')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('15')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('115')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)

    type(maxField, '150')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-15')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('205')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('keeps the min slider position fixed when max is edited', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 17, to: 88 })
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
    const maxField = input('Amount Max')
    type(maxField, '89')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-19')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('125')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('commits an out-of-order entry on Enter', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    const minField = input('Amount Min')
    minField.focus()
    type(minField, '90')
    expect(minField.value).toBe('90')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    minField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(minField.value).toBe('75')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('70')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('80')
  })

  it('shrinks a wide window back when the range is reduced', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    const maxField = input('Amount Max')
    type(maxField, '750')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-337.5')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('1112.5')
    type(maxField, '75')
    // Returning to 75 refits the edited max to 75% with min still at 25%.
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('keeps the window width when one field is cleared', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    type(input('Amount Min'), '')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('75')
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)

    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75 })
    type(input('Amount Max'), '')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('25')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
  })

  it('keeps in-progress out-of-domain drafts editable until commit', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 10,
      max: 100,
      from: 25,
      to: 75,
      onFrom,
    })
    const minField = input('Amount Min')
    type(minField, '5')
    expect(minField.value).toBe('5')
    expect(onFrom).not.toHaveBeenCalled()
    type(minField, '50')
    expect(minField.value).toBe('50')
    expect(onFrom).toHaveBeenLastCalledWith(50)

    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      max: -10,
      from: -75,
      to: -25,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '-5')
    expect(maxField.value).toBe('-5')
    expect(onTo).not.toHaveBeenCalled()
    type(maxField, '-50')
    expect(maxField.value).toBe('-50')
    expect(onTo).toHaveBeenLastCalledWith(-50)
  })

  it('orders an inverted external pair on the slider and keeps thumb moves ordered', async () => {
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 80,
      to: 20,
    })
    const lower = slider('Amount Min slider')
    const upper = slider('Amount Max slider')
    expect(lower.getAttribute('aria-valuenow')).toBe('20')
    expect(upper.getAttribute('aria-valuenow')).toBe('80')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(20)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(80)

    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(lower.getAttribute('aria-valuenow')).toBe('21')
    expect(upper.getAttribute('aria-valuenow')).toBe('80')

    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(lower.getAttribute('aria-valuenow')).toBe('21')
    expect(upper.getAttribute('aria-valuenow')).toBe('79')

    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(lower.getAttribute('aria-valuenow')).toBe('79')
    expect(upper.getAttribute('aria-valuenow')).toBe('79')
  })

  it('normalizes the bounds when clearing a thumb on an inverted pair', async () => {
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 80,
      to: 20,
    })
    slider('Amount Min slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    )
    flushSync()
    expect(input('Amount Min').value).toBe('')
    expect(input('Amount Max').value).toBe('80')
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('80')

    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 80,
      to: 20,
    })
    slider('Amount Max slider').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    )
    flushSync()
    expect(input('Amount Min').value).toBe('20')
    expect(input('Amount Max').value).toBe('')
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('20')
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('100')
  })

  it('treats non-finite min/max bounds as omitted', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: Number.NaN,
      max: Number.POSITIVE_INFINITY,
      from: 25,
      to: 75,
      step: 1,
      onFrom,
    })
    const lower = slider('Amount Min slider')
    expect(lower.getAttribute('aria-valuemin')).toBe('0')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(26)
    expect(lower.getAttribute('aria-valuenow')).toBe('26')
  })

  it('clears a non-numeric draft on blur', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onFrom })
    const minField = input('Amount Min')
    type(minField, '.')
    expect(minField.value).toBe('.')
    expect(onFrom).not.toHaveBeenCalled()
    blur(minField)
    expect(minField.value).toBe('')
    expect(onFrom).toHaveBeenLastCalledWith(undefined)

    const onTo = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onTo })
    const maxField = input('Amount Max')
    type(maxField, '.')
    expect(maxField.value).toBe('.')
    expect(onTo).not.toHaveBeenCalled()
    blur(maxField)
    expect(maxField.value).toBe('')
    expect(onTo).toHaveBeenLastCalledWith(undefined)
  })

  it('keeps a negative-entry prefix as a draft until the number is complete', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onFrom })
    const minField = input('Amount Min')
    type(minField, '-')
    expect(minField.value).toBe('-')
    expect(onFrom).not.toHaveBeenCalled()
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('25')
    type(minField, '-5')
    expect(minField.value).toBe('-5')
    expect(onFrom).toHaveBeenLastCalledWith(-5)
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('-5')
  })

  it('clears both bounds through the clearable cross', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      clearable: true,
      onFrom,
      onTo,
    })
    const root = fixture.target.querySelector<HTMLElement>('[role="group"][aria-label="Amount"]')!
    expect(root.getAttribute('style')).toMatch(/--clear-box:/)
    const clear = fixture.target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    expect(clear).toBeTruthy()
    const clearRow = clear.parentElement!
    expect(clearRow.className).toContain('items-center')
    expect(clearRow.contains(input('Amount Min'))).toBe(true)
    expect(clearRow.contains(slider('Amount Min slider'))).toBe(false)
    clear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(input('Amount Min').value).toBe('')
    expect(input('Amount Max').value).toBe('')
    expect(document.activeElement).toBe(input('Amount Min'))
    expect(fixture.target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('resets to defaultValue and hides the cross while at it', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 10,
      to: 20,
      defaultValue: { from: 25, to: 75 },
      clearable: true,
      onFrom,
      onTo,
    })
    const clear = fixture.target.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    clear.click()
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(25)
    expect(onTo).toHaveBeenLastCalledWith(75)
    expect(input('Amount Min').value).toBe('25')
    expect(input('Amount Max').value).toBe('75')
    expect(fixture.target.querySelector('button[aria-label="Clear"]')).toBeNull()

    type(input('Amount Min'), '30')
    expect(fixture.target.querySelector('button[aria-label="Clear"]')).not.toBeNull()
  })

  it('delegates clearing to onClear and honors clearLabel', async () => {
    const onClear = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      clearable: true,
      clearLabel: 'Reset amount',
      onClear,
    })
    const clear = fixture.target.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset amount"]',
    )!
    expect(clear).toBeTruthy()
    clear.click()
    flushSync()
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(input('Amount Min').value).toBe('25')
    expect(input('Amount Max').value).toBe('75')
    expect(document.activeElement).toBe(input('Amount Min'))
    expect(
      fixture.target.querySelector('button[aria-label="Reset amount"]'),
    ).not.toBeNull()
  })

  it('hides the clear cross while disabled or read-only', async () => {
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      clearable: true,
      disabled: true,
    })
    expect(fixture.target.querySelector('button[aria-label="Clear"]')).toBeNull()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      clearable: true,
      readonly: true,
    })
    expect(fixture.target.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('does not commit or rewrite a non-interactive draft on blur or Enter', async () => {
    for (const flag of ['disabled', 'readonly'] as const) {
      const onFrom = vi.fn()
      const onTo = vi.fn()
      await mountComponent(NumberRange, {
        ariaLabel: 'Amount',
        from: 17,
        to: 88,
        min: 0,
        max: 100,
        step: 10,
        [flag]: true,
        onFrom,
        onTo,
      })
      const minField = input('Amount Min')
      const maxField = input('Amount Max')
      for (const field of [minField, maxField]) {
        blur(field)
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        flushSync()
      }
      expect(onFrom).not.toHaveBeenCalled()
      expect(onTo).not.toHaveBeenCalled()
      expect(minField.value).toBe('17')
      expect(maxField.value).toBe('88')
      expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('17')
      expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('88')
    }
  })

  it('does not refit when a field blurs without changing its value', async () => {
    const api = (await mountComponent(Harness, { openBounds: true })) as HarnessApi
    api.setRange({ from: 40, to: 60 })
    flushSync()
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-300')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('1300')
    const minField = input('Amount Min')
    minField.focus()
    blur(minField)
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-300')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('1300')
  })

  it('snaps a committed field inward when the opposite end is off-grid', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      step: 10,
      from: 34,
      to: 75,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '20')
    blur(maxField)
    expect(maxField.value).toBe('40')
    expect(onTo).toHaveBeenLastCalledWith(40)
  })

  it('reports the raw thumb value in aria-valuetext', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 66, to: 70, step: 10 })
    const lower = slider('Amount Min slider')
    expect(lower.getAttribute('aria-valuenow')).toBe('66')
    expect(lower.getAttribute('aria-valuetext')).toBe('66')
  })

  it('keeps explicit min/max bounds fixed across manual edits', async () => {
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 25,
      to: 75,
    })
    const minField = input('Amount Min')
    type(minField, '40')
    blur(minField)
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('100')
    expect(slider('Amount Min slider').getAttribute('style')).toContain('left: 40%')
  })

  it('refits only the open side when one explicit bound is set', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', min: 0, from: 25, to: 75 })
    const minField = input('Amount Min')
    type(minField, '40')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('160')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(46.875)

    const maxField = input('Amount Max')
    type(maxField, '150')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('0')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('200')
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)
  })

  it('lands the sole edited end on its quarter under a fixed bound', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', min: 0, to: 80 })
    type(input('Amount Max'), '90')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('120')
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)

    await mountComponent(NumberRange, { ariaLabel: 'Amount', max: 100, from: 25 })
    type(input('Amount Min'), '40')
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('20')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
  })

  it('keeps a usable minimum window when both ends are equal', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 10, to: 10 })
    const minField = input('Amount Min')
    type(minField, '10')
    blur(minField)
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('5')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('15')
  })

  it('reports parsed numeric ends and preserves the typed draft while editing', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', onFrom, onTo })
    type(input('Amount Min'), '12.')
    expect(onFrom).toHaveBeenLastCalledWith(12)
    expect(onFrom).toHaveBeenCalledTimes(1)
    expect(input('Amount Min').value).toBe('12.')
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('12')

    type(input('Amount Max'), '80.5')
    expect(onTo).toHaveBeenLastCalledWith(80.5)
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('80.5')
  })

  it('clears an end to undefined when its field is emptied', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 10, onFrom })
    type(input('Amount Min'), '')
    expect(onFrom).toHaveBeenLastCalledWith(undefined)
    expect(input('Amount Min').value).toBe('')

    const onTo = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', to: 90, onTo })
    type(input('Amount Max'), '')
    expect(onTo).toHaveBeenLastCalledWith(undefined)
    expect(input('Amount Max').value).toBe('')
  })

  it('clamps each end to the other end and to the domain', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
      onTo,
    })
    type(input('Amount Min'), '120')
    blur(input('Amount Min'))
    expect(onFrom).toHaveBeenLastCalledWith(80)
    expect(input('Amount Min').value).toBe('80')

    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
      onTo,
    })
    type(input('Amount Max'), '5')
    blur(input('Amount Max'))
    expect(onTo).toHaveBeenLastCalledWith(20)
    expect(input('Amount Max').value).toBe('20')
  })

  it('clamps a snapped field back into the domain and keeps exact bounds', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 0,
      to: 9,
      min: 0,
      max: 10,
      step: 6,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '9')
    blur(maxField)
    expect(maxField.value).toBe('10')
    expect(onTo).toHaveBeenLastCalledWith(10)

    const exactTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 0,
      to: 90,
      min: 0,
      max: 100,
      step: 30,
      onTo: exactTo,
    })
    const exactField = input('Amount Max')
    type(exactField, '100')
    blur(exactField)
    expect(exactField.value).toBe('100')
    expect(exactTo).toHaveBeenLastCalledWith(100)
  })

  it('keeps positive above-max and negative below-min drafts editable until commit', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      min: 0,
      max: 100,
      step: 1,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '150')
    expect(maxField.value).toBe('150')
    expect(onTo).not.toHaveBeenCalled()
    blur(maxField)
    expect(maxField.value).toBe('100')
    expect(onTo).toHaveBeenLastCalledWith(100)

    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
    })
    const minField = input('Amount Min')
    type(minField, '-5')
    expect(minField.value).toBe('-5')
    expect(onFrom).not.toHaveBeenCalled()
    blur(minField)
    expect(minField.value).toBe('0')
    expect(onFrom).toHaveBeenLastCalledWith(0)
  })

  it('accepts numeric overrides of the shared slider ratios', async () => {
    const ratios: NumberRangeRatioOverrides = { trackHeight: 1, thumb: 0.5 }
    await mountComponent(NumberRange, { ariaLabel: 'Amount', ratios })
    const root = fixture.target.querySelector<HTMLElement>('[role="group"][aria-label="Amount"]')!
    const style = root.getAttribute('style') ?? ''
    expect(style).not.toMatch(/--range-track-height:/)
    expect(style).not.toMatch(/--range-track-area:/)
    expect(style).not.toMatch(/--range-thumb:/)
    const sliderStyle =
      fixture.target.querySelector<HTMLElement>('[role="presentation"]')!.getAttribute('style') ?? ''
    expect(sliderStyle).toMatch(/--slider-track-height:\s*16px/)
    expect(sliderStyle).toMatch(/--slider-track-area:\s*8px/)
    expect(sliderStyle).toMatch(/--slider-thumb:\s*8px/)
  })

  it('lets an out-of-order entry finish typing before clamping on commit', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onTo })
    const maxField = input('Amount Max')
    type(maxField, '9')
    expect(maxField.value).toBe('9')
    expect(onTo).not.toHaveBeenCalled()
    type(maxField, '90')
    expect(maxField.value).toBe('90')
    expect(onTo).toHaveBeenLastCalledWith(90)
    blur(maxField)
    // Editing max moves only that end to 75%; min keeps its position at 25%.
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-7.5')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('122.5')
    expect(leftPercent('Amount Min slider')).toBeCloseTo(25)
    expect(leftPercent('Amount Max slider')).toBeCloseTo(75)

    const onFrom = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onFrom })
    const minField = input('Amount Min')
    type(minField, '90')
    expect(minField.value).toBe('90')
    expect(onFrom).not.toHaveBeenCalled()
    blur(minField)
    expect(minField.value).toBe('75')
    expect(onFrom).toHaveBeenLastCalledWith(75)
  })

  it('clamps a below-lower max draft to the lower bound on blur', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, { ariaLabel: 'Amount', from: 25, to: 75, onTo })
    const maxField = input('Amount Max')
    type(maxField, '9')
    expect(maxField.value).toBe('9')
    blur(maxField)
    expect(maxField.value).toBe('25')
    expect(onTo).toHaveBeenLastCalledWith(25)
  })

  it('syncs external bound changes into the field drafts', async () => {
    const api = await mountHarness()
    expect(input('Amount Min').value).toBe('100')
    expect(input('Amount Max').value).toBe('900')

    api.setRange({ from: 250, to: undefined })
    flushSync()
    expect(input('Amount Min').value).toBe('250')
    expect(input('Amount Max').value).toBe('')
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('1000')

    type(input('Amount Min'), '300')
    expect(api.getRange()).toEqual({ from: 300, to: undefined })
  })

  it('focus() focuses the lower field', async () => {
    const component = await mountComponent(NumberRange, { ariaLabel: 'Amount' })
    ;(component as { focus: () => void }).focus()
    expect(document.activeElement).toBe(input('Amount Min'))
  })

  it('scales the range layout and inner fields from one size', async () => {
    await mountComponent(NumberRange, { ariaLabel: 'Amount', size: 20 })
    const root = fixture.target.querySelector<HTMLElement>('[role="group"][aria-label="Amount"]')!
    const style = root.getAttribute('style') ?? ''
    expect(style).toMatch(/--range-width:\s*280px/)
    expect(style).toMatch(/--range-gap:\s*10px/)
    expect(style).toMatch(/--range-clear-gap:\s*5\.5px/)
    expect(style).toMatch(/--range-slider-gap:\s*0\.8px/)
    expect(style).not.toMatch(/--range-track-height:/)
    expect(style).not.toMatch(/--range-track-area:/)
    expect(style).not.toMatch(/--range-thumb:/)
    const sliderStyle =
      fixture.target.querySelector<HTMLElement>('[role="presentation"]')!.getAttribute('style') ?? ''
    expect(sliderStyle).toMatch(/--slider-track-height:\s*5px/)
    expect(sliderStyle).toMatch(/--slider-track-area:\s*17\.5px/)
    expect(sliderStyle).toMatch(/--slider-thumb:\s*17\.5px/)
    expect(NUMBER_RANGE_RATIOS.sliderGap).toBe(NUMBER_INPUT_RATIOS.sliderGap)
    expect(NUMBER_RANGE_RATIOS.sliderGap).toBe(0.04)
    expect(input('Amount Min').getAttribute('style')).toMatch(/--input-font:\s*17\.5px/)
    expect(slider('Amount Min slider').className).toContain('h-[var(--slider-thumb)]')
    // The bar spans the input row's width; only thumb travel is inset.
    const bar = fixture.target.querySelector<HTMLElement>('[role="presentation"] .bg-slate-700')!
    expect(bar.className).toContain('inset-x-0')
    const travel = fixture.target.querySelector<HTMLElement>('[role="presentation"] > div[style]')!
    expect(travel.getAttribute('style')).toMatch(/margin-inline:\s*calc\(var\(--slider-thumb\) \/ 2\)/)
  })
})

describe('NumberRange slider', () => {
  it('drags the nearer thumb and clears a side at its domain edge', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 70,
      min: 0,
      max: 100,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))

    const down = (clientX: number) =>
      track.dispatchEvent(new MouseEvent('pointerdown', { clientX, bubbles: true }))
    const move = (clientX: number) =>
      window.dispatchEvent(new MouseEvent('pointermove', { clientX, bubbles: true }))
    const up = () => window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))

    // Clicking the upper half picks the upper thumb and sets the maximum.
    down(75)
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(80)
    move(50)
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(50)
    up()
    flushSync()
    move(10)
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(50)

    // Dragging the lower thumb to the floor clears the minimum.
    down(0)
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(undefined)

    // A click on the lower thumb starts a drag through its own handler.
    const lowerThumb = slider('Amount Min slider')
    const thumbDown = new MouseEvent('pointerdown', { clientX: 20, bubbles: true })
    lowerThumb.dispatchEvent(thumbDown)
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(20)
    up()
  })

  it('starts a drag from the upper thumb pointerdown', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 70,
      min: 0,
      max: 100,
      step: 10,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    slider('Amount Max slider').dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 60, bubbles: true }),
    )
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(60)
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  })

  it('ignores secondary pointer buttons on the track and thumbs', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 70,
      min: 0,
      max: 100,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    track.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 75, button: 2, bubbles: true }),
    )
    flushSync()
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 50, bubbles: true }))
    flushSync()
    expect(onFrom).not.toHaveBeenCalled()
    expect(onTo).not.toHaveBeenCalled()

    slider('Amount Max slider').dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 60, button: 2, bubbles: true }),
    )
    flushSync()
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, bubbles: true }))
    flushSync()
    expect(onFrom).not.toHaveBeenCalled()
    expect(onTo).not.toHaveBeenCalled()
  })

  it('handles PageUp and ignores unrelated keys', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
    })
    const lower = slider('Amount Min slider')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(30)

    onFrom.mockClear()
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    flushSync()
    expect(onFrom).not.toHaveBeenCalled()
  })

  it('moves thumbs by step from the keyboard with modifier acceleration', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
      onTo,
    })
    const upper = slider('Amount Max slider')
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(81)

    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(71)

    const lower = slider('Amount Min slider')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(21)

    lower.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    )
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(11)

    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(71)

    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(71)

    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(undefined)
  })

  it('clears an end on an unaligned domain via the End key', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 10,
      step: 3,
      to: 3,
      onTo,
    })
    const upper = slider('Amount Max slider')
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(upper.getAttribute('aria-valuenow')).toBe('10')
    expect(onTo).toHaveBeenLastCalledWith(undefined)
  })

  it('picks the nearer thumb from the raw pointer before snapping the move', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 46, bubbles: true }))
    flushSync()
    // 46 is nearer the lower thumb (at 0) than the upper (at 100); snapping
    // would tie both at 50.
    expect(onFrom).toHaveBeenLastCalledWith(50)
    expect(onTo).not.toHaveBeenCalled()
  })

  it('picks the upper thumb on an exact distance tie between distinct thumbs', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 30,
      to: 70,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    // The track center maps to raw 50 for any thumb inset, equidistant from
    // both thumbs at 30 and 70.
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(50)
    expect(onFrom).not.toHaveBeenCalled()
  })

  it('routes a side press to the matching thumb when both thumbs coincide', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      from: 50,
      to: 50,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 25, bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(20)
    expect(onTo).not.toHaveBeenCalled()

    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    onFrom.mockClear()
    onTo.mockClear()
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 75, bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(80)
    expect(onFrom).not.toHaveBeenCalled()
  })

  it('ends a drag on pointercancel', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 70,
      min: 0,
      max: 100,
      step: 10,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 75, bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(80)

    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(40)

    window.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }))
    flushSync()
    onTo.mockClear()
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, bubbles: true }))
    flushSync()
    expect(onTo).not.toHaveBeenCalled()
  })

  it('tracks only the initiating pointer and releases on lost capture', async () => {
    const onFrom = vi.fn()
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 70,
      min: 0,
      max: 100,
      step: 10,
      onFrom,
      onTo,
    })
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    const pointer = (type: string, pointerId: number, clientX = 0) => {
      const event = new MouseEvent(type, { clientX, bubbles: true })
      Object.defineProperty(event, 'pointerId', { value: pointerId })
      return event
    }
    track.dispatchEvent(pointer('pointerdown', 1, 75))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(80)

    // Other pointers moving, releasing, or cancelling never disturb this drag.
    window.dispatchEvent(pointer('pointermove', 2, 20))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(80)
    window.dispatchEvent(pointer('pointerup', 2))
    window.dispatchEvent(pointer('pointercancel', 2))
    flushSync()
    window.dispatchEvent(pointer('pointermove', 1, 50))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(50)

    // Losing capture ends the drag even without a pointerup on the window.
    track.dispatchEvent(pointer('lostpointercapture', 1))
    flushSync()
    window.dispatchEvent(pointer('pointermove', 1, 20))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(50)
    expect(onFrom).not.toHaveBeenCalled()
  })

  it('accelerates thumb keys by ten, hundred, and thousand steps', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 0,
      to: 5000,
      min: 0,
      max: 10000,
      step: 1,
      onFrom,
    })
    const lower = slider('Amount Min slider')
    const press = (
      init: Pick<KeyboardEventInit, 'ctrlKey' | 'altKey' | 'shiftKey'>,
      key = 'ArrowRight',
    ) => {
      lower.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
      flushSync()
    }
    press({ altKey: true })
    expect(onFrom).toHaveBeenLastCalledWith(10)
    press({ ctrlKey: true })
    expect(onFrom).toHaveBeenLastCalledWith(20)
    press({ altKey: true, shiftKey: true })
    expect(onFrom).toHaveBeenLastCalledWith(120)
    press({ ctrlKey: true, altKey: true })
    expect(onFrom).toHaveBeenLastCalledWith(220)
    press({ ctrlKey: true, altKey: true, shiftKey: true })
    expect(onFrom).toHaveBeenLastCalledWith(1220)
    press({ shiftKey: true }, 'ArrowLeft')
    expect(onFrom).toHaveBeenLastCalledWith(1210)
  })

  it('snaps the upper field to the domain grid on blur, not the lower bound', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 15,
      to: 25,
      min: 0,
      max: 100,
      step: 10,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '53')
    maxField.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
    flushSync()
    expect(maxField.value).toBe('50')
    expect(onTo).toHaveBeenLastCalledWith(50)
  })

  it('snaps field entries on blur even without an explicit domain min', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 15,
      to: 25,
      step: 10,
      onTo,
    })
    const maxField = input('Amount Max')
    type(maxField, '53')
    blur(maxField)
    expect(maxField.value).toBe('50')
    expect(onTo).toHaveBeenLastCalledWith(50)
  })

  it('notifies once per field stepper and arrow adjustment', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      min: 0,
      max: 100,
      step: 1,
      onFrom,
    })
    const increment = fixture.target.querySelector<HTMLButtonElement>(
      'button[aria-label="Amount Min Increment"]',
    )!
    increment.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenCalledTimes(1)
    expect(onFrom).toHaveBeenLastCalledWith(26)

    onFrom.mockClear()
    input('Amount Min').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    )
    flushSync()
    expect(onFrom).toHaveBeenCalledTimes(1)
    expect(onFrom).toHaveBeenLastCalledWith(27)
  })

  it('snaps field steppers to the 0-based step grid without an explicit min', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      step: 10,
      onFrom,
    })
    const increment = fixture.target.querySelector<HTMLButtonElement>(
      'button[aria-label="Amount Min Increment"]',
    )!
    increment.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(40)
    expect(input('Amount Min').value).toBe('40')
  })

  it('snaps field ArrowUp and ArrowDown to the 0-based step grid without an explicit min', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      step: 10,
      onFrom,
    })
    const minField = input('Amount Min')
    minField.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(40)
    expect(minField.value).toBe('40')

    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 25,
      to: 75,
      step: 10,
      onFrom,
    })
    const nextField = input('Amount Min')
    nextField.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(20)
    expect(nextField.value).toBe('20')
  })

  it('keeps the open window when an external value sits on its endpoint', async () => {
    const open = (await fixture.mountComponent(Harness, { openBounds: true })) as HarnessApi
    open.setRange({ from: -300, to: 900 })
    flushSync()
    expect(slider('Amount Min slider').getAttribute('aria-valuemin')).toBe('-300')
    expect(slider('Amount Max slider').getAttribute('aria-valuemax')).toBe('1300')
  })

  it('keeps the range ordered and clears a thumb at the far edges', async () => {
    const api = await mountHarness()
    const lower = slider('Amount Min slider')
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }))
    flushSync()
    expect(api.getRange()).toEqual({ from: 200, to: 900 })

    const upper = slider('Amount Max slider')
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(api.getRange()).toEqual({ from: 200, to: undefined })

    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(api.getRange()).toEqual({ from: undefined, to: undefined })
  })

  it('snaps slider ends inward when the opposite end is off-grid', async () => {
    const onTo = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      step: 10,
      from: 34,
      to: 75,
      onTo,
    })
    slider('Amount Max slider').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(onTo).toHaveBeenLastCalledWith(40)
    expect(slider('Amount Max slider').getAttribute('aria-valuenow')).toBe('40')

    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      min: 0,
      max: 100,
      step: 10,
      from: 34,
      to: 75,
      onFrom,
    })
    slider('Amount Min slider').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(onFrom).toHaveBeenLastCalledWith(70)
    expect(slider('Amount Min slider').getAttribute('aria-valuenow')).toBe('70')
  })

  it('ignores pointer and keyboard input while disabled or read-only', async () => {
    const onFrom = vi.fn()
    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      disabled: true,
      onFrom,
    })
    const lower = slider('Amount Min slider')
    expect(lower.getAttribute('tabindex')).toBe('-1')
    expect(lower.getAttribute('aria-disabled')).toBe('true')
    const track = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    expect(track.className).toContain('opacity-40')
    expect(lower.className).not.toContain('opacity-40')
    expect(inputs()[0].disabled).toBe(true)
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    track.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, bubbles: true }))
    flushSync()
    expect(onFrom).not.toHaveBeenCalled()

    await mountComponent(NumberRange, {
      ariaLabel: 'Amount',
      from: 20,
      to: 80,
      min: 0,
      max: 100,
      readonly: true,
      onFrom,
    })
    onFrom.mockClear()
    expect(slider('Amount Min slider').getAttribute('tabindex')).toBe('-1')
    expect(slider('Amount Min slider').getAttribute('aria-readonly')).toBe('true')
    expect(inputs()[0].readOnly).toBe(true)
    const readonlyLower = slider('Amount Min slider')
    const readonlyTrack = fixture.target.querySelector<HTMLElement>('[role="presentation"]')!
    expect(readonlyTrack.className).toContain('opacity-40')
    expect(readonlyLower.className).not.toContain('opacity-40')
    vi.spyOn(readonlyTrack, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    readonlyLower.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
    readonlyTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, bubbles: true }))
    readonlyLower.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, bubbles: true }))
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, bubbles: true }))
    flushSync()
    expect(onFrom).not.toHaveBeenCalled()
  })
})
