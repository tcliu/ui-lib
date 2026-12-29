import { snapSliderValue } from './slider-core'
import { grownWindow, openWindow, sliderWindowFor, type SliderWindow } from './slider-window'
import { dayFromOrdinal, dateValueForDay, dateValueOrdinal } from './date-range-core'
import { stepMultiplier } from './step-multiplier'

export interface DateInputSliderOptions {
  // Whether the field renders a slider; the whole domain no-ops while false.
  enabled: () => boolean
  value: () => string
  valueFormat: () => string
  time: () => boolean
  locale: () => string
  // Day-ordinal bounds and the reference day for open windows.
  min: () => number | undefined
  max: () => number | undefined
  origin: () => number
  // Commit a new ISO date/date-time value through the field.
  write: (value: string) => void
}

export interface DateInputSlider {
  get bounds(): SliderWindow
  get thumb(): number
  freeze: () => void
  release: () => void
  onKeydown: (event: KeyboardEvent) => void
  onInputValue: (raw: number) => void
}

/**
 * DateInput's single-thumb slider domain: the numeric `NumberInput` window
 * behavior (fixed bounds, open/grown window, frozen interaction, modifier
 * acceleration) tuned to whole UTC days, keeping a date-time field's clock.
 */
export function createDateInputSlider(options: DateInputSliderOptions): DateInputSlider {
  let frozen = $state<SliderWindow | null>(null)
  let remembered = $state<SliderWindow | null>(null)
  let domainKey: string | null = null

  function snapshot(): { min?: number; max?: number; step: 1 } {
    return { min: options.min(), max: options.max(), step: 1 }
  }

  function tuning() {
    return { openHalf: 15, openRadius: 15, origin: options.origin() }
  }

  function valueOrdinal(): number {
    const ordinal = dateValueOrdinal(options.value(), options.valueFormat(), options.locale())
    return ordinal ?? Number.NaN
  }

  const bounds = $derived.by(() => {
    if (!options.enabled()) {
      return { min: 0, max: 0 }
    }
    return sliderWindowFor(snapshot(), valueOrdinal(), frozen, remembered, tuning())
  })

  $effect(() => {
    if (!options.enabled()) {
      return
    }
    const next = snapshot()
    const key = `${next.min ?? ''}|${next.max ?? ''}`
    if (key !== domainKey) {
      domainKey = key
      frozen = null
      remembered = null
    }
    if (next.min !== undefined || next.max !== undefined) {
      return
    }
    if (frozen) {
      return
    }
    const value = valueOrdinal()
    if (Number.isNaN(value)) {
      return
    }
    const previous = remembered
    if (!previous) {
      remembered = openWindow(value, 1, tuning())
      return
    }
    const grown = grownWindow(previous, value, next, tuning())
    if (grown.min !== previous.min || grown.max !== previous.max) {
      remembered = grown
    }
  })

  const thumb = $derived.by(() => {
    const value = valueOrdinal()
    const next = Number.isNaN(value) ? (options.min() ?? options.origin()) : value
    return Math.min(bounds.max, Math.max(bounds.min, next))
  })

  function freeze(): void {
    frozen ??= bounds
  }

  function release(): void {
    frozen = null
  }

  function snap(value: number): number {
    return snapSliderValue(value, {
      min: options.min(),
      max: options.max(),
      step: 1,
      base: options.min() ?? options.origin(),
    })
  }

  function commit(value: number): void {
    const day = dayFromOrdinal(snap(value))
    options.write(
      dateValueForDay(day, options.value(), options.valueFormat(), options.time(), options.locale()),
    )
  }

  function clampToBounds(value: number): number {
    const min = options.min()
    const max = options.max()
    let next = value
    if (min !== undefined && next < min) {
      next = min
    }
    if (max !== undefined && next > max) {
      next = max
    }
    return next
  }

  function onKeydown(event: KeyboardEvent): void {
    freeze()
    const direction =
      event.key === 'ArrowUp' || event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowDown' || event.key === 'ArrowLeft'
          ? -1
          : 0
    if (direction === 0) {
      return
    }
    event.preventDefault()
    const factor = stepMultiplier(event)
    const current = valueOrdinal()
    const base = Number.isNaN(current) ? (options.min() ?? options.origin()) : current
    const next = clampToBounds(base + direction * factor)
    const snapped = snap(next)
    if (frozen) {
      const grown = grownWindow(frozen, snapped, snapshot(), tuning())
      if (grown.min !== frozen.min || grown.max !== frozen.max) {
        frozen = grown
        remembered = grown
      }
    }
    commit(snapped)
  }

  function onInputValue(raw: number): void {
    if (Number.isNaN(raw)) {
      return
    }
    commit(clampToBounds(raw))
  }

  return {
    get bounds() {
      return bounds
    },
    get thumb() {
      return thumb
    },
    freeze,
    release,
    onKeydown,
    onInputValue,
  }
}
