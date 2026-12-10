// Pure window math behind NumberInput's range slider. The component, its
// composable, and the field's own effect all read these helpers, so the thumb
// can never map against a track that one path computed differently.

export interface SliderWindow {
  min: number
  max: number
}

export interface SliderDomain {
  min?: number
  max?: number
  step?: number
}

// A one-sided open track keeps a full half-width while the value sits on its
// anchor; past it, the open side doubles the distance from that anchor.
const OPEN_RANGE_HALF = 100

/** A usable step unit: a missing, non-finite, or non-positive step reads as 1. */
export function stepUnit(step: number | undefined): number {
  return step !== undefined && Number.isFinite(step) && step > 0 ? step : 1
}

/** The symmetric window an unbounded field starts from at `value`. */
export function openWindow(value: number, step: number | undefined): SliderWindow {
  const initial = Number.isNaN(value) ? 0 : value
  const unit = stepUnit(step)
  const radius = initial === 0 ? OPEN_RANGE_HALF : Math.max(Math.abs(initial), unit / 2)
  return { min: initial - radius, max: initial + radius }
}

// How far an open one-sided track reaches from its anchor for a value: twice
// the distance, with a full half-width while the value still sits on it.
function openReach(value: number, anchor: number, unit: number): number {
  const distance = value > anchor ? (value - anchor) * 2 : unit * OPEN_RANGE_HALF
  return Math.max(distance, unit)
}

/**
 * The track a field shows for its current value. A fully bounded field keeps
 * its fixed range, a frozen interaction keeps the window it captured, an open
 * field reuses its remembered window, and the first render derives one.
 */
export function sliderWindowFor(
  { min, max, step }: SliderDomain,
  value: number,
  frozen: SliderWindow | null,
  remembered: SliderWindow | null,
): SliderWindow {
  if (min !== undefined && max !== undefined) {
    return { min, max }
  }
  if (frozen) {
    return frozen
  }
  const unit = stepUnit(step)
  const anchor = min ?? 0
  const raw = Number.isNaN(value) ? anchor : value
  if (min === undefined && max === undefined) {
    return remembered ?? openWindow(raw, step)
  }
  if (min === undefined) {
    const ceiling = max ?? anchor
    if (raw < anchor) {
      const low = anchor - Math.max((anchor - raw) * 2, unit)
      return { min: low, max: Math.max(low, Math.min(ceiling, anchor)) }
    }
    const top = anchor + openReach(raw, anchor, unit)
    return { min: anchor, max: Math.max(anchor, Math.min(ceiling, top)) }
  }
  return { min: anchor, max: anchor + openReach(raw, anchor, unit) }
}

/**
 * Extend a window to contain a value that left it. An unbounded window doubles
 * around the value; a one-sided window doubles only its open side from the
 * configured anchor. An interior value or a fully bounded domain leaves the
 * window untouched.
 */
export function grownWindow(
  previous: SliderWindow,
  value: number,
  { min, max, step }: SliderDomain,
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
  const anchor = min ?? 0
  if (min !== undefined) {
    if (value <= previous.max) {
      return previous
    }
    const top = anchor + openReach(value, anchor, unit)
    return { min: previous.min, max: Math.max(previous.max, top) }
  }
  if (value >= previous.min) {
    return previous
  }
  const low = anchor - Math.max((anchor - value) * 2, unit)
  return { min: Math.min(previous.min, low), max: previous.max }
}
