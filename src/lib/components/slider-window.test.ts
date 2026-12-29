import { describe, expect, it } from 'vitest'
import {
  growRangeWindow,
  grownWindow,
  initialRangeWindow,
  openWindow,
  refitRangeWindow,
  sliderWindowFor,
  stepUnit,
} from './slider-window'

describe('slider window tuning through the shared entry point', () => {
  it('keeps tuned open-half windows in step units', () => {
    expect(stepUnit(2.5)).toBe(2.5)
    expect(openWindow(0, 10, { openHalf: 15 })).toEqual({ min: -150, max: 150 })
    expect(openWindow(100, 1, { origin: 100, openHalf: 15 })).toEqual({ min: 85, max: 115 })
    expect(openWindow(0, 10, { openRadius: 3 })).toEqual({ min: -5, max: 5 })
  })

  it('ignores unusable tuning values', () => {
    expect(openWindow(0, 10, { openHalf: 0 })).toEqual({ min: -100, max: 100 })
    expect(openWindow(0, 10, { openRadius: Number.NaN })).toEqual({ min: -100, max: 100 })
  })

  it('routes the single-thumb lifecycle through sliderWindowFor and grownWindow', () => {
    expect(sliderWindowFor({ min: 0, step: 0 }, 0, null, null, { openHalf: 15 })).toEqual({
      min: 0,
      max: 15,
    })
    expect(sliderWindowFor({ max: 100 }, 0, null, null, { openHalf: 15 })).toEqual({
      min: 0,
      max: 15,
    })
    expect(sliderWindowFor({ step: 1 }, 5, null, null, { origin: 0, openRadius: 3 })).toEqual({
      min: 2,
      max: 8,
    })
    expect(
      grownWindow({ min: -20, max: 10 }, -30, { max: 10, step: 1 }, { origin: 10 }),
    ).toEqual({ min: -70, max: 10 })
  })

  it('honors the range tuning for initial and refitted min windows', () => {
    expect(initialRangeWindow(undefined, undefined, 1, 100, 110, { minWindow: 200 })).toEqual({
      min: 5,
      max: 205,
    })
    expect(initialRangeWindow(undefined, undefined, 1, 1000, 1010, { magnitudeShare: 0 })).toEqual({
      min: 995,
      max: 1015,
    })
    expect(refitRangeWindow({ from: 100, to: 110, step: 1, tuning: { minWindow: 200 } })).toEqual({
      min: 5,
      max: 205,
    })
    expect(refitRangeWindow({ from: 25, step: 1, tuning: { fallbackWidth: 40 } })).toEqual({
      min: 15,
      max: 55,
    })
  })

  it('honors the range open-half floor while growing a one-sided window', () => {
    expect(
      growRangeWindow({ min: 0, max: 2 }, 0, undefined, 1, 3, undefined, { openHalf: 1 }),
    ).toEqual({ min: 0, max: 6 })
    expect(
      growRangeWindow({ min: 98, max: 100 }, undefined, 100, 1, 97, undefined, { openHalf: 1 }),
    ).toEqual({ min: 94, max: 100 })
  })
})
