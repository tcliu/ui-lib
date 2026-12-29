// Pure domain helpers behind NumberRange: its domain shape, numeric field text
// conversion, and re-exports of the shared slider-window math. Kept free of
// Svelte and UI so the component and its composables read the same rules.

export {
  initialRangeWindow,
  refitRangeWindow,
  growRangeWindow,
  type SliderWindow as RangeSliderWindow,
} from './slider-window'

export interface NumberRangeDomain {
  min: number
  max: number
  step: number
  // Stable step-grid origin; defaults to the domain minimum when omitted.
  base?: number
}

/** Format a numeric end for the editable text fields (empty when unset/invalid). */
export function formatRangeNumber(value: number | undefined): string {
  return value !== undefined && Number.isFinite(value) ? String(value) : ''
}

/** Parse a numeric field draft; blank or non-finite text reads as unset. */
export function parseRangeNumber(text: string): number | undefined {
  const trimmed = text.trim()
  if (trimmed === '') {
    return undefined
  }
  const parsed = Number(trimmed.replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : undefined
}
