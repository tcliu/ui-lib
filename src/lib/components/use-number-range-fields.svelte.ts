import { untrack } from 'svelte'
import {
  formatRangeNumber,
  parseRangeNumber,
  type RangeSliderWindow,
} from './number-range-core'
import { snapSliderRangeValue } from './slider-core'

export interface NumberRangeFieldsOptions {
  from: () => number | undefined
  to: () => number | undefined
  min: () => number | undefined
  max: () => number | undefined
  step: () => number
  interactive: () => boolean
  setFrom: (value: number | undefined) => void
  setTo: (value: number | undefined) => void
  refit: (
    nextFrom: number | undefined,
    nextTo: number | undefined,
    edited?: 'from' | 'to',
    current?: RangeSliderWindow,
  ) => void
  currentWindow: () => RangeSliderWindow
}

/**
 * NumberRange's two editable field drafts: keep the exact typed string while
 * the numeric props stay parsed, sync external prop changes into the drafts
 * without overwriting this component's own echo, and commit/clamp/snap on blur.
 */
export function useNumberRangeFields(options: NumberRangeFieldsOptions) {
  let minText = $state(untrack(() => formatRangeNumber(options.from())))
  let maxText = $state(untrack(() => formatRangeNumber(options.to())))
  let lastFrom = untrack(() => options.from())
  let lastTo = untrack(() => options.to())

  $effect(() => {
    const value = options.from()
    if (value !== lastFrom) {
      lastFrom = value
      minText = formatRangeNumber(value)
    }
  })

  $effect(() => {
    const value = options.to()
    if (value !== lastTo) {
      lastTo = value
      maxText = formatRangeNumber(value)
    }
  })

  function emitFrom(next: number | undefined) {
    lastFrom = next
    options.setFrom(next)
  }

  function emitTo(next: number | undefined) {
    lastTo = next
    options.setTo(next)
  }

  function withinBounds(value: number): boolean {
    const min = options.min()
    const max = options.max()
    return (min === undefined || value >= min) && (max === undefined || value <= max)
  }

  function snapOrderedField(value: number, opposite: number | undefined, end: 'from' | 'to'): number {
    const min = options.min()
    const max = options.max()
    return snapSliderRangeValue(value, opposite, end, {
      min,
      max,
      step: options.step(),
      base: min ?? 0,
    })
  }

  function writeMinText(next: string) {
    minText = next
    const parsed = parseRangeNumber(next)
    const to = options.to()
    if (parsed === undefined) {
      // Only an emptied field clears immediately; a non-numeric draft (a
      // lone '-' or '.') stays editable until the blur/Enter commit.
      if (next.trim() === '' && options.from() !== undefined) {
        emitFrom(undefined)
        options.refit(undefined, to, 'from')
      }
      return
    }
    // Leave an out-of-order or out-of-bounds entry as a draft so the user can
    // keep typing; the blur/Enter commit clamps and snaps it.
    if (to !== undefined && parsed > to) {
      return
    }
    if (!withinBounds(parsed)) {
      return
    }
    if (parsed === options.from()) {
      return
    }
    const window = options.currentWindow()
    emitFrom(parsed)
    options.refit(parsed, to, 'from', window)
  }

  function writeMaxText(next: string) {
    maxText = next
    const parsed = parseRangeNumber(next)
    const from = options.from()
    if (parsed === undefined) {
      if (next.trim() === '' && options.to() !== undefined) {
        emitTo(undefined)
        options.refit(from, undefined, 'to')
      }
      return
    }
    if (from !== undefined && parsed < from) {
      return
    }
    if (!withinBounds(parsed)) {
      return
    }
    if (parsed === options.to()) {
      return
    }
    const window = options.currentWindow()
    emitTo(parsed)
    options.refit(from, parsed, 'to', window)
  }

  function commitMinField() {
    if (!options.interactive()) {
      return
    }
    const parsed = parseRangeNumber(minText)
    const to = options.to()
    const next =
      parsed === undefined ? undefined : snapOrderedField(parsed, to, 'from')
    if (next === undefined) {
      if (minText !== '') {
        minText = ''
      }
    } else if (next !== parsed) {
      minText = formatRangeNumber(next)
    }
    if (next !== options.from()) {
      emitFrom(next)
      options.refit(next, to, 'from')
    }
  }

  function commitMaxField() {
    if (!options.interactive()) {
      return
    }
    const parsed = parseRangeNumber(maxText)
    const from = options.from()
    const next =
      parsed === undefined ? undefined : snapOrderedField(parsed, from, 'to')
    if (next === undefined) {
      if (maxText !== '') {
        maxText = ''
      }
    } else if (next !== parsed) {
      maxText = formatRangeNumber(next)
    }
    if (next !== options.to()) {
      emitTo(next)
      options.refit(from, next, 'to')
    }
  }

  function handleFieldKeydown(event: KeyboardEvent) {
    if (!options.interactive()) {
      return
    }
    if (event.key === 'Enter' && event.currentTarget instanceof HTMLInputElement) {
      event.currentTarget.blur()
    }
  }

  function writeFromSlider(next: number | undefined) {
    minText = formatRangeNumber(next)
    if (next !== options.from()) {
      emitFrom(next)
    }
  }

  function writeToSlider(next: number | undefined) {
    maxText = formatRangeNumber(next)
    if (next !== options.to()) {
      emitTo(next)
    }
  }

  function resetBounds(nextFrom: number | undefined, nextTo: number | undefined) {
    minText = formatRangeNumber(nextFrom)
    maxText = formatRangeNumber(nextTo)
    const fromChanged = nextFrom !== options.from()
    const toChanged = nextTo !== options.to()
    if (fromChanged) {
      emitFrom(nextFrom)
    }
    if (toChanged) {
      emitTo(nextTo)
    }
    if (fromChanged || toChanged) {
      options.refit(nextFrom, nextTo)
    }
  }

  return {
    get minText() {
      return minText
    },
    get maxText() {
      return maxText
    },
    writeMinText,
    writeMaxText,
    commitMinField,
    commitMaxField,
    handleFieldKeydown,
    writeFromSlider,
    writeToSlider,
    resetBounds,
  }
}
