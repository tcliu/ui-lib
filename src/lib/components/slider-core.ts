// Pure math shared by the standalone Slider and the numeric controls that
// compose it: step-grid snapping with exact bounds and percentage mapping.

export interface SliderSnapOptions {
  min?: number
  max?: number
  step?: number
  // Step-grid origin; defaults to zero when omitted.
  base?: number
}

function finiteNumber(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined
}

function positiveNumber(value: number | undefined): number | undefined {
  const finite = finiteNumber(value)
  return finite !== undefined && finite > 0 ? finite : undefined
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function snapPrecision(
  unit: number,
  origin: number,
  min: number | undefined,
  max: number | undefined,
): number {
  return (
    Math.max(
      decimalPlaces(unit),
      decimalPlaces(origin),
      min === undefined ? 0 : decimalPlaces(min),
      max === undefined ? 0 : decimalPlaces(max),
    ) + 2
  )
}

function gridStepRatio(value: number, origin: number, unit: number): number {
  const ratio = (value - origin) / unit
  const nearest = Math.round(ratio)
  return Math.abs(ratio - nearest) < 1e-9 ? nearest : ratio
}

/** The number of decimal places a step writes, capped like `toFixed`. */
export function decimalPlaces(step: number): number {
  if (!Number.isFinite(step)) {
    return 0
  }
  const text = String(step)
  if (text.includes('e-')) {
    const [mantissa = '', exponent = '0'] = text.split('e-')
    const dot = mantissa.indexOf('.')
    const fraction = dot === -1 ? 0 : mantissa.length - dot - 1
    return fraction + Number(exponent)
  }
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

/**
 * Snap a value onto a step grid rooted at `base`, keeping optional `min`/`max`
 * endpoints exact even when they sit off the grid. Rounding can never emit a
 * value past a bound.
 */
export function snapSliderValue(value: number, options: SliderSnapOptions): number {
  const unit = positiveNumber(options.step) ?? 1
  const origin = finiteNumber(options.base) ?? 0
  const min = finiteNumber(options.min)
  const max = finiteNumber(options.max)
  let bounded = value
  if (min !== undefined && bounded < min) {
    bounded = min
  }
  if (max !== undefined && bounded > max) {
    bounded = max
  }
  if ((min !== undefined && bounded === min) || (max !== undefined && bounded === max)) {
    return bounded
  }
  const steps = Math.round((bounded - origin) / unit)
  let snapped = origin + steps * unit
  if (min !== undefined && snapped < min) {
    snapped = min
  }
  if (max !== undefined && snapped > max) {
    snapped = max
  }
  const precision = snapPrecision(unit, origin, min, max)
  return Number(snapped.toFixed(Math.min(100, precision)))
}

export type SliderRangeEnd = 'from' | 'to'

function gridBoundary(
  boundary: number,
  direction: 'down' | 'up',
  options: SliderSnapOptions,
): number {
  const unit = positiveNumber(options.step) ?? 1
  const origin = finiteNumber(options.base) ?? 0
  const min = finiteNumber(options.min)
  const max = finiteNumber(options.max)
  const precision = snapPrecision(unit, origin, min, max)
  const ratio = gridStepRatio(boundary, origin, unit)
  const steps = direction === 'down' ? Math.floor(ratio) : Math.ceil(ratio)
  let inward = Number((origin + steps * unit).toFixed(Math.min(100, precision)))
  if (min !== undefined && inward < min) {
    inward = min
  }
  if (max !== undefined && inward > max) {
    inward = max
  }
  return inward
}

/**
 * Snap a range end onto the step grid and keep it ordered against the opposite
 * end. When that opposite end sits off-grid, an ordered clamp lands on the
 * nearest grid point inward from it instead of emitting the off-grid value.
 */
export function snapSliderRangeValue(
  value: number,
  opposite: number | undefined,
  end: SliderRangeEnd,
  options: SliderSnapOptions,
): number {
  const snapped = snapSliderValue(value, options)
  const other = finiteNumber(opposite)
  if (other === undefined) {
    return snapped
  }
  if (end === 'from' && snapped > other) {
    return gridBoundary(other, 'down', options)
  }
  if (end === 'to' && snapped < other) {
    return gridBoundary(other, 'up', options)
  }
  return snapped
}

/**
 * Snap one thumb in an ordered thumb array. Neighbors bound it on each side
 * (equal values are allowed, crossing is not); an off-grid neighbor clamps to
 * the nearest grid point inward from it.
 */
export function snapSliderArrayValue(
  values: readonly number[],
  index: number,
  raw: number,
  options: SliderSnapOptions,
): number {
  let snapped = snapSliderValue(raw, options)
  if (!Number.isInteger(index) || index < 0 || index >= values.length) {
    return snapped
  }
  const lower = index > 0 ? finiteNumber(values[index - 1]) : undefined
  const upper = index < values.length - 1 ? finiteNumber(values[index + 1]) : undefined
  if (upper !== undefined && snapped > upper) {
    snapped = gridBoundary(upper, 'down', options)
  }
  if (lower !== undefined && snapped < lower) {
    const above = gridBoundary(lower, 'up', options)
    snapped = upper !== undefined && above > upper ? upper : above
  }
  if (upper !== undefined && snapped > upper) {
    snapped = upper
  }
  return snapped
}

/**
 * Project an arbitrary thumb array into ordered, in-domain values. Clamps each
 * finite value, defaults a missing entry to the floor, and sorts ascending so
 * thumbs cannot cross; an empty array projects to the single floor value.
 */
export function projectSliderValues(
  values: readonly number[] | undefined,
  min: number,
  max: number,
): number[] {
  if (!values || values.length === 0) {
    return [min]
  }
  return values
    .map(value => clamp(Number.isFinite(value) ? value : min, min, max))
    .sort((a, b) => a - b)
}

/**
 * Project two optional range ends into ordered, in-domain values. Unset ends
 * sit on their domain edge.
 */
export function projectSliderEnds(
  from: number | undefined,
  to: number | undefined,
  min: number,
  max: number,
): { from: number; to: number } {
  const lower = clamp(from ?? min, min, max)
  const upper = clamp(to ?? max, min, max)
  return { from: Math.min(lower, upper), to: Math.max(lower, upper) }
}

/** Project a value to a 0–1 ratio along the track, clamped to the domain. */
export function sliderRatio(value: number, min: number, max: number): number {
  const span = max - min
  if (!(span > 0)) {
    return 0
  }
  const ratio = (clamp(value, min, max) - min) / span
  return Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0
}
