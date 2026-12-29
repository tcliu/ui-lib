import { describe, expect, it } from 'vitest'
import {
  decimalPlaces,
  projectSliderEnds,
  projectSliderValues,
  sliderRatio,
  snapSliderArrayValue,
  snapSliderRangeValue,
  snapSliderValue,
} from './slider-core'

describe('slider core', () => {
  it('counts decimal places for plain and exponent steps', () => {
    expect(decimalPlaces(1)).toBe(0)
    expect(decimalPlaces(0.25)).toBe(2)
    expect(decimalPlaces(1e-7)).toBe(7)
  })

  it('snaps values onto the step grid while keeping exact bounds', () => {
    expect(snapSliderValue(33, { min: 0, max: 100, step: 10, base: 5 })).toBe(35)
    expect(snapSliderValue(-5, { min: 0, max: 100, step: 10, base: 0 })).toBe(0)
    expect(snapSliderValue(100, { min: 0, max: 100, step: 30, base: 0 })).toBe(100)
    expect(snapSliderValue(26.2, { min: -3.4, max: 114.2, step: 1, base: 0 })).toBe(26)
  })

  it('snaps ordered range ends inward when the opposite end is off-grid', () => {
    const options = { min: 0, max: 100, step: 10, base: 0 }
    expect(snapSliderRangeValue(20, 34, 'to', options)).toBe(40)
    expect(snapSliderRangeValue(30, 34, 'to', options)).toBe(40)
    expect(snapSliderRangeValue(40, 34, 'to', options)).toBe(40)
    expect(snapSliderRangeValue(50, 34, 'to', options)).toBe(50)
    expect(snapSliderRangeValue(80, 75, 'from', options)).toBe(70)
    expect(snapSliderRangeValue(75, 72, 'from', options)).toBe(70)
    expect(snapSliderRangeValue(70, 72, 'from', options)).toBe(70)
    expect(snapSliderRangeValue(60, 72, 'from', options)).toBe(60)
    // Exact bound endpoints still stay reachable when the opposite end is off-grid.
    expect(snapSliderRangeValue(0, 34, 'to', { min: 0, max: 75, step: 10, base: 0 })).toBe(40)
    expect(snapSliderRangeValue(100, 75, 'from', { min: 0, max: 100, step: 10, base: 0 })).toBe(70)
    expect(snapSliderRangeValue(75, 72, 'from', { min: 0, max: 75, step: 10, base: 0 })).toBe(70)
  })

  it('keeps an exact-grid opposite end exact when ordered clamping engages', () => {
    const options = { min: 0, max: 1, step: 0.1, base: 0 }
    expect(snapSliderRangeValue(0.1, 0.3, 'to', options)).toBe(0.3)
    expect(snapSliderRangeValue(0.5, 0.3, 'from', options)).toBe(0.3)
  })

  it('projects unset or inverted range ends in order', () => {
    expect(projectSliderEnds(undefined, undefined, 0, 100)).toEqual({ from: 0, to: 100 })
    expect(projectSliderEnds(70, 20, 0, 100)).toEqual({ from: 20, to: 70 })
    expect(projectSliderEnds(-10, 120, 0, 100)).toEqual({ from: 0, to: 100 })
  })

  it('projects arbitrary thumb arrays into ordered, clamped values', () => {
    expect(projectSliderValues(undefined, 0, 100)).toEqual([0])
    expect(projectSliderValues([], 0, 100)).toEqual([0])
    expect(projectSliderValues([70, 20, 50], 0, 100)).toEqual([20, 50, 70])
    expect(projectSliderValues([-10, 120, 40], 0, 100)).toEqual([0, 40, 100])
    expect(projectSliderValues([40, Number.NaN], 0, 100)).toEqual([0, 40])
  })

  it('snaps a thumb array entry against both neighbors without crossing', () => {
    const options = { min: 0, max: 100, step: 10, base: 0 }
    const values = [20, 50, 80]
    expect(snapSliderArrayValue(values, 1, 66, options)).toBe(70)
    expect(snapSliderArrayValue(values, 1, 95, options)).toBe(80)
    expect(snapSliderArrayValue(values, 1, 5, options)).toBe(20)
    expect(snapSliderArrayValue([20, 50, 50], 1, 70, options)).toBe(50)
    expect(snapSliderArrayValue([20, 20, 80], 1, 5, options)).toBe(20)
    expect(snapSliderArrayValue([0, 50, 100], 0, 100, options)).toBe(50)
    expect(snapSliderArrayValue([0, 50, 100], 2, 0, options)).toBe(50)
    // Off-grid neighbors clamp inward to the nearest grid point; equal off-grid
    // neighbors hold their shared value instead of crossing one side.
    expect(snapSliderArrayValue([34, 75], 1, 20, options)).toBe(40)
    expect(snapSliderArrayValue([34, 75], 0, 80, options)).toBe(70)
    expect(snapSliderArrayValue([34, 34, 34], 1, 50, options)).toBe(34)
  })

  it('maps values to clamped 0–1 ratios', () => {
    expect(sliderRatio(25, 0, 100)).toBe(0.25)
    expect(sliderRatio(-10, 0, 100)).toBe(0)
    expect(sliderRatio(120, 0, 100)).toBe(1)
    expect(sliderRatio(5, 10, 10)).toBe(0)
  })
})
