// Shared slider-window math for single-thumb controls. The dual-thumb window
// helpers are re-exported from `slider-range-window.ts` so existing callers
// keep one entry point.

import {
  DEFAULT_OPEN_HALF,
  finiteNumber,
  openHalfOf,
  originOf,
  positiveNumber,
  stepUnit,
  type SliderDomain,
  type SliderWindow,
  type SliderWindowTuning,
} from './slider-window-shared'

export type { SliderDomain, SliderWindow, SliderWindowTuning } from './slider-window-shared'
export { stepUnit } from './slider-window-shared'
export {
  initialRangeWindow,
  refitRangeWindow,
  type RangeSliderWindowFitOptions,
} from './slider-range-window'
export { growRangeWindow } from './slider-range-grow'

// A symmetric single-value window: when the value sits at the origin a full
// half-window opens; away from it the window spans at least twice the distance.
export function openWindow(
  value: number,
  step: number | undefined,
  tuning?: SliderWindowTuning,
): SliderWindow {
  const origin = originOf(tuning)
  const initial = Number.isNaN(value) ? origin : value
  const unit = stepUnit(step)
  const distance = Math.abs(initial - origin)
  const fixedRadius = finiteNumber(tuning?.openRadius)
  const tunedHalf = positiveNumber(tuning?.openHalf)
  const radius =
    fixedRadius !== undefined
      ? Math.max(unit / 2, fixedRadius)
      : distance === 0
        ? tunedHalf !== undefined
          ? unit * tunedHalf
          : DEFAULT_OPEN_HALF
        : Math.max(distance, unit / 2)
  return { min: initial - radius, max: initial + radius }
}

function openReach(
  value: number,
  anchor: number,
  unit: number,
  openHalf: number,
): number {
  const distance = value > anchor ? (value - anchor) * 2 : unit * openHalf
  return Math.max(distance, unit)
}

/**
 * The track a single-value field shows for its current value. A fully bounded
 * field keeps its fixed range, a frozen interaction keeps the window it
 * captured, an open field reuses its remembered window, and the first render
 * derives one.
 */
export function sliderWindowFor(
  { min, max, step }: SliderDomain,
  value: number,
  frozen: SliderWindow | null,
  remembered: SliderWindow | null,
  tuning?: SliderWindowTuning,
): SliderWindow {
  if (min !== undefined && max !== undefined) {
    return { min, max }
  }
  if (frozen) {
    return frozen
  }
  const unit = stepUnit(step)
  const anchor = min ?? originOf(tuning)
  const raw = Number.isNaN(value) ? anchor : value
  if (min === undefined && max === undefined) {
    return remembered ?? openWindow(raw, step, tuning)
  }
  if (min === undefined) {
    const ceiling = max ?? anchor
    if (raw < anchor) {
      const low = anchor - Math.max((anchor - raw) * 2, unit)
      return { min: low, max: Math.max(low, Math.min(ceiling, anchor)) }
    }
    const top = anchor + openReach(raw, anchor, unit, openHalfOf(tuning))
    return { min: anchor, max: Math.max(anchor, Math.min(ceiling, top)) }
  }
  return { min: anchor, max: anchor + openReach(raw, anchor, unit, openHalfOf(tuning)) }
}

/**
 * Extend a single-value window to contain a value that left it or sits on its
 * edge. An unbounded window doubles/re-centers around the value, so a thumb
 * dragged to either end moves back into the middle of the refreshed track; a
 * one-sided window doubles only its open side from the anchor. Interior values
 * or a fully bounded domain leave it untouched.
 */
export function grownWindow(
  previous: SliderWindow,
  value: number,
  { min, max, step }: SliderDomain,
  tuning?: SliderWindowTuning,
): SliderWindow {
  if (min !== undefined && max !== undefined) {
    return previous
  }
  const unit = stepUnit(step)
  if (min === undefined && max === undefined) {
    if (value > previous.min && value < previous.max) {
      return previous
    }
    const radius = Math.max(value - previous.min, previous.max - value)
    return { min: value - radius, max: value + radius }
  }
  const anchor = min ?? originOf(tuning)
  if (min !== undefined) {
    if (value <= previous.max) {
      return previous
    }
    const top = anchor + openReach(value, anchor, unit, openHalfOf(tuning))
    return { min: previous.min, max: Math.max(previous.max, top) }
  }
  if (value >= previous.min) {
    return previous
  }
  const low = anchor - Math.max((anchor - value) * 2, unit)
  return { min: Math.min(previous.min, low), max: previous.max }
}
