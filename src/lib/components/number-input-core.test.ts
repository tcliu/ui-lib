import { describe, expect, it } from 'vitest'
import { grownWindow, openWindow, sliderWindowFor, stepUnit } from './number-input-core'

describe('NumberInput slider window math', () => {
  it('treats a missing or unusable step as one unit', () => {
    expect(stepUnit(undefined)).toBe(1)
    expect(stepUnit(0)).toBe(1)
    expect(stepUnit(Number.NaN)).toBe(1)
    expect(stepUnit(Number.POSITIVE_INFINITY)).toBe(1)
    expect(stepUnit(-2)).toBe(1)
    expect(stepUnit(0.5)).toBe(0.5)
  })

  it('centers an empty value and sizes a non-zero start around it', () => {
    expect(openWindow(Number.NaN, 1)).toEqual({ min: -100, max: 100 })
    expect(openWindow(0, 1)).toEqual({ min: -100, max: 100 })
    expect(openWindow(5, 20)).toEqual({ min: -5, max: 15 })
  })

  it('doubles an unbounded window only when the value leaves it', () => {
    const window = { min: 0, max: 10 }
    expect(grownWindow(window, 5, { step: 1 })).toBe(window)
    expect(grownWindow(window, 15, { step: 1 })).toEqual({ min: 0, max: 30 })
    expect(grownWindow(window, -5, { step: 1 })).toEqual({ min: -20, max: 10 })
  })

  it('re-centers an unbounded window when the value reaches either edge', () => {
    const window = { min: 0, max: 10 }
    expect(grownWindow(window, 0, { step: 1 })).toEqual({ min: -10, max: 10 })
    expect(grownWindow(window, 10, { step: 1 })).toEqual({ min: 0, max: 20 })
  })

  it('doubles only the open side of a one-sided window', () => {
    expect(grownWindow({ min: 0, max: 10 }, 15, { min: 0, step: 1 })).toEqual({ min: 0, max: 30 })
    expect(grownWindow({ min: -20, max: 50 }, -30, { max: 50, step: 1 })).toEqual({
      min: -60,
      max: 50,
    })
    // A value still inside the open side never re-centers.
    expect(grownWindow({ min: -20, max: 50 }, 10, { max: 50, step: 1 })).toEqual({
      min: -20,
      max: 50,
    })
  })

  it('keeps a fully bounded track fixed', () => {
    const window = { min: 0, max: 100 }
    expect(grownWindow(window, 150, { min: 0, max: 100, step: 1 })).toBe(window)
    expect(sliderWindowFor({ min: 0, max: 100 }, Number.NaN, null, null)).toEqual({
      min: 0,
      max: 100,
    })
  })
})
