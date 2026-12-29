import { compareValues, todayIso } from './date-input-core'
import {
  dateBoundDay,
  dateBoundHourOrdinal,
  dateHourOrdinal,
  dateValueForDay,
  dateValueForHourOrdinal,
  dateValueOrdinal,
  dayFromOrdinal,
  dayOrdinal,
  growDateWindow,
  initialDateWindow,
  refitDateWindow,
} from './date-range-core'
import { projectSliderEnds } from './slider-core'

export interface DateRangeSliderOptions {
  from: () => string | undefined
  to: () => string | undefined
  min: () => string | undefined
  max: () => string | undefined
  step: () => number | undefined
  time: () => boolean
  valueFormat: () => string
  locale: () => string
  // Direct writes for slider moves (and inverted-pair normalization); the
  // normal path commits through the pair's swap/refit handlers.
  writeFrom: (value: string | undefined) => void
  writeTo: (value: string | undefined) => void
  commitFrom: (value: string | undefined, refitWindow: boolean) => void
  commitTo: (value: string | undefined, refitWindow: boolean) => void
}

/**
 * DateRange's dual-thumb slider domain: day/hour ordinal conversion, the
 * remembered/refitted day window that grows around open values, and the thumb
 * handlers (including inverted external pairs mapped to their physical ends).
 */
export function useDateRangeSlider(options: DateRangeSliderOptions) {
  const resolvedSliderStep = $derived.by(() => {
    const value = options.step()
    return value !== undefined && Number.isFinite(value) && value > 0
      ? value
      : options.time()
        ? 24
        : 1
  })
  // Sub-day steps operate in whole hours; day-or-larger steps stay in day
  // ordinals so a time value's clock is preserved while stepping whole days.
  const hourlySlider = $derived(options.time() && resolvedSliderStep < 24)
  const stepValue = $derived(
    hourlySlider ? resolvedSliderStep : options.time() ? resolvedSliderStep / 24 : resolvedSliderStep,
  )

  // The slider works in whole day ordinals for dates and day-granularity time
  // steps, and whole hour ordinals for sub-day time steps.
  function valueOrdinal(value: string | undefined): number | null {
    if (!value) {
      return null
    }
    const format = options.valueFormat()
    const locale = options.locale()
    return hourlySlider
      ? dateHourOrdinal(value, format, locale)
      : dateValueOrdinal(value, format, locale)
  }

  function boundOrdinal(value: string | undefined, endOfDay: boolean): number | null {
    if (!value) {
      return null
    }
    const format = options.valueFormat()
    const locale = options.locale()
    if (hourlySlider) {
      return dateBoundHourOrdinal(value, format, locale, endOfDay)
    }
    const day = dateBoundDay(value, format, locale)
    return day ? dayOrdinal(day) : null
  }

  function sliderValueForOrdinal(ordinal: number, current: string | undefined): string {
    const format = options.valueFormat()
    const locale = options.locale()
    return hourlySlider
      ? dateValueForHourOrdinal(ordinal, current ?? '', format, locale)
      : dateValueForDay(dayFromOrdinal(ordinal), current ?? '', format, options.time(), locale)
  }

  const fromOrdinal = $derived(valueOrdinal(options.from()))
  const toOrdinal = $derived(valueOrdinal(options.to()))
  const minOrdinal = $derived(boundOrdinal(options.min(), false))
  const maxOrdinal = $derived(boundOrdinal(options.max(), true))
  const todayBase = dayOrdinal(todayIso()) ?? 0
  const today = $derived(hourlySlider ? todayBase * 24 : todayBase)
  const boundsKey = $derived(
    `${minOrdinal ?? ''}|${maxOrdinal ?? ''}|${hourlySlider ? 'h' : 'd'}`,
  )
  const initialWindow = $derived(
    initialDateWindow({
      minBound: minOrdinal,
      maxBound: maxOrdinal,
      from: fromOrdinal,
      to: toOrdinal,
      today,
      time: hourlySlider,
    }),
  )
  let rememberedWindow = $state<{ key: string; min: number; max: number } | null>(null)
  const dayDomain = $derived(
    rememberedWindow && rememberedWindow.key === boundsKey
      ? { min: rememberedWindow.min, max: rememberedWindow.max }
      : initialWindow,
  )

  const sliderEnds = $derived(
    projectSliderEnds(
      fromOrdinal ?? undefined,
      toOrdinal ?? undefined,
      dayDomain.min,
      dayDomain.max,
    ),
  )
  const sliderValues = $derived([sliderEnds.from, sliderEnds.to])

  function currentWindow(): { min: number; max: number } {
    return rememberedWindow && rememberedWindow.key === boundsKey
      ? rememberedWindow
      : initialWindow
  }

  function refit(
    nextFrom: string | undefined,
    nextTo: string | undefined,
    edited?: 'from' | 'to',
  ) {
    const next = refitDateWindow(
      {
        from: valueOrdinal(nextFrom) ?? undefined,
        to: valueOrdinal(nextTo) ?? undefined,
        previous: currentWindow(),
        min: minOrdinal ?? undefined,
        max: maxOrdinal ?? undefined,
        edited,
      },
      hourlySlider,
    )
    if (next) {
      rememberedWindow = { key: boundsKey, min: next.min, max: next.max }
    }
  }

  $effect(() => {
    const base = currentWindow()
    const next = growDateWindow(
      base,
      minOrdinal,
      maxOrdinal,
      fromOrdinal,
      toOrdinal,
      hourlySlider,
    )
    if (
      !rememberedWindow ||
      rememberedWindow.key !== boundsKey ||
      rememberedWindow.min !== next.min ||
      rememberedWindow.max !== next.max
    ) {
      rememberedWindow = { key: boundsKey, min: next.min, max: next.max }
    }
  })

  function invertedBounds(): boolean {
    const from = options.from()
    const to = options.to()
    if (!from || !to) {
      return false
    }
    return compareValues(from, to, options.valueFormat(), options.locale()) === 1
  }

  function handleSliderFrom(next: number) {
    if (next <= dayDomain.min) {
      if (invertedBounds()) {
        const upper = options.from()
        options.writeFrom(undefined)
        options.writeTo(upper)
      } else {
        options.commitFrom(undefined, false)
      }
      return
    }
    if (invertedBounds()) {
      options.writeTo(sliderValueForOrdinal(next, options.to()))
      return
    }
    options.commitFrom(sliderValueForOrdinal(next, options.from()), false)
  }

  function handleSliderTo(next: number) {
    if (next >= dayDomain.max) {
      if (invertedBounds()) {
        const lower = options.to()
        options.writeFrom(lower)
        options.writeTo(undefined)
      } else {
        options.commitTo(undefined, false)
      }
      return
    }
    if (invertedBounds()) {
      options.writeFrom(sliderValueForOrdinal(next, options.from()))
      return
    }
    options.commitTo(sliderValueForOrdinal(next, options.to()), false)
  }

  function handleSliderValues(next: number[], changedIndex: number) {
    const value = next[changedIndex]
    if (value === undefined) {
      return
    }
    if (changedIndex === 0) {
      handleSliderFrom(value)
    } else {
      handleSliderTo(value)
    }
  }

  return {
    get stepValue() {
      return stepValue
    },
    get dayDomain() {
      return dayDomain
    },
    get sliderValues() {
      return sliderValues
    },
    refit,
    handleSliderValues,
  }
}
