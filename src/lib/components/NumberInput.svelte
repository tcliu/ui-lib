<script module lang="ts">
  import { TEXT_INPUT_RATIOS } from './text-input-metrics'

  // The field's ratios plus the stepper column's own metrics, so one partial
  // object tunes the whole control.
  export const NUMBER_INPUT_RATIOS = {
    ...TEXT_INPUT_RATIOS,
    // The stepper column needs a narrower box than the plain text field: keep
    // a compact 10 × size (160px at md) while the shared text-field width sits
    // at 11.1375.
    width: 10,
    stepperIcon: 0.6,
    stepperGutter: 1.25,
    stepperRadius: 0.375,
    sliderHeight: 0.75,
    sliderGap: 0.25,
  }
  export type NumberInputRatios = typeof NUMBER_INPUT_RATIOS
  export type NumberInputRatioOverrides = Partial<NumberInputRatios>
</script>

<script lang="ts">
  import ChevronUpIcon from '#lib/icons/ChevronUpIcon.svelte'
  import ChevronDownIcon from '#lib/icons/ChevronDownIcon.svelte'
  import TextInput from './TextInput.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { fieldOverrides, type TextInputRatioOverrides } from './text-input-metrics'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps, TextEntryProps } from './field-props'
  import { createNumberInputSlider } from './use-number-input-slider.svelte'
  const i18n = getI18nContext()

  interface Props extends ClearableProps, FieldChromeProps<NumberInputRatioOverrides>, TextEntryProps {
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    // Replaces the whole input class string (the override owns the metrics).
    inputClass?: string
    // Extra classes appended after the base (or the inputClass override).
    className?: string
    // Bindable native input element.
    inputRef?: HTMLInputElement | null
    // Native input plumbing, forwarded to the shared text field.
    name?: string
    required?: boolean
    readonly?: boolean
    // Renders the stepper buttons. Hiding them leaves the box untouched — the
    // bordered field keeps its chrome and metrics — so a stepless field is
    // `showControls={false}` plus whatever outline the caller wants.
    showControls?: boolean
    // Caret placement on focus and single click: the default keeps the browser's
    // caret at the clicked position; this puts it after the last character, for
    // a field whose whole value is replaced by typing (a page jump). Double-,
    // triple-, and drag-selections stay so the value can still be highlighted.
    caretAtEnd?: boolean
    // Inline style forwarded to the native input, for a caller that sizes the
    // field itself (runtime widths must not be utilities).
    inputStyle?: string
    id?: string
    ariaLabel: string
    incrementLabel?: string
    decrementLabel?: string
    // Renders a range slider under the box for scrubbing a long numeric
    // range. A fully bounded field (min and max) uses its fixed range; an
    // unbounded field starts with a half-width from its first value (zero or
    // empty starts at ±100), keeps that window while the value stays inside
    // it, and grows it as soon as the value falls outside it — typing
    // included. The track freezes from `pointerdown` or `focus` until
    // `pointerup` or `blur`, so the thumb maps linearly instead of
    // compounding; a floor-only field anchors at its minimum and doubles
    // upward, and a ceiling-only field anchors at zero and doubles outward,
    // capped at max.
    slider?: boolean
    // The steppers own the field's right edge, so `clearPlacement` `auto`
    // renders the clear outside the input (an explicit `inside` sits left of
    // the steppers instead of over them).
    onkeydown?: (event: KeyboardEvent) => void
    oninput?: (event: Event) => void
    onblur?: (event: FocusEvent) => void
  }

  let {
    value = $bindable(),
    defaultValue,
    min,
    max,
    step = 1,
    placeholder,
    disabled = false,
    inputClass,
    className = '',
    inputRef = $bindable(null),
    name,
    required = false,
    readonly = false,
    textAlign,
    showControls = true,
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    caretAtEnd = false,
    inputStyle,
    id,
    ariaLabel,
    size = 'md',
    ratios,
    incrementLabel,
    decrementLabel,
    slider = false,
    clearable = false,
    clearLabel,
    clearPlacement = 'auto',
    onClear,
    onkeydown,
    oninput,
    onblur,
  }: Props = $props()

  // The input box rides TextInput's shared base metrics; the stepper glyph and
  // the gutter that clears it are the only metrics NumberInput adds. The glyph
  // rides a trimmed share of the slot rather than the whole of it, so the
  // steppers read lighter than the value beside them while still scaling.
  const resolvedRatios = $derived({ ...NUMBER_INPUT_RATIOS, ...ratios })
  // The stepper gap keeps 75% of the field's horizontal padding, so a
  // right-aligned value sits slightly closer to the steppers than a
  // left-aligned value sits to the border.
  const STEPPER_GAP_SHARE = 0.75
  // Embedded hands the box to the caller, so the default width applies to the
  // bordered field only; `fullWidth` is the opt-out either way.
  const embedded = $derived(variant === 'embedded')
  const numMetrics = $derived(
    dimensionMetrics(size, {
      icon: resolvedRatios.stepperIcon,
      padRight: resolvedRatios.stepperGutter,
      width: resolvedRatios.width,
      gap: resolvedRatios.padX * STEPPER_GAP_SHARE,
      radius: resolvedRatios.stepperRadius,
      sliderHeight: resolvedRatios.sliderHeight,
      sliderGap: resolvedRatios.sliderGap,
    }),
  )
  // A bordered field keeps its compact default box; `max-width` lets a narrow
  // cell (the props table's Value column at its floor) shrink it instead of
  // painting into the next column. `fullWidth` hands the width back to the row,
  // and a caller replacing the input metrics/sizing owns it.
  const defaultWidth = $derived(!embedded && !fullWidth && !inputClass && !inputStyle)
  const numStyle = $derived(
    `${sizeVarStyle('num', numMetrics)}${defaultWidth ? ';width:var(--num-width);max-width:100%' : ''}`,
  )
  const fieldRatios: TextInputRatioOverrides = $derived(fieldOverrides(resolvedRatios))

  // A trailing stepper column is overlaid on the input's right gutter, so the
  // box keeps exactly TextInput's height instead of growing to the steppers.
  // The gutter is a standalone literal the scanner can extract: glued to the
  // following interpolation it was never emitted, and the digits rendered
  // under the steppers.
  const STEPPER_GUTTER_CLASS = 'pr-[var(--num-pad-right)]'
  const framedClass = $derived(
    [showControls ? STEPPER_GUTTER_CLASS : '', className].filter(Boolean).join(' '),
  )
  // Embedded: the caller owns the whole visual (Pagination sizes it), so the
  // field is embedded in it — no chrome of its own, only the input plumbing.
  // The caller also owns the text color, so the field never competes with the
  // caller's className on equal-specificity utilities.
  const bareClass = $derived(
    `flex-1 transition disabled:opacity-40 motion-reduce:transition-none${className ? ` ${className}` : ''}`,
  )
  // The reserved gutter ends exactly where the stepper column begins, so the
  // inline inset adds 75% of the field's horizontal padding on top of it: a
  // right-aligned value sits slightly closer to the steppers than a
  // left-aligned value sits to the border. A caller's own style stays last so
  // it can still override.
  const stepperInsetStyle = $derived(
    showControls ? 'padding-right:calc(var(--num-pad-right) + var(--num-gap))' : '',
  )
  const resolvedInputStyle = $derived([stepperInsetStyle, inputStyle].filter(Boolean).join(';'))

  // Derived (not plain consts) so locale switches re-resolve the labels.
  const resolvedIncrementLabel = $derived(incrementLabel ?? i18n.t('number.increment'))
  const resolvedDecrementLabel = $derived(decrementLabel ?? i18n.t('number.decrement'))

  // An explicit `inside` clear must sit left of the steppers, not over them.
  // The stepper gutter (plus its gap) is published as `--input-clear-offset`
  // for TextInput's clear affordance to consume (TextInput reserves both
  // gutters in the input); `auto` already renders outside while the steppers
  // are present.
  const wrapperStyle = $derived(
    clearable && clearPlacement === 'inside' && showControls
      ? '--input-clear-offset:calc(var(--num-pad-right) + var(--num-gap))'
      : undefined,
  )

  let pointerFocused = false
  let focused = false
  let wheelDelta = 0

  // Wheel deltas arrive as pixels (deltaMode 0), lines (1), or pages (2);
  // normalize the latter two to a pixel-equivalent scale.
  const WHEEL_PIXELS_PER_UNIT = 100
  // Accumulate to a threshold so a trackpad's stream of small deltas steps
  // once per gesture instead of racing through values, while a single mouse
  // notch (100px) steps once.
  const WHEEL_DELTA_THRESHOLD = 50
  // One modifier turns an Arrow, wheel, or stepper gesture into ten steps, two
  // into a hundred, and all three into a thousand, so a long range is reachable
  // without repeating it. The nudge is internal: every field steps the same way,
  // and the accelerated value keeps the single step's clamp, snapping, and
  // decimals.
  const STEP_MULTIPLIER = 10
  const DOUBLE_STEP_MULTIPLIER = STEP_MULTIPLIER * 10
  const MAX_STEP_MULTIPLIER = DOUBLE_STEP_MULTIPLIER * 10

  function stepMultiplier(event: {
    ctrlKey: boolean
    altKey: boolean
    shiftKey: boolean
  }): number {
    const modifiers =
      Number(event.ctrlKey) + Number(event.altKey) + Number(event.shiftKey)
    if (modifiers >= 3) return MAX_STEP_MULTIPLIER
    if (modifiers === 2) return DOUBLE_STEP_MULTIPLIER
    return modifiers === 1 ? STEP_MULTIPLIER : 1
  }

  export function focus() {
    inputRef?.focus()
  }

  function handleFocus(event: FocusEvent) {
    focused = true
    if (caretAtEnd) {
      const input = event.currentTarget as HTMLInputElement
      // Deferred so it lands after the browser's own caret placement on a
      // pointer press while still covering a keyboard focus (no click).
      queueMicrotask(() => {
        if (focused) placeCaretAtEnd(input)
      })
      return
    }
    moveCaretToEndIfKeyboardFocus(event)
  }

  function placeCaretAtEnd(input: HTMLInputElement) {
    const end = input.value.length
    input.setSelectionRange(end, end)
  }

  // A click on an already-focused field fires no focus event, so the caret is
  // placed here too; the click runs after the browser's caret placement, so it
  // wins over the clicked position. Only a plain single click moves the caret:
  // a double/triple click or a drag-select leaves its selection intact.
  function handleClick(event: MouseEvent) {
    if (!caretAtEnd || event.detail !== 1) return
    const input = event.currentTarget as HTMLInputElement
    if (input.selectionStart !== input.selectionEnd) return
    placeCaretAtEnd(input)
  }

  function moveCaretToEndIfKeyboardFocus(event: FocusEvent) {
    const input = event.currentTarget as HTMLInputElement
    if (pointerFocused) {
      pointerFocused = false
      return
    }
    queueMicrotask(() => {
      if (!focused) return
      placeCaretAtEnd(input)
    })
  }

  // A caller may show a grouped value (`25,291.00`). `parseFloat` stops at the
  // first comma, so strip grouping separators before reading the number; the
  // field's own text always uses a dot decimal.
  function parseValue(text: string): number {
    return Number.parseFloat(text.replace(/,/g, ''))
  }

  const currentValue = $derived(parseValue(value))
  const isAtMax = $derived(max !== undefined && !Number.isNaN(currentValue) && currentValue >= max)
  const isAtMin = $derived(min !== undefined && !Number.isNaN(currentValue) && currentValue <= min)
  const inputType = $derived(step !== undefined && !Number.isInteger(step) ? 'decimal' : 'numeric')

  function stepDecimals() {
    if (step === undefined) return 0
    const s = String(step)
    if (s.includes('e-')) {
      const parts = s.split('e-')
      return Number(parts[1] ?? 0)
    }
    const dot = s.indexOf('.')
    return dot === -1 ? 0 : s.length - dot - 1
  }

  // Decimal places the field's own text carries, so writing a value back never
  // rounds away digits the entry already shows.
  function textDecimals(text: string): number {
    const dot = text.indexOf('.')
    return dot === -1 ? 0 : text.length - dot - 1
  }

  // A value the field writes keeps `max(step, value)` decimals: the step pads a
  // coarser value (`1` with `0.5` renders `1.0`) and a finer value keeps its
  // digits (`1.25` stepped by `0.5` renders `1.75`) instead of rounding to the
  // step. `toFixed` caps at 100 places.
  function formatValue(num: number, current: string): string {
    const decimals = Math.min(100, Math.max(stepDecimals(), textDecimals(current)))
    return decimals > 0 ? num.toFixed(decimals) : String(num)
  }

  function snapToStep(val: number): number {
    if (step === undefined || min === undefined) return val
    const decimals = stepDecimals()
    const steps = Math.round((val - min) / step)
    const snapped = min + steps * step
    const clampedSnap = max !== undefined ? Math.min(max, Math.max(min, snapped)) : snapped
    return Number(clampedSnap.toFixed(decimals))
  }

  // A typed entry clamps as soon as another digit could not bring it back into
  // range: an entry past the max is stuck once it is non-negative (digits only
  // widen it), and one below the min once it is negative or once the next
  // multiple of ten already overshoots the max. A positive entry under the min
  // may still be the prefix of a valid number (`50` under `min: 10`), so it
  // waits for blur or a step, which keep their own clamps.
  function clampTyped(text: string): string {
    const parsed = Number.parseFloat(text)
    if (Number.isNaN(parsed)) return text
    if (max !== undefined && parsed > max && parsed >= 0) return String(max)
    const stuckBelow = parsed < 0 || (max !== undefined && parsed * 10 > max)
    if (min !== undefined && parsed < min && stuckBelow) return String(min)
    return text
  }

  function handleInput(event: Event) {
    if (readonly) return
    const input = event.target as HTMLInputElement
    let newValue = input.value.replace(/[^0-9.-]/g, '')

    if (min !== undefined && min >= 0) {
      newValue = newValue.replace(/-/g, '')
    }

    const decimalCount = (newValue.match(/\./g) || []).length
    if (decimalCount > 1) {
      newValue = newValue.replace(/\.(?=.*\.)/g, '')
    }

    if (newValue.indexOf('-') > 0) {
      newValue = newValue.replace(/-/g, '')
    }

    newValue = clampTyped(newValue)
    input.value = newValue
    value = newValue
  }

  function handleBlur(event: FocusEvent) {
    focused = false
    wheelDelta = 0
    if (readonly) {
      onblur?.(event)
      return
    }
    const input = event.target as HTMLInputElement
    const text = input.value
    const numValue = parseValue(text)
    if (text === '' || Number.isNaN(numValue)) {
      onblur?.(event)
      return
    }
    let clamped = numValue
    if (min !== undefined && clamped < min) {
      clamped = min
    }
    if (max !== undefined && clamped > max) {
      clamped = max
    }
    const next = formatValue(snapToStep(clamped), text)
    if (next !== text) {
      input.value = next
      value = next
    }
    onblur?.(event)
  }

  function adjust(direction: 1 | -1, multiplier = 1) {
    if (disabled || readonly) {
      return
    }
    const current = parseValue(value)
    const base = Number.isNaN(current) ? (min ?? 0) : current
    let next = base + direction * step * multiplier
    if (min !== undefined && next < min) {
      next = min
    }
    if (max !== undefined && next > max) {
      next = max
    }
    next = snapToStep(next)
    const nextStr = formatValue(next, value)
    value = nextStr
    if (inputRef) {
      inputRef.value = nextStr
      inputRef.dispatchEvent(new Event('input', { bubbles: true }))
      inputRef.focus()
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    const multiplier = stepMultiplier(event)
    if (!readonly && event.key === 'ArrowUp') {
      event.preventDefault()
      adjust(1, multiplier)
    } else if (!readonly && event.key === 'ArrowDown') {
      event.preventDefault()
      adjust(-1, multiplier)
    }
    onkeydown?.(event)
  }

  function handleWheel(event: WheelEvent) {
    if (!focused || disabled || readonly) return
    // Pinch-zoom arrives as a ctrl-modified wheel; leave it to the browser.
    if (event.ctrlKey) return
    // Browsers report a shifted wheel as a horizontal delta, so read the axis
    // that actually moved: while the field is focused, Shift accelerates its
    // step instead of scrolling the page sideways.
    const delta = event.deltaY !== 0 ? event.deltaY : event.shiftKey ? event.deltaX : 0
    if (delta === 0) return
    // Own the wheel while focused so the page does not scroll instead of the
    // field stepping.
    event.preventDefault()
    wheelDelta += event.deltaMode === 0 ? delta : delta * WHEEL_PIXELS_PER_UNIT
    if (Math.abs(wheelDelta) < WHEEL_DELTA_THRESHOLD) return
    const direction = wheelDelta < 0 ? 1 : -1
    wheelDelta = 0
    adjust(direction, stepMultiplier(event))
  }

  // Commit a slider value through the text field so a caller's `oninput` sees
  // it; the native range re-renders from the bound value in the same pass.
  function writeSliderValue(next: number) {
    if (readonly) return
    const text = formatValue(next, value)
    value = text
    if (inputRef) {
      inputRef.value = text
      inputRef.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }

  // The track's frozen window, remembered open range, and all slider math live
  // in the composable so every path maps the thumb against one track.
  const sliderState = createNumberInputSlider({
    enabled: () => slider,
    domain: {
      value: () => currentValue,
      min: () => min,
      max: () => max,
      step: () => step,
    },
    parse: parseValue,
    snap: snapToStep,
    multiplier: stepMultiplier,
    write: writeSliderValue,
  })
  const resolvedSliderLabel = $derived(`${ariaLabel} ${i18n.t('number.slider')}`)
</script>

{#snippet steppers()}
  <!-- The stepper overlay is a sanctioned raw-button pair: it is pointer-only
       (`tabindex="-1"`; `Button` has no tab-order opt-out), with the field
       arrows and the slider as its keyboard path. -->
  <!-- The column paints no border of its own: it only reserves the input's
       border ring with a transparent border and lets the input's border show
       through, so its focus/disabled color always tracks the field's. Each
       button pins its minimum height to zero: an intrinsic floor taller than
       the column's half cannot shrink, and the column's `overflow-hidden`
       would clip the lower button (a coarse-pointer `min-h-6` once did).
       The press must not move focus: a stepper is pointer-only (`tabindex="-1"`)
       and the field is the control, so letting the button take focus would blur
       the input, close the on-screen keyboard, and reopen it from `adjust`'s
       focus — a viewport resize pair that re-runs the host's height-based
       layout and blinks the neighbouring rows. -->
  <div
    class="absolute inset-y-0 right-0 flex w-[var(--num-pad-right)] flex-col overflow-hidden rounded-r-[var(--num-radius)] border-y border-r border-transparent">
    <button
      type="button"
      onclick={event => adjust(1, stepMultiplier(event))}
      onpointerdown={event => event.preventDefault()}
      disabled={disabled || readonly || isAtMax}
      tabindex="-1"
      aria-label={resolvedIncrementLabel}
      class="flex min-h-0 flex-1 items-center justify-center border-b border-slate-700 bg-slate-900 text-slate-400 transition outline-none hover:text-cyan-300 focus:text-cyan-300 focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-inset disabled:opacity-40 motion-reduce:transition-none">
      <ChevronUpIcon size={numMetrics.icon} />
    </button>
    <button
      type="button"
      onclick={event => adjust(-1, stepMultiplier(event))}
      onpointerdown={event => event.preventDefault()}
      disabled={disabled || readonly || isAtMin}
      tabindex="-1"
      aria-label={resolvedDecrementLabel}
      class="flex min-h-0 flex-1 items-center justify-center bg-slate-900 text-slate-400 transition outline-none hover:text-cyan-300 focus:text-cyan-300 focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-inset disabled:opacity-40 motion-reduce:transition-none">
      <ChevronDownIcon size={numMetrics.icon} />
    </button>
  </div>
{/snippet}

<div onwheel={handleWheel} class="group {embedded ? 'flex flex-none items-stretch' : ''}{fullWidth ? ' w-full min-w-0' : ''}" style={numStyle}>
  <div class={slider ? 'flex flex-col gap-[var(--num-slider-gap)]' : 'contents'}>
    <TextInput
      bind:inputRef
      {id}
      type="text"
      inputmode={inputType}
      {placeholder}
      {disabled}
      {readonly}
      {name}
      {required}
      {ariaLabel}
      {size}
      ratios={fieldRatios}
      inputStyle={resolvedInputStyle}
      {hideOutline}
      {fullWidth}
      bind:value
      {defaultValue}
      {variant}
      {textAlign}
      {inputClass}
      className={embedded ? bareClass : framedClass}
      trailing={showControls ? steppers : undefined}
      {clearable}
      {clearLabel}
      {clearPlacement}
      {wrapperStyle}
      {onClear}
      onpointerdown={() => {
        pointerFocused = true
      }}
      onpointerup={() => {
        queueMicrotask(() => {
          pointerFocused = false
        })
      }}
      onpointercancel={() => {
        pointerFocused = false
      }}
      onfocus={handleFocus}
      onclick={handleClick}
      oninput={e => {
        handleInput(e)
        oninput?.(e)
      }}
      onblur={handleBlur}
      onkeydown={handleKeydown} />
    {#if slider}
      <input
        type="range"
        aria-label={resolvedSliderLabel}
        min={sliderState.bounds.min}
        max={sliderState.bounds.max}
        {step}
        value={sliderState.thumb}
        disabled={disabled || readonly}
        oninput={sliderState.onInput}
        onpointerdown={sliderState.freeze}
        onfocus={sliderState.freeze}
        onkeydown={sliderState.onKeydown}
        onpointerup={sliderState.release}
        onpointercancel={sliderState.release}
        onblur={sliderState.release}
        class="block h-[var(--num-slider-height)] w-full cursor-pointer accent-cyan-500 opacity-45 transition-opacity outline-none group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed motion-reduce:transition-none" />
    {/if}
  </div>
</div>
