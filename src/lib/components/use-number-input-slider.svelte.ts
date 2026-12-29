import { grownWindow, openWindow, sliderWindowFor, type SliderWindow } from './number-input-core'

interface NumberInputSliderDomain {
  // The parsed numeric field value (NaN while empty or unparseable).
  value: () => number
  min: () => number | undefined
  max: () => number | undefined
  step: () => number | undefined
}

export interface NumberInputSliderOptions {
  // Whether the field renders a slider; the whole domain no-ops while false.
  enabled: () => boolean
  domain: NumberInputSliderDomain
  // Snap a stepped value onto the field's step grid.
  snap: (value: number) => number
  // The acceleration factor for a keydown's held modifiers.
  multiplier: (event: KeyboardEvent) => number
  // Commit a slider value through the text field.
  write: (value: number) => void
}

export interface NumberInputSlider {
  get bounds(): SliderWindow
  get thumb(): number
  get frozen(): SliderWindow | null
  freeze: () => void
  release: () => void
  onKeydown: (event: KeyboardEvent) => void
  onInputValue: (raw: number) => void
}

/**
 * The slider domain state machine. The track freezes for a whole interaction
 * (pointerdown/focus until pointerup/blur) so the thumb maps linearly instead
 * of compounding, and an open window grows only when a value leaves it. A
 * domain change (bounds or step) discards the remembered window.
 */
export function createNumberInputSlider(options: NumberInputSliderOptions): NumberInputSlider {
  const { enabled, domain, snap, multiplier, write } = options

  let frozen = $state<SliderWindow | null>(null)
  let remembered = $state<SliderWindow | null>(null)
  let domainKey: string | null = null

  function domainSnapshot(): { min?: number; max?: number; step?: number } {
    return { min: domain.min(), max: domain.max(), step: domain.step() }
  }

  const bounds = $derived.by(() => {
    if (!enabled()) {
      return { min: 0, max: 0 }
    }
    return sliderWindowFor(domainSnapshot(), domain.value(), frozen, remembered)
  })

  // Keep the open window current while the field is not frozen. Gated on the
  // slider so a field without one never runs this per keystroke.
  $effect(() => {
    if (!enabled()) {
      return
    }
    const next = domainSnapshot()
    const key = `${next.min ?? ''}|${next.max ?? ''}|${next.step ?? ''}`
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
    const value = domain.value()
    if (Number.isNaN(value)) {
      return
    }
    const previous = remembered
    if (!previous) {
      remembered = openWindow(value, next.step)
      return
    }
    const grown = grownWindow(previous, value, next)
    if (grown.min !== previous.min || grown.max !== previous.max) {
      remembered = grown
    }
  })

  // Keep the thumb inside the track and re-apply it when the track grows, so a
  // stepper or typed value that leaves the window lands on the new range.
  const thumb = $derived.by(() => {
    const value = domain.value()
    const next = Number.isNaN(value) ? (domain.min() ?? 0) : value
    return Math.min(bounds.max, Math.max(bounds.min, next))
  })

  function freeze(): void {
    frozen ??= bounds
  }

  function release(): void {
    frozen = null
  }

  function stepped(current: number, direction: 1 | -1, factor: number): number {
    const { min, max, step } = domainSnapshot()
    const base = Number.isNaN(current) ? (min ?? 0) : current
    let next = base + direction * (step ?? 1) * factor
    if (min !== undefined && next < min) {
      next = min
    }
    if (max !== undefined && next > max) {
      next = max
    }
    return snap(next)
  }

  // Arrow keys always step through `stepped()` so the field's grid origin
  // (including an explicit `snapBase`) and its acceleration apply instead of
  // the native range input's min-anchored stepping. Home/End and Page keys
  // mirror the native range when the track renders continuous (`step="any"`).
  function onKeydown(event: KeyboardEvent): void {
    freeze()
    const key = event.key
    const current = domain.value()
    const { min, max } = domainSnapshot()
    let next: number
    if (key === 'ArrowUp' || key === 'ArrowRight' || key === 'ArrowDown' || key === 'ArrowLeft') {
      const direction = key === 'ArrowUp' || key === 'ArrowRight' ? 1 : -1
      next = stepped(current, direction, multiplier(event))
    } else if (key === 'PageUp' || key === 'PageDown') {
      const direction = key === 'PageUp' ? 1 : -1
      next = stepped(current, direction, multiplier(event) * 10)
    } else if (key === 'Home') {
      next = snap(min ?? bounds.min)
    } else if (key === 'End') {
      next = snap(max ?? bounds.max)
    } else {
      return
    }
    event.preventDefault()
    if (frozen) {
      const grown = grownWindow(frozen, next, domainSnapshot())
      if (grown.min !== frozen.min || grown.max !== frozen.max) {
        frozen = grown
        remembered = grown
      }
    }
    write(next)
  }

  function onInputValue(raw: number): void {
    if (Number.isNaN(raw)) {
      return
    }
    const { min, max } = domainSnapshot()
    let next = raw
    if (min !== undefined && next < min) {
      next = min
    }
    if (max !== undefined && next > max) {
      next = max
    }
    write(snap(next))
  }

  return {
    get bounds() {
      return bounds
    },
    get thumb() {
      return thumb
    },
    get frozen() {
      return frozen
    },
    freeze,
    release,
    onKeydown,
    onInputValue,
  }
}
