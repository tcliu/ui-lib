// Shared types, constants, and small helpers for the slider window math.

export interface SliderWindow {
  min: number
  max: number
}

export interface SliderWindowTuning {
  // Steps of open half-window for an empty/one-sided domain; when omitted the
  // single-thumb open window spans ±100 value units and the range/one-sided
  // windows use 100 steps.
  openHalf?: number
  // Reference value an open single-thumb window centers on when its value is
  // at the origin (defaults to 0).
  origin?: number
  // Explicit symmetric open-window radius in value units; overrides the
  // distance-from-origin calculation (date sliders use a fixed day radius).
  openRadius?: number
  // Minimum refitted range-window span in value units; overrides the
  // step-count/magnitude floor when set.
  minWindow?: number
  // Share of the value magnitude kept as a minimum span; defaults to 0.1.
  magnitudeShare?: number
  // Fallback width when a single-end refit has no previous window.
  fallbackWidth?: number
}

export interface SliderDomain {
  min?: number
  max?: number
  step?: number
}

export interface RangeSliderWindowFitOptions {
  from?: number
  to?: number
  step?: number
  previous?: SliderWindow
  // Explicit domain bounds stay fixed; with only one bound set, the open side
  // refits around the values while the fixed side stays anchored.
  min?: number
  max?: number
  // Which field was committed: only that end is placed on its target quarter,
  // while the untouched end keeps its previous track position.
  edited?: 'from' | 'to'
  tuning?: SliderWindowTuning
}

export const DEFAULT_OPEN_HALF = 100
const DEFAULT_STEP = 1
export const MIN_WINDOW_STEPS = 10
export const MIN_WINDOW_MAGNITUDE_SHARE = 0.1

export function finiteNumber(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined
}

export function positiveNumber(value: number | undefined): number | undefined {
  const finite = finiteNumber(value)
  return finite !== undefined && finite > 0 ? finite : undefined
}

/** A usable step unit: a missing, non-finite, or non-positive step reads as 1. */
export function stepUnit(step: number | undefined): number {
  return positiveNumber(step) ?? DEFAULT_STEP
}

export function openHalfOf(tuning: SliderWindowTuning | undefined): number {
  return positiveNumber(tuning?.openHalf) ?? DEFAULT_OPEN_HALF
}

export function originOf(tuning: SliderWindowTuning | undefined): number {
  return finiteNumber(tuning?.origin) ?? 0
}

export function valuesOf(from: number | undefined, to: number | undefined): number[] {
  const values: number[] = []
  const lower = finiteNumber(from)
  const upper = finiteNumber(to)
  if (lower !== undefined) {
    values.push(lower)
  }
  if (upper !== undefined) {
    values.push(upper)
  }
  return values
}

export function fixedWindow(min: number, max: number, unit: number): SliderWindow {
  return { min, max: max <= min ? min + unit : max }
}

/** Open-side reach from a fixed bound: twice the value's distance from it, with a step floor. */
export function oneSidedReach(distance: number, openStepSpan: number): number {
  return Math.max(Math.max(distance, 0) * 2, openStepSpan)
}

/** Minimum range window span: an explicit `minWindow` or the step/magnitude floor. */
export function minWindowSpan(
  unit: number,
  magnitude: number,
  tuning?: SliderWindowTuning,
): number {
  if (tuning?.minWindow !== undefined && Number.isFinite(tuning.minWindow)) {
    return Math.max(unit, tuning.minWindow)
  }
  return Math.max(
    unit * MIN_WINDOW_STEPS,
    magnitude * (tuning?.magnitudeShare ?? MIN_WINDOW_MAGNITUDE_SHARE),
  )
}
