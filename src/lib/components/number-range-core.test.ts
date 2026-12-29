import { describe, expect, it } from 'vitest'
import {
  formatRangeNumber,
  growRangeWindow,
  initialRangeWindow,
  parseRangeNumber,
  refitRangeWindow,
} from './number-range-core'

function percentOf(value: number, window: { min: number; max: number; step?: number }): number {
  const span = window.max - window.min
  return span > 0 ? ((value - window.min) / span) * 100 : 0
}

describe('initialRangeWindow', () => {
  it('keeps explicit bounds and opens omitted sides around the values', () => {
    expect(initialRangeWindow(0, 100, 1, 25, 75)).toEqual({ min: 0, max: 100 })
    expect(initialRangeWindow(10, 10, 5, undefined, undefined)).toEqual({ min: 10, max: 15 })
    expect(initialRangeWindow(0, undefined, 1, 25, 75)).toEqual({ min: 0, max: 150 })
    expect(initialRangeWindow(undefined, 100, 1, 25, 75)).toEqual({ min: -50, max: 100 })
    expect(initialRangeWindow(undefined, undefined, 1, 500, 1000)).toEqual({ min: 250, max: 1250 })
    expect(initialRangeWindow(undefined, undefined, 1, 25, 75)).toEqual({ min: 0, max: 100 })
    expect(initialRangeWindow(undefined, undefined, 10, 25, 75)).toEqual({ min: 0, max: 100 })
  })

  it('opens an empty domain symmetrically without capping values', () => {
    expect(initialRangeWindow(undefined, undefined, 1, undefined, undefined)).toEqual({
      min: -100,
      max: 100,
    })
    expect(initialRangeWindow(undefined, undefined, 2, undefined, undefined)).toEqual({
      min: -200,
      max: 200,
    })
    expect(initialRangeWindow(undefined, undefined, 1, 0, 0)).toEqual({ min: -5, max: 5 })
  })
})

describe('refitRangeWindow', () => {
  it('places both ends at exactly 25% and 75% of the refitted window', () => {
    expect(refitRangeWindow({ from: 25, to: 75, step: 1 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1 })).toEqual({ min: 22.5, max: 92.5 })
    expect(refitRangeWindow({ from: -50, to: 50, step: 1 })).toEqual({ min: -100, max: 100 })
    expect(refitRangeWindow({ from: 500, to: 1000, step: 1 })).toEqual({ min: 250, max: 1250 })
    const window = refitRangeWindow({ from: 40, to: 75, step: 1 })!
    expect(percentOf(40, { ...window, step: 1 })).toBeCloseTo(25)
    expect(percentOf(75, { ...window, step: 1 })).toBeCloseTo(75)
  })

  it('keeps the min position fixed when max is edited', () => {
    const initial = refitRangeWindow({ from: 17, to: 88, step: 1 })!
    expect(percentOf(17, { ...initial, step: 1 })).toBeCloseTo(25)
    expect(percentOf(88, { ...initial, step: 1 })).toBeCloseTo(75)
    const next = refitRangeWindow({
      from: 17,
      to: 89,
      step: 1,
      previous: initial,
      edited: 'to',
    })!
    expect(percentOf(17, { ...next, step: 1 })).toBeCloseTo(25)
    expect(percentOf(89, { ...next, step: 1 })).toBeCloseTo(75)
  })

  it('moves only the edited end to its target quarter', () => {
    const previous = { min: -25, max: 125 }
    const fromFit = refitRangeWindow({ from: 40, to: 75, step: 1, previous, edited: 'from' })!
    expect(fromFit).toEqual({ min: 19, max: 103 })
    expect(percentOf(40, { ...fromFit, step: 1 })).toBeCloseTo(25)
    expect(percentOf(75, { ...fromFit, step: 1 })).toBeCloseTo(66.66666666666667)

    const toFit = refitRangeWindow({ from: 25, to: 90, step: 1, previous, edited: 'to' })!
    expect(toFit).toEqual({ min: -27, max: 129 })
    expect(percentOf(25, { ...toFit, step: 1 })).toBeCloseTo(33.33333333333333)
    expect(percentOf(90, { ...toFit, step: 1 })).toBeCloseTo(75)
  })

  it('uses the edited side for a partial fixed bound', () => {
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, min: 0, edited: 'from' })).toEqual({
      min: 0,
      max: 160,
    })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, min: 0, edited: 'to' })).toEqual({
      min: 0,
      max: 100,
    })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, max: 100, edited: 'from' })).toEqual({
      min: 20,
      max: 100,
    })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, max: 100, edited: 'to' })).toEqual({
      min: 0,
      max: 100,
    })
  })

  it('contains the other end when the edited end sits on its fixed bound', () => {
    expect(refitRangeWindow({ from: 0, to: 75, step: 1, min: 0, edited: 'from' })).toEqual({
      min: 0,
      max: 100,
    })
    expect(refitRangeWindow({ from: 0, to: 99, step: 1, max: 100, edited: 'to' })).toEqual({
      min: 0,
      max: 100,
    })
  })

  it('grows past the edited end target quarter to keep the other end contained', () => {
    const window = refitRangeWindow({ from: 20, to: 90, step: 1, min: 0, edited: 'from' })!
    expect(window).toEqual({ min: 0, max: 120 })
    expect(percentOf(20, { ...window, step: 1 })).toBeCloseTo(16.666666666666664)
    expect(percentOf(90, { ...window, step: 1 })).toBeCloseTo(75)
  })

  it('keeps the previous width for one remaining end and derives one without a window', () => {
    const previous = { min: 0, max: 100 }
    expect(refitRangeWindow({ from: 25, step: 1, previous })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ to: 75, step: 1, previous })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 40, step: 1, previous })).toEqual({ min: 15, max: 115 })
    expect(refitRangeWindow({ from: 25, step: 1 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ to: 75, step: 1 })).toEqual({ min: -150, max: 150 })
    expect(refitRangeWindow({ step: 1 })).toBeNull()
  })

  it('accepts an inverted pair by ordering and padding it', () => {
    expect(refitRangeWindow({ from: 75, to: 25, step: 1 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 75, to: 25, step: 1, min: 0 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 75, to: 25, step: 1, max: 100 })).toEqual({ min: 0, max: 100 })
  })

  it('frames non-default steps without over-padding past the minimum span', () => {
    expect(refitRangeWindow({ from: 25, to: 75, step: 10 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 40, to: 75, step: 10 })).toEqual({ min: 7.5, max: 107.5 })
  })

  it('keeps the previous width when clearing an end against a fixed bound', () => {
    expect(
      refitRangeWindow({
        from: 0,
        step: 1,
        previous: { min: 0, max: 66.67 },
        min: 0,
        edited: 'to',
      }),
    ).toEqual({ min: 0, max: 66.67 })
    expect(
      refitRangeWindow({
        to: 100,
        step: 1,
        previous: { min: 33.33, max: 100 },
        max: 100,
        edited: 'from',
      }),
    ).toEqual({ min: 33.33, max: 100 })
    expect(
      refitRangeWindow({
        to: 75,
        step: 1,
        previous: { min: 0, max: 100 },
        min: 0,
        edited: 'from',
      }),
    ).toEqual({ min: 0, max: 100 })
    expect(
      refitRangeWindow({
        from: 25,
        step: 1,
        previous: { min: 0, max: 100 },
        max: 100,
        edited: 'to',
      }),
    ).toEqual({ min: 0, max: 100 })
  })

  it('lands a sole edited end on its quarter against a fixed bound', () => {
    expect(
      refitRangeWindow({
        to: 90,
        step: 1,
        previous: { min: 0, max: 66.67 },
        min: 0,
        edited: 'to',
      }),
    ).toEqual({ min: 0, max: 120 })
    expect(
      refitRangeWindow({
        from: 40,
        step: 1,
        previous: { min: 0, max: 100 },
        max: 100,
        edited: 'from',
      }),
    ).toEqual({ min: 20, max: 100 })
  })

  it('anchors a single explicit bound and refits the open side', () => {
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, min: 0 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 40, step: 1, min: 0 })).toEqual({ min: 0, max: 160 })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, max: 100 })).toEqual({
      min: 20,
      max: 100,
    })
    expect(refitRangeWindow({ to: 75, step: 1, max: 100 })).toEqual({ min: 0, max: 100 })
    expect(refitRangeWindow({ from: 40, to: 75, step: 1, min: 0, max: 100 })).toEqual({
      min: 0,
      max: 100,
    })
  })

  it('keeps a minimum window for equal or nearly equal ends', () => {
    expect(refitRangeWindow({ from: 0, to: 0, step: 1 })).toEqual({ min: -5, max: 5 })
    expect(refitRangeWindow({ from: 10, to: 10, step: 1 })).toEqual({ min: 5, max: 15 })
    expect(refitRangeWindow({ from: 40, to: 41, step: 1 })).toEqual({ min: 35.5, max: 45.5 })
    expect(refitRangeWindow({ from: 1000, to: 1000, step: 1 })).toEqual({
      min: 950,
      max: 1050,
    })
  })

  it('rounds refitted bounds to tidy decimals without float artifacts', () => {
    expect(refitRangeWindow({ from: 0.1, to: 0.3, step: 0.01 })).toEqual({ min: 0, max: 0.4 })
    expect(refitRangeWindow({ from: 1.1, to: 1.2, step: 0.01 })).toEqual({
      min: 1.05,
      max: 1.25,
    })
    const window = refitRangeWindow({ from: 40, to: 75, step: 1 })!
    expect(window).toEqual({ min: 22.5, max: 92.5 })
    expect(String(window.min)).toBe('22.5')
  })
})

describe('growRangeWindow', () => {
  it('grows an open window to contain a value outside it', () => {
    expect(growRangeWindow({ min: -100, max: 100 }, undefined, undefined, 1, 150, undefined)).toEqual({
      min: -100,
      max: 400,
    })
    expect(growRangeWindow({ min: 0, max: 100 }, undefined, undefined, 1, undefined, 200)).toEqual({
      min: 0,
      max: 400,
    })
    expect(growRangeWindow({ min: -50, max: 150 }, undefined, undefined, 1, 25, 75)).toEqual({
      min: -50,
      max: 150,
    })
    expect(growRangeWindow({ min: -30, max: 130 }, undefined, undefined, 10, 201, undefined)).toEqual({
      min: -30,
      max: 432,
    })
  })

  it('keeps the window when a value sits on either endpoint', () => {
    const window = { min: -100, max: 100 }
    expect(growRangeWindow(window, undefined, undefined, 1, 100, undefined)).toBe(window)
    expect(growRangeWindow(window, undefined, undefined, 1, undefined, -100)).toBe(window)
    expect(growRangeWindow(window, undefined, undefined, 1, 100, -100)).toBe(window)
    const asymmetric = { min: 0, max: 100 }
    expect(growRangeWindow(asymmetric, undefined, undefined, 10, 0, 100)).toBe(asymmetric)
  })

  it('grows only the open side of a one-sided domain', () => {
    expect(growRangeWindow({ min: 0, max: 150 }, 0, undefined, 1, undefined, 500)).toEqual({
      min: 0,
      max: 1000,
    })
    expect(growRangeWindow({ min: -50, max: 100 }, undefined, 100, 1, -100, undefined)).toEqual({
      min: -300,
      max: 100,
    })
    expect(growRangeWindow({ min: -300, max: 100 }, undefined, 100, 1, -100, undefined)).toEqual({
      min: -300,
      max: 100,
    })
    expect(growRangeWindow({ min: 0, max: 100 }, 0, 100, 1, 500, undefined)).toEqual({
      min: 0,
      max: 100,
    })
    expect(growRangeWindow({ min: 0, max: 100 }, undefined, undefined, 1, undefined, undefined)).toEqual({
      min: 0,
      max: 100,
    })
  })
})

describe('number formatting helpers', () => {
  it('formats only finite numbers and parses grouped or blank text', () => {
    expect(formatRangeNumber(5)).toBe('5')
    expect(formatRangeNumber(undefined)).toBe('')
    expect(formatRangeNumber(Number.NaN)).toBe('')
    expect(parseRangeNumber(' 1,250.5 ')).toBe(1250.5)
    expect(parseRangeNumber('')).toBeUndefined()
    expect(parseRangeNumber('abc')).toBeUndefined()
  })
})
