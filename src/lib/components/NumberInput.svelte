<script module lang="ts">
  import { TEXT_INPUT_RATIOS } from './text-input-metrics'
  import { SLIDER_GAP_RATIO, SLIDER_RATIOS } from './slider-ratios'

  // The field's ratios plus the stepper column's and slider's own metrics, so
  // one partial object tunes the whole control. The stepper column shares the
  // field's right corner (`radius`) and the slider uses the standalone
  // Slider's `trackHeight`/`thumb` vocabulary, so one role has one key.
  export const NUMBER_INPUT_RATIOS = {
    ...TEXT_INPUT_RATIOS,
    // The stepper column needs a narrower box than the plain text field: keep
    // 1.2× a NumberRange field (6.75 × size → 8.1 × size at md), while the
    // shared text-field width sits at 11.1375.
    width: 8.1,
    stepperIcon: 0.6,
    stepperGutter: 1.25,
    ...SLIDER_RATIOS,
    // Keep the slider close under the field with the root hugging the thumb
    // (0.64px at md).
    sliderGap: SLIDER_GAP_RATIO,
  }
  export type NumberInputRatios = typeof NUMBER_INPUT_RATIOS
  export type NumberInputRatioOverrides = Partial<NumberInputRatios>
  // Context key: a composite that keeps out-of-domain drafts editable until
  // commit (NumberRange) provides it so its inner fields defer typing clamps.
  export const NUMBER_INPUT_DEFER_CLAMP = Symbol('number-input-defer-clamp')
</script>

<script lang="ts">
  import { getContext } from 'svelte'
  import ChevronUpIcon from '#lib/icons/ChevronUpIcon.svelte'
  import ChevronDownIcon from '#lib/icons/ChevronDownIcon.svelte'
  import TextInput from './TextInput.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { fieldOverrides, type TextInputRatioOverrides } from './text-input-metrics'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps, TextEntryProps } from './field-props'
  import { decimalPlaces, snapSliderValue } from './slider-core'
  import Slider from './Slider.svelte'
  import { stepMultiplier } from './step-multiplier'
  import { createNumberInputSlider } from './use-number-input-slider.svelte'
  import { useCaretAtEnd } from './use-caret-at-end.svelte'
  const i18n = getI18nContext()
  const deferInputClamp = getContext<boolean>(NUMBER_INPUT_DEFER_CLAMP) ?? false

  interface Props extends ClearableProps, FieldChromeProps<NumberInputRatioOverrides>, TextEntryProps {
    min?: number
    max?: number
    step?: number
    // Step-grid origin; defaults to `min` when omitted, so an explicit base
    // wins. Without either, an unbounded field does not snap on blur or
    // stepping. `min`/`max` stay clamps regardless of the snap base.
    snapBase?: number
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
    snapBase,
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
      // The stepper column shares the field's right corner so the frame stays
      // one rounded shape when a caller retunes the field radius.
      radius: resolvedRatios.radius,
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
  export function focus() {
    inputRef?.focus()
  }

  const caret = useCaretAtEnd({
    element: () => inputRef,
    focused: () => focused,
  })

  function handleFocus() {
    focused = true
    if (caretAtEnd) {
      caret.placeCaretAtEnd()
      return
    }
    moveCaretToEndIfKeyboardFocus()
  }

  // A click on an already-focused field fires no focus event, so the caret is
  // placed here too; the deferred fix backs off a double/triple click or drag
  // selection. Only a plain single click moves the caret.
  function handleClick(event: MouseEvent) {
    if (!caretAtEnd || event.detail !== 1) return
    const input = event.currentTarget as HTMLInputElement
    if (input.selectionStart !== input.selectionEnd) return
    caret.placeCaretAtEnd()
  }

  function moveCaretToEndIfKeyboardFocus() {
    if (pointerFocused) {
      pointerFocused = false
      return
    }
    caret.placeCaretAtEnd()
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
  function isFractional(value: number | undefined): boolean {
    return value !== undefined && Number.isFinite(value) && !Number.isInteger(value)
  }
  const inputType = $derived(
    [step, snapBase, min, max].some(isFractional) ? 'decimal' : 'numeric',
  )

  function stepDecimals() {
    return decimalPlaces(step)
  }

  // Decimal places the field's own text carries, so writing a value back never
  // rounds away digits the entry already shows.
  function textDecimals(text: string): number {
    const dot = text.indexOf('.')
    return dot === -1 ? 0 : text.length - dot - 1
  }

  function formatDecimals(num: number, decimals: number): string {
    const places = Math.min(100, decimals)
    return places > 0 ? num.toFixed(places) : String(num)
  }

  // The step grid's origin: an explicit `snapBase` wins, otherwise the field
  // falls back to `min` (and without either it does not snap).
  function gridOrigin(): number | undefined {
    return snapBase ?? min
  }

  // A value the field writes keeps at least `max(step, value)` decimals, plus
  // the grid origin's or a written bound's precision so a snap or clamp stays
  // exact: a clamp or snap pads a coarser value (`1` with `0.5` renders `1.0`),
  // a finer value keeps its digits (`1.25` stepped by `0.5` renders `1.75`),
  // and clamping to a fractional bound keeps that bound. `toFixed` caps at 100
  // places.
  function formatValue(num: number, current: string): string {
    const origin = gridOrigin()
    const decimals = Math.max(
      stepDecimals(),
      origin === undefined ? 0 : decimalPlaces(origin),
      min !== undefined && num === min ? decimalPlaces(min) : 0,
      max !== undefined && num === max ? decimalPlaces(max) : 0,
      textDecimals(current),
    )
    return formatDecimals(num, decimals)
  }

  function snapToStep(val: number): number {
    if (step === undefined) return val
    const base = gridOrigin()
    if (base === undefined) return val
    return snapSliderValue(val, { min, max, step, base })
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
    if (disabled || readonly) return
    const input = event.target as HTMLInputElement
    let newValue = input.value.replace(/[^0-9.-]/g, '')

    if (!deferInputClamp && min !== undefined && min >= 0) {
      newValue = newValue.replace(/-/g, '')
    }

    const decimalCount = (newValue.match(/\./g) || []).length
    if (decimalCount > 1) {
      newValue = newValue.replace(/\.(?=.*\.)/g, '')
    }

    if (newValue.indexOf('-') > 0) {
      newValue = newValue.replace(/-/g, '')
    }

    if (!deferInputClamp) {
      newValue = clampTyped(newValue)
    }
    input.value = newValue
    value = newValue
  }

  function handleBlur(event: FocusEvent) {
    focused = false
    wheelDelta = 0
    caret.cancel()
    if (disabled || readonly) {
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
    const snapped = snapToStep(clamped)
    // A valid in-range entry that needs no clamp or snap keeps its own decimal
    // precision instead of padding to the step, so focus/blur alone never turns
    // an untouched `1` into `1.00`; the field still canonicalizes separators
    // (e.g. grouped `25,291.00` loses its commas). Only a value the field
    // actually changes is written back with the step's decimal precision.
    const next =
      clamped === numValue && snapped === clamped
        ? formatDecimals(snapped, textDecimals(text))
        : formatValue(snapped, text)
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
    const base = Number.isNaN(current) ? (gridOrigin() ?? 0) : current
    let next = base + direction * step * multiplier
    if (min !== undefined && next < min) {
      next = min
    }
    if (max !== undefined && next > max) {
      next = max
    }
    next = snapToStep(next)
    const nextStr = formatValue(next, value)
    if (inputRef) {
      inputRef.value = nextStr
      inputRef.dispatchEvent(new Event('input', { bubbles: true }))
      inputRef.focus()
    } else {
      value = nextStr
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
    if (disabled || readonly) return
    const text = formatValue(next, value)
    value = text
    if (inputRef) {
      inputRef.value = text
      inputRef.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }

  function sliderInteractive(): boolean {
    return !disabled && !readonly
  }

  function handleSliderValues(next: number[]) {
    if (!sliderInteractive()) return
    const value = next[0]
    if (value !== undefined) sliderState.onInputValue(value)
  }

  function handleSliderKeydown(event: KeyboardEvent) {
    if (!sliderInteractive()) return
    sliderState.onKeydown(event)
  }

  function handleSliderFreeze() {
    if (!sliderInteractive()) return
    sliderState.freeze()
  }

  function handleSliderRelease() {
    sliderState.release()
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
    snap: snapToStep,
    multiplier: stepMultiplier,
    write: writeSliderValue,
  })
  const resolvedSliderLabel = $derived(`${ariaLabel} ${i18n.t('number.slider')}`)
  const sliderRatios = $derived({
    trackHeight: resolvedRatios.trackHeight,
    thumb: resolvedRatios.thumb,
  })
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
      <Slider
        min={sliderState.bounds.min}
        max={sliderState.bounds.max}
        step={step}
        snapBase={snapBase}
        values={[sliderState.thumb]}
        size={size}
        ratios={sliderRatios}
        disabled={disabled}
        readonly={readonly}
        ariaLabel={resolvedSliderLabel}
        onValuesChange={handleSliderValues}
        onKeydown={handleSliderKeydown}
        onInteractionStart={handleSliderFreeze}
        onInteractionEnd={handleSliderRelease} />
    {/if}
  </div>
</div>
