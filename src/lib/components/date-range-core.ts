// Pure date-slider math for DateInput and DateRange: ISO day ↔ ordinal day
// numbers, value conversions, and the shared slider-window refit/growth tuned
// to days. Kept free of Svelte so the components and tests share one source.

import {
  DEFAULT_DATE_FORMAT,
  dayAtTime,
  parsePattern,
  valueDay,
} from './date-input-core'
import {
  growRangeWindow,
  refitRangeWindow,
  type RangeSliderWindowFitOptions,
  type SliderWindow,
  type SliderWindowTuning,
} from './slider-window'

const DAY_MS = 86_400_000
const DATE_OPEN_HALF = 15

// Date controls share NumberRange's 25%/75% refit placement and 10-step
// minimum window, counted in days, with a 30-day fallback for a lone end.
export const DATE_RANGE_WINDOW_TUNING: SliderWindowTuning = {
  openHalf: DATE_OPEN_HALF,
  minWindow: 10,
  magnitudeShare: 0,
  fallbackWidth: 30,
}

/** Slider-window tuning in hours when a DateRange edits date-times. */
function dateRangeWindowTuning(time: boolean): SliderWindowTuning {
  if (!time) {
    return DATE_RANGE_WINDOW_TUNING
  }
  return {
    ...DATE_RANGE_WINDOW_TUNING,
    openHalf: DATE_OPEN_HALF * 24,
    minWindow: 10 * 24,
    fallbackWidth: 30 * 24,
  }
}

export interface DateSliderWindow extends SliderWindow {}

// Date sliders step in whole day or hour ordinals, so any refitted window's
// bounds round outward to whole units; fractional bounds would put half-step
// snapping under an integer thumb value and skip a day on one step.
function wholeDateWindow(window: DateSliderWindow | null): DateSliderWindow | null {
  if (!window) {
    return null
  }
  const min = Math.floor(window.min)
  const max = Math.ceil(window.max)
  return min === window.min && max === window.max ? window : { min, max }
}

/** Convert an ISO calendar day (`YYYY-MM-DD`) to a whole UTC day number. */
export function dayOrdinal(day: string): number | null {
  const parsed = parsePattern(day, DEFAULT_DATE_FORMAT, 'en')
  if (!parsed) {
    return null
  }
  return Math.round(Date.UTC(parsed.year(), parsed.month(), parsed.date()) / DAY_MS)
}

/** Convert a whole UTC day number back to an ISO calendar day. */
export function dayFromOrdinal(ordinal: number): string {
  const date = new Date(Math.round(ordinal) * DAY_MS)
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Read a date bound as a day under the value format, or fall back to ISO day. */
export function dateBoundDay(
  value: string | undefined,
  valueFormat: string,
  locale: string,
): string {
  if (!value) {
    return ''
  }
  const exact = valueDay(value, valueFormat, locale)
  return exact || valueDay(value, DEFAULT_DATE_FORMAT, locale)
}

/** Convert a day pick to the value format, keeping a time field's clock. */
export function dateValueForDay(
  day: string,
  current: string,
  valueFormat: string,
  time: boolean,
  locale: string,
): string {
  if (!time) {
    return day
  }
  const parsed = parsePattern(current, valueFormat, locale)
  return dayAtTime(day, parsed).format(valueFormat)
}

/** Read the day ordinal of a date value string, or null when unset/invalid. */
export function dateValueOrdinal(
  value: string,
  valueFormat: string,
  locale: string,
): number | null {
  const day = valueDay(value, valueFormat, locale)
  return day ? dayOrdinal(day) : null
}

/** Read the whole UTC hour ordinal of a date-time value (minutes floored). */
export function dateHourOrdinal(
  value: string,
  valueFormat: string,
  locale: string,
): number | null {
  const parsed = parsePattern(value, valueFormat, locale)
  if (!parsed) {
    return null
  }
  const day = dayOrdinal(parsed.format(DEFAULT_DATE_FORMAT))
  return day === null ? null : day * 24 + parsed.hour()
}

/** Convert an hour ordinal back to the value format, keeping the clock's minutes/seconds. */
export function dateValueForHourOrdinal(
  hourOrdinal: number,
  current: string,
  valueFormat: string,
  locale: string,
): string {
  const whole = Math.floor(hourOrdinal)
  const day = dayFromOrdinal(Math.floor(whole / 24))
  const hour = ((whole % 24) + 24) % 24
  const parsed = parsePattern(current, valueFormat, locale)
  const minute = parsed ? parsed.minute() : 0
  const second = parsed ? parsed.second() : 0
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${day}T${pad(hour)}:${pad(minute)}:${pad(second)}`
}

/** Read a date/time bound as an hour ordinal; a bare ISO day covers the whole day. */
export function dateBoundHourOrdinal(
  value: string | undefined,
  valueFormat: string,
  locale: string,
  endOfDay = false,
): number | null {
  if (!value) {
    return null
  }
  const exact = dateHourOrdinal(value, valueFormat, locale)
  if (exact !== null) {
    return exact
  }
  const day = valueDay(value, DEFAULT_DATE_FORMAT, locale)
  const ordinal = day ? dayOrdinal(day) : null
  return ordinal === null ? null : ordinal * 24 + (endOfDay ? 23 : 0)
}

/**
 * The initial day window: fixed when both bounds are set; otherwise refit
 * around the current values at 25%/75% (or an open half-window around today
 * when empty).
 */
export function initialDateWindow(options: {
  minBound: number | null
  maxBound: number | null
  from: number | null
  to: number | null
  today: number
  time?: boolean
}): DateSliderWindow {
  const { minBound, maxBound, from, to, today, time = false } = options
  const min = minBound ?? undefined
  const max = maxBound ?? undefined
  const tuning = dateRangeWindowTuning(time)
  if (min !== undefined && max !== undefined) {
    return (
      wholeDateWindow(
        refitRangeWindow({
          from: from ?? undefined,
          to: to ?? undefined,
          step: 1,
          min,
          max,
          tuning,
        }),
      ) ?? { min, max }
    )
  }
  if (from === null && to === null) {
    const half = tuning.openHalf ?? DATE_OPEN_HALF
    let low = min ?? today - half
    let high = max ?? today + half
    if (high <= low) {
      high = low + 1
    }
    return { min: Math.floor(low), max: Math.ceil(high) }
  }
  return (
    wholeDateWindow(
      refitRangeWindow({
        from: from ?? undefined,
        to: to ?? undefined,
        step: 1,
        min,
        max,
        tuning,
      }),
    ) ?? {
      min: Math.floor(today - (tuning.openHalf ?? DATE_OPEN_HALF)),
      max: Math.ceil(today + (tuning.openHalf ?? DATE_OPEN_HALF)),
    }
  )
}

/** Grow a remembered day window only when a value leaves it; fixed bounds hold. */
export function growDateWindow(
  previous: DateSliderWindow,
  minBound: number | null,
  maxBound: number | null,
  from: number | null,
  to: number | null,
  time = false,
): DateSliderWindow {
  if (minBound !== null && maxBound !== null) {
    return previous
  }
  const grown = growRangeWindow(
    previous,
    minBound ?? undefined,
    maxBound ?? undefined,
    1,
    from ?? undefined,
    to ?? undefined,
    dateRangeWindowTuning(time),
  )
  return grown === previous ? previous : (wholeDateWindow(grown) ?? previous)
}

/** Refit a day window around a manually committed range end. */
export function refitDateWindow(
  options: Omit<RangeSliderWindowFitOptions, 'step' | 'tuning'>,
  time = false,
): DateSliderWindow | null {
  const next = refitRangeWindow({
    ...options,
    step: 1,
    tuning: dateRangeWindowTuning(time),
  })
  // A bounded pair edited against its remembered window places both ends on
  // exact track ratios (which can be half-day boundaries); every open or
  // freshly framed window snaps outward to whole day/hour ordinals.
  const keepsPairPlacement =
    options.from !== undefined && options.to !== undefined && options.previous !== undefined
  return keepsPairPlacement ? next : wholeDateWindow(next)
}
