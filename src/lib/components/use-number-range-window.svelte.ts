import {
  growRangeWindow,
  initialRangeWindow,
  refitRangeWindow,
  type NumberRangeDomain,
  type RangeSliderWindow,
} from './number-range-core'

export interface NumberRangeWindowOptions {
  min: () => number | undefined
  max: () => number | undefined
  step: () => number | undefined
  from: () => number | undefined
  to: () => number | undefined
}

/**
 * NumberRange's domain and remembered slider window: derives the initial
 * window around the current bounds, grows an open window to contain values as
 * they move, and refits it around manually committed fields.
 */
export function useNumberRangeWindow(options: NumberRangeWindowOptions) {
  const minBound = $derived.by(() => {
    const value = options.min()
    return value !== undefined && Number.isFinite(value) ? value : undefined
  })
  const maxBound = $derived.by(() => {
    const value = options.max()
    return value !== undefined && Number.isFinite(value) ? value : undefined
  })
  const resolvedStep = $derived.by(() => {
    const value = options.step()
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1
  })
  const boundsKey = $derived(`${minBound ?? ''}|${maxBound ?? ''}|${resolvedStep}`)
  const initialDomain = $derived.by(() => {
    const raw = initialRangeWindow(
      minBound,
      maxBound,
      resolvedStep,
      options.from(),
      options.to(),
    )
    if (minBound !== undefined && maxBound !== undefined) {
      return raw
    }
    // Frame the very first render (including SSR) at 25%/75% so the handles
    // never jump after mount; with no values yet, keep the raw open window.
    return (
      refitRangeWindow({
        from: options.from(),
        to: options.to(),
        step: resolvedStep,
        min: minBound,
        max: maxBound,
      }) ?? raw
    )
  })
  let rememberedWindow = $state<{ key: string; min: number; max: number } | null>(null)
  const domain: NumberRangeDomain = $derived.by(() => {
    const current =
      rememberedWindow && rememberedWindow.key === boundsKey
        ? rememberedWindow
        : initialDomain
    return { min: current.min, max: current.max, step: resolvedStep, base: minBound ?? 0 }
  })

  function currentWindow(): RangeSliderWindow {
    return rememberedWindow && rememberedWindow.key === boundsKey
      ? rememberedWindow
      : initialDomain
  }

  // Grow an open slider window to keep both values in view, preserving any
  // explicit bounds; a fully bounded domain stays fixed.
  $effect(() => {
    if (minBound !== undefined && maxBound !== undefined) {
      if (rememberedWindow !== null) {
        rememberedWindow = null
      }
      return
    }
    const key = boundsKey
    const base =
      rememberedWindow && rememberedWindow.key === key ? rememberedWindow : initialDomain
    const next = growRangeWindow(
      base,
      minBound,
      maxBound,
      resolvedStep,
      options.from(),
      options.to(),
    )
    if (
      !rememberedWindow ||
      rememberedWindow.key !== key ||
      next.min !== rememberedWindow.min ||
      next.max !== rememberedWindow.max
    ) {
      rememberedWindow = { key, min: next.min, max: next.max }
    }
  })

  // Each valid manual edit re-frames the window: only the edited end moves to
  // its target quarter (25% for min, 75% for max) while the other end keeps
  // its track position.
  function refit(
    nextFrom: number | undefined,
    nextTo: number | undefined,
    edited?: 'from' | 'to',
    current = currentWindow(),
  ) {
    if (minBound !== undefined && maxBound !== undefined) {
      return
    }
    const next = refitRangeWindow({
      from: nextFrom,
      to: nextTo,
      step: resolvedStep,
      previous: current,
      min: minBound,
      max: maxBound,
      edited,
    })
    if (next) {
      rememberedWindow = { key: boundsKey, min: next.min, max: next.max }
    }
  }

  return {
    get minBound() {
      return minBound
    },
    get maxBound() {
      return maxBound
    },
    get step() {
      return resolvedStep
    },
    get domain() {
      return domain
    },
    currentWindow,
    refit,
  }
}
