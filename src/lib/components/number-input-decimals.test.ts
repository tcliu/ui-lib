import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { numberInputFixture } from './number-input.harness'

const fixture = numberInputFixture()
const { mountInput } = fixture

function blur(input: HTMLInputElement): void {
  input.dispatchEvent(new Event('blur', { bubbles: true }))
  flushSync()
}

function stepUp(input: HTMLInputElement): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
  flushSync()
}

function stepDown(input: HTMLInputElement): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  flushSync()
}

// A written value keeps max(dp(step), dp(current value)) decimals.
describe('NumberInput written decimals', () => {
  it('leaves a valid in-range value untouched on blur under a fractional step', async () => {
    const input = await mountInput({ value: '1', step: 0.5 })
    blur(input)
    expect(input.value).toBe('1')

    const finer = await mountInput({ value: '1', step: 0.01 })
    blur(finer)
    expect(finer.value).toBe('1')
  })

  it('keeps digits a finer value already carries when stepping', async () => {
    const input = await mountInput({ value: '1.25', step: 0.5 })
    stepUp(input)
    expect(input.value).toBe('1.75')
  })

  it('keeps the entry fraction when the step snaps it on blur', async () => {
    const input = await mountInput({ value: '1.25', step: 0.5, min: 0 })
    blur(input)
    expect(input.value).toBe('1.50')
  })

  it('pads a clamp to the step fraction', async () => {
    const input = await mountInput({ value: '5', step: 0.5, min: 10 })
    blur(input)
    expect(input.value).toBe('10.0')
  })

  it('keeps a clamped value finer than the step at its own precision', async () => {
    const input = await mountInput({ value: '12.125', step: 0.5, max: 10.25 })
    blur(input)
    expect(input.value).toBe('10.250')
  })

  it('leaves an integer value whole under an integer step', async () => {
    const input = await mountInput({ value: '7', step: 1 })
    blur(input)
    expect(input.value).toBe('7')
  })

  it('steps an empty field onto the step fraction', async () => {
    const input = await mountInput({ value: '', step: 0.5 })
    stepUp(input)
    expect(input.value).toBe('0.5')
  })

  it('snaps blur and stepping to snapBase when min is omitted while max still clamps', async () => {
    const blurred = await mountInput({ value: '53', step: 10, snapBase: 0, max: 60 })
    blur(blurred)
    expect(blurred.value).toBe('50')

    const stepped = await mountInput({ value: '53', step: 10, snapBase: 0 })
    stepUp(stepped)
    expect(stepped.value).toBe('60')

    const clamped = await mountInput({ value: '57', step: 10, snapBase: 0, max: 55 })
    stepUp(clamped)
    expect(clamped.value).toBe('55')
  })

  it('snaps fractional min and snapBase grids without rounding off the grid', async () => {
    const baseBlur = await mountInput({ value: '0.26', step: 0.1, snapBase: 0.05 })
    blur(baseBlur)
    expect(baseBlur.value).toBe('0.25')

    const baseStep = await mountInput({ value: '0.26', step: 0.1, snapBase: 0.05 })
    stepUp(baseStep)
    expect(baseStep.value).toBe('0.35')

    const minBlur = await mountInput({ value: '0.26', step: 0.1, min: 0.05 })
    blur(minBlur)
    expect(minBlur.value).toBe('0.25')

    const minStep = await mountInput({ value: '0.26', step: 0.1, min: 0.05 })
    stepUp(minStep)
    expect(minStep.value).toBe('0.35')
  })

  it('prefers an explicit snapBase over min, defaulting the origin to min', async () => {
    const baseBlur = await mountInput({ value: '53', step: 10, min: 5, snapBase: 0 })
    blur(baseBlur)
    expect(baseBlur.value).toBe('50')

    const minBlur = await mountInput({ value: '53', step: 10, min: 5 })
    blur(minBlur)
    expect(minBlur.value).toBe('55')

    const baseStep = await mountInput({ value: '', step: 10, min: 5, snapBase: 0 })
    stepUp(baseStep)
    expect(baseStep.value).toBe('10')

    const minStep = await mountInput({ value: '', step: 10, min: 5 })
    stepUp(minStep)
    expect(minStep.value).toBe('15')
  })

  it('clamps to an unaligned max after rounding the snapped value', async () => {
    const blurred = await mountInput({ value: '10.5', step: 0.5, min: 0, max: 10.25 })
    blur(blurred)
    expect(blurred.value).toBe('10.25')

    const stepped = await mountInput({ value: '10', step: 0.5, min: 0, max: 10.25 })
    stepUp(stepped)
    expect(stepped.value).toBe('10.25')

    const unanchored = await mountInput({ value: '10.4', step: 0.5, max: 10.25 })
    blur(unanchored)
    expect(unanchored.value).toBe('10.25')
  })

  it('keeps exact off-grid bounds and steps up or down to an inward-rounding bound', async () => {
    const atMax = await mountInput({ value: '100', step: 30, min: 0, max: 100 })
    blur(atMax)
    expect(atMax.value).toBe('100')

    const toMax = await mountInput({ value: '90', step: 30, min: 0, max: 100 })
    stepUp(toMax)
    expect(toMax.value).toBe('100')

    const atMax24 = await mountInput({ value: '24', step: 10, min: 0, max: 24 })
    blur(atMax24)
    expect(atMax24.value).toBe('24')

    const toMax24 = await mountInput({ value: '20', step: 10, min: 0, max: 24 })
    stepUp(toMax24)
    expect(toMax24.value).toBe('24')

    const atMin = await mountInput({ value: '20', step: 30, min: 20, max: 100, snapBase: 0 })
    blur(atMin)
    expect(atMin.value).toBe('20')

    const toMin = await mountInput({ value: '30', step: 30, min: 20, max: 100, snapBase: 0 })
    stepDown(toMin)
    expect(toMin.value).toBe('20')
  })

  it('uses decimal inputmode when any grid prop is fractional, numeric otherwise', async () => {
    for (const props of [{ step: 0.5 }, { snapBase: 0.25 }, { min: 0.5 }, { max: 10.5 }]) {
      const input = await mountInput({ value: '', ...props })
      expect(input.getAttribute('inputmode')).toBe('decimal')
    }
    for (const props of [{}, { step: 2, min: 0, max: 10 }, { max: Number.POSITIVE_INFINITY }]) {
      const input = await mountInput({ value: '', ...props })
      expect(input.getAttribute('inputmode')).toBe('numeric')
    }
  })

  it('treats a non-positive step as the unit grid instead of dividing by zero', async () => {
    const input = await mountInput({ value: '52', step: 0, min: 0 })
    blur(input)
    expect(input.value).toBe('52')
  })
})
