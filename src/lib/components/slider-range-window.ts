// Dual-thumb slider window math (initial open/refit/grow), split from the
// single-thumb window helpers while preserving the shared tuning semantics.

import { decimalPlaces, sliderRatio } from './slider-core'
import {
  finiteNumber,
  fixedWindow,
  minWindowSpan,
  oneSidedReach,
  openHalfOf,
  originOf,
  stepUnit,
  valuesOf,
  type SliderWindow,
  type RangeSliderWindowFitOptions,
  type SliderWindowTuning,
} from './slider-window-shared'

export type { RangeSliderWindowFitOptions } from './slider-window-shared'


/**
 * The slider window before any remembered growth for a dual-thumb range.
 * Explicit `min`/`max` bound their side; omitted sides open around the current
 * values (or a full half-window each way when empty).
 */
export function initialRangeWindow(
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
  const openHalf = openHalfOf(tuning)
  if (low !== undefined) {
    const top = values.length > 0 ? Math.max(...values) : low
    const reach = oneSidedReach(top - low, unit * openHalf)
    return { min: low, max: low + reach }
  }
  if (high !== undefined) {
    const bottom = values.length > 0 ? Math.min(...values) : high
    const reach = oneSidedReach(high - bottom, unit * openHalf)
    return { min: high - reach, max: high }
  }
  const lower = values.length > 0 ? Math.min(...values) : undefined
  const upper = values.length > 0 ? Math.max(...values) : undefined
  if (lower === undefined || upper === undefined) {
    const center = originOf(tuning)
    const radius = unit * openHalf
    return { min: center - radius, max: center + radius }
  }
  const span = upper - lower
  const magnitude = Math.max(Math.abs(lower), Math.abs(upper))
  const minSpan = minWindowSpan(unit, magnitude, tuning)
  if (span === 0) {
    const half = minSpan / 2
    return { min: lower - half, max: lower + half }
  }
  const width = Math.max(2 * span, minSpan)
  const padding = (width - span) / 2
  return { min: lower - padding, max: upper + padding }
}

/**
 * Re-frame a dual-thumb slider window around a manually committed pair. With
 * both bounds open and both ends committed, only the edited end moves to its
 * target quarter (25% for `from`, 75% for `to`) while the other end keeps its
 * previous track position; without an `edited` hint both ends settle at
 * 25%/75%. Fixed sides stay anchored and open sides refit around the values.
 */
export function refitRangeWindow({
  from,
  to,
  step,
  previous,
  min,
  max,
  edited,
  tuning,
}: RangeSliderWindowFitOptions): SliderWindow | null {
  const lower = finiteNumber(from)
  const upper = finiteNumber(to)
  const fixedMin = finiteNumber(min)
  const fixedMax = finiteNumber(max)
  const singleValue = lower ?? upper
  if (singleValue === undefined) {
    return null
  }
  const unit = stepUnit(step)
  const magnitude = Math.max(
    0,
    Math.abs(lower ?? 0),
    Math.abs(upper ?? 0),
    Math.abs(fixedMin ?? 0),
    Math.abs(fixedMax ?? 0),
  )
  const minSpan = minWindowSpan(unit, magnitude, tuning)
  const previousWidth = previous && previous.max > previous.min ? previous.max - previous.min : 0
  const singleEnd = lower === undefined || upper === undefined
  const remaining = lower !== undefined ? 'from' : 'to'
  const precision = Math.min(
    100,
    Math.max(
      decimalPlaces(unit),
      lower === undefined ? 0 : decimalPlaces(lower),
      upper === undefined ? 0 : decimalPlaces(upper),
      fixedMin === undefined ? 0 : decimalPlaces(fixedMin),
      fixedMax === undefined ? 0 : decimalPlaces(fixedMax),
    ) + 2,
  )
  const tidy = (window: SliderWindow): SliderWindow => {
    const nextMin = Number(window.min.toFixed(precision))
    const nextMax = Number(window.max.toFixed(precision))
    return {
      min: Object.is(nextMin, -0) ? 0 : nextMin,
      max: Object.is(nextMax, -0) ? 0 : nextMax,
    }
  }
  if (fixedMin !== undefined && fixedMax !== undefined) {
    return tidy(fixedWindow(fixedMin, fixedMax, unit))
  }
  const clearsOther =
    singleEnd && previousWidth > 0 && edited !== undefined && edited !== remaining
  const orderedLower =
    lower !== undefined && upper !== undefined ? Math.min(lower, upper) : lower
  const orderedUpper =
    lower !== undefined && upper !== undefined ? Math.max(lower, upper) : upper
  if (fixedMin !== undefined) {
    let span = minSpan
    if (clearsOther) {
      span = Math.max(span, previousWidth, singleValue > fixedMin ? singleValue - fixedMin : 0)
    } else {
      const fromTarget =
        orderedLower !== undefined && orderedLower > fixedMin
          ? (orderedLower - fixedMin) / 0.25
          : 0
      const toTarget =
        orderedUpper !== undefined && orderedUpper > fixedMin
          ? (orderedUpper - fixedMin) / 0.75
          : 0
      if (edited === 'from') {
        span = Math.max(span, fromTarget, toTarget)
      } else if (edited === 'to') {
        span = Math.max(span, toTarget > 0 ? toTarget : fromTarget)
      } else {
        span = Math.max(span, toTarget || fromTarget)
      }
    }
    return tidy({ min: fixedMin, max: fixedMin + span })
  }
  if (fixedMax !== undefined) {
    let span = minSpan
    if (clearsOther) {
      span = Math.max(span, previousWidth, singleValue < fixedMax ? fixedMax - singleValue : 0)
    } else {
      const fromTarget =
        orderedLower !== undefined && orderedLower < fixedMax
          ? (fixedMax - orderedLower) / 0.75
          : 0
      const toTarget =
        orderedUpper !== undefined && orderedUpper < fixedMax
          ? (fixedMax - orderedUpper) / 0.25
          : 0
      const containFrom =
        orderedLower !== undefined && orderedLower < fixedMax ? fixedMax - orderedLower : 0
      if (edited === 'from') {
        span = Math.max(span, fromTarget)
      } else if (edited === 'to') {
        span = Math.max(span, toTarget > 0 ? Math.max(toTarget, containFrom) : fromTarget)
      } else {
        span = Math.max(span, fromTarget || toTarget)
      }
    }
    return tidy({ min: fixedMax - span, max: fixedMax })
  }
  if (lower !== undefined && upper !== undefined) {
    if (upper > lower) {
      if (edited && previous && previous.max > previous.min) {
        const oldDomain = { min: previous.min, max: previous.max, step: unit }
        if (edited === 'from') {
          const toRatio = sliderRatio(upper, oldDomain.min, oldDomain.max)
          if (toRatio > 0.25 + 1e-9) {
            const span = (upper - lower) / (toRatio - 0.25)
            if (span >= minSpan) {
              const nextMin = lower - span * 0.25
              return tidy({ min: nextMin, max: nextMin + span })
            }
          }
        } else {
          const fromRatio = sliderRatio(lower, oldDomain.min, oldDomain.max)
          if (0.75 > fromRatio + 1e-9) {
            const span = (upper - lower) / (0.75 - fromRatio)
            if (span >= minSpan) {
              const nextMin = lower - span * fromRatio
              return tidy({ min: nextMin, max: nextMin + span })
            }
          }
        }
      }
      const span = upper - lower
      const width = Math.max(2 * span, minSpan)
      const padding = (width - span) / 2
      return tidy({ min: lower - padding, max: upper + padding })
    }
    if (upper === lower) {
      const half = minSpan / 2
      return tidy({ min: lower - half, max: lower + half })
    }
    const low = Math.min(lower, upper)
    const high = Math.max(lower, upper)
    const span = high - low
    const width = Math.max(2 * span, minSpan)
    const padding = (width - span) / 2
    return tidy({ min: low - padding, max: high + padding })
  }
  const width =
    previousWidth > 0
      ? Math.max(previousWidth, minSpan)
      : Math.max(
          tuning?.fallbackWidth !== undefined && Number.isFinite(tuning.fallbackWidth)
            ? tuning.fallbackWidth
            : 4 * Math.max(Math.abs(singleValue), unit),
          minSpan,
        )
  if (lower !== undefined) {
    return tidy({ min: singleValue - width * 0.25, max: singleValue + width * 0.75 })
  }
  return tidy({ min: singleValue - width * 0.75, max: singleValue + width * 0.25 })
}
