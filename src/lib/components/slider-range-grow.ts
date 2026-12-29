// Dual-thumb remembered-window growth, split from the initial/refit range
// window math.

import {
  finiteNumber,
  fixedWindow,
  oneSidedReach,
  openHalfOf,
  stepUnit,
  valuesOf,
  type SliderWindow,
  type SliderWindowTuning,
} from './slider-window-shared'

/**
 * Grow a remembered dual-thumb window so it keeps containing both current
 * values while preserving explicit bounds. A fully bounded domain stays fixed.
 */
export function growRangeWindow(
  previous: SliderWindow,
  min: number | undefined,
  max: number | undefined,
  step: number | undefined,
  from: number | undefined,
  to: number | undefined,
  tuning?: SliderWindowTuning,
): SliderWindow {
  const unit = stepUnit(step)
  const low = finiteNumber(min)
  const high = finiteNumber(max)
  if (low !== undefined && high !== undefined) {
    return fixedWindow(low, high, unit)
  }
  const values = valuesOf(from, to)
  if (values.length === 0) {
    return previous
  }
  const openHalf = openHalfOf(tuning)
  if (low !== undefined) {
    const top = Math.max(...values)
    if (top <= previous.max) {
      return previous
    }
    return {
      min: low,
      max: low + oneSidedReach(top - low, unit * openHalf),
    }
  }
  if (high !== undefined) {
    const bottom = Math.min(...values)
    if (bottom >= previous.min) {
      return previous
    }
    return {
      min: high - oneSidedReach(high - bottom, unit * openHalf),
      max: high,
    }
  }
  let window = previous
  for (const value of values) {
    if (value >= window.min && value <= window.max) {
      continue
    }
    const radius = Math.max(value - window.min, window.max - value)
    window = { min: value - radius, max: value + radius }
  }
  return window
}
