<script module lang="ts">
  export {
    SLIDER_RATIOS,
    resolveSliderRatios,
    type SliderRatios,
    type SliderRatioOverrides,
  } from './slider-ratios'
</script>

<script lang="ts">
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import {
    projectSliderValues,
    sliderRatio,
    snapSliderArrayValue,
    snapSliderValue,
  } from './slider-core'
  import {
    SLIDER_FILL_CHROME,
    SLIDER_RATIOS,
    SLIDER_THUMB_CHROME,
    SLIDER_TRACK_CHROME,
    resolveSliderRatios,
    type SliderRatioOverrides,
  } from './slider-ratios'
  import { stepMultiplier } from './step-multiplier'
  import { useSliderInteraction } from './use-slider-interaction.svelte'
  import { TOOLTIP_BOX_STYLE, TOOLTIP_CHROME } from './tooltip-chrome'

  interface Props {
    // Domain bounds; the track spans `min`–`max`.
    min: number
    max: number
    // Step for keyboard moves and multi-thumb snapping; defaults to 1.
    step?: number
    // Controlled ordered thumb values (pair with `onValuesChange`); one value
    // renders the native single-thumb range, two or more render the multi-thumb
    // control.
    values?: readonly number[]
    // Step-grid origin; defaults to `min`. Single mode renders the native range
    // continuous and snaps in JS when the origin sits off the min grid.
    snapBase?: number
    size?: SizeInput
    // Partial override of the shared slider ratios (`trackHeight`, `thumb`, and
    // the tooltip box's `tooltip*` ratios); the track area follows the thumb.
    ratios?: SliderRatioOverrides
    disabled?: boolean
    readonly?: boolean
    // Base accessible name; single mode uses it directly, and multi-thumb mode
    // derives localized thumb labels from it.
    ariaLabel: string
    // Accessible value text; single mode applies it to the native range and
    // multi-thumb mode derives each thumb's text from the callback. Omitted
    // falls back to the numeric value.
    ariaValueText?: string | ((value: number, index: number) => string)
    // Formats a thumb value into the custom tooltip shown while the single
    // slider is hovered or dragged, or a multi thumb is hovered, focused, or
    // dragged; omitted renders no tooltip.
    valueTooltip?: (value: number, index: number) => string
    className?: string
    // Called with the snapped, ordered values and the changed thumb index.
    onValuesChange?: (values: number[], changedIndex: number) => void
    // Single mode: native range keydown passthrough for custom stepping.
    onKeydown?: (event: KeyboardEvent) => void
    // Single mode: pointer/focus start and release hooks (freeze/release a
    // caller-owned open window while the slider is held or focused).
    onInteractionStart?: () => void
    onInteractionEnd?: () => void
  }

  let {
    min,
    max,
    step = 1,
    values = [],
    snapBase,
    size = 'md',
    ratios,
    disabled = false,
    readonly = false,
    ariaLabel,
    ariaValueText,
    valueTooltip,
    className = '',
    onValuesChange,
    onKeydown,
    onInteractionStart,
    onInteractionEnd,
  }: Props = $props()

  const i18n = getI18nContext()
  const resolvedRatios = $derived(resolveSliderRatios(ratios))
  const metrics = $derived(
    dimensionMetrics(size, {
      trackHeight: resolvedRatios.trackHeight,
      thumb: resolvedRatios.thumb,
      trackArea: resolvedRatios.trackArea,
    }),
  )
  const tooltipMetrics = $derived(
    dimensionMetrics(size, {
      gap: resolvedRatios.tooltipGap,
      font: resolvedRatios.tooltipFont,
      line: resolvedRatios.tooltipLine,
      padX: resolvedRatios.tooltipPadX,
      padY: resolvedRatios.tooltipPadY,
      radius: resolvedRatios.tooltipRadius,
    }),
  )
  const sliderStyle = $derived(`${sizeVarStyle('slider', metrics)};height:var(--slider-track-area)`)
  const interactive = $derived(!disabled && !readonly)
  const resolvedStep = $derived(Number.isFinite(step) && step > 0 ? step : 1)
  const rootClass = $derived(
    ['relative w-full min-w-0', interactive ? '' : 'opacity-40', className].filter(Boolean).join(' '),
  )
  const displayValues = $derived(projectSliderValues(values, min, max))
  const single = $derived(displayValues.length === 1)
  const percents = $derived(displayValues.map(value => sliderRatio(value, min, max) * 100))
  const fillLeft = $derived(percents[0] ?? 0)
  const fillRight = $derived(percents[percents.length - 1] ?? 0)
  const singleValue = $derived(displayValues[0] ?? min)
  const singleRatio = $derived(sliderRatio(singleValue, min, max))
  // A single-thumb native range quantizes pointer input on the min-anchored
  // grid; when `snapBase` sits off that grid, render the range continuous and
  // snap in JS so the pointer value is not rounded before snapping.
  const singleContinuous = $derived.by(() => {
    if (snapBase === undefined || !Number.isFinite(snapBase)) {
      return false
    }
    const ratio = (snapBase - min) / resolvedStep
    return Math.abs(ratio - Math.round(ratio)) > 1e-9
  })

  function tooltipStyle(ratio: number): string {
    return `${sizeVarStyle('tip', tooltipMetrics)};position:absolute;left:calc(var(--slider-thumb) / 2 + (100% - var(--slider-thumb)) * ${ratio});bottom:calc(100% + var(--tip-gap));transform:translateX(-50%);opacity:1;${TOOLTIP_BOX_STYLE}`
  }

  function thumbLabel(index: number): string {
    if (index === 0) {
      return `${ariaLabel} ${i18n.t('range.min')} ${i18n.t('number.slider')}`
    }
    if (index === displayValues.length - 1) {
      return `${ariaLabel} ${i18n.t('range.max')} ${i18n.t('number.slider')}`
    }
    return `${ariaLabel} ${i18n.t('number.slider')} ${index + 1}`
  }

  function valueText(value: number, index: number): string {
    if (typeof ariaValueText === 'function') {
      return ariaValueText(value, index)
    }
    return ariaValueText ?? String(value)
  }

  function handleSingleInput(event: Event) {
    if (!interactive) {
      return
    }
    const next = Number((event.currentTarget as HTMLInputElement).value)
    if (Number.isFinite(next)) {
      onValuesChange?.([singleContinuous ? snapSliderValue(next, snapOptions()) : next], 0)
    }
  }

  function handleSingleKeydown(event: KeyboardEvent) {
    if (onKeydown) {
      onKeydown(event)
      return
    }
    if (!singleContinuous || !interactive) {
      return
    }
    const current = singleValue
    const unit = resolvedStep * stepMultiplier(event)
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = current + unit
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current - unit
        break
      case 'PageUp':
        next = current + unit * 10
        break
      case 'PageDown':
        next = current - unit * 10
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
        break
      default:
        return
    }
    event.preventDefault()
    onValuesChange?.([snapSliderValue(next, snapOptions())], 0)
  }

  function snapOptions() {
    return {
      min,
      max,
      step: resolvedStep,
      base: snapBase ?? min,
    }
  }

  function apply(index: number, raw: number) {
    const current = displayValues
    if (current.length < 2) {
      return
    }
    const snapped = snapSliderArrayValue(current, index, raw, snapOptions())
    const next = current.slice()
    next[index] = snapped
    onValuesChange?.(next, index)
  }

  function handleThumbKeydown(index: number, event: KeyboardEvent) {
    if (!interactive) {
      return
    }
    const current = displayValues[index] ?? min
    const unit = resolvedStep * stepMultiplier(event)
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = current + unit
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current - unit
        break
      case 'PageUp':
        next = current + unit * 10
        break
      case 'PageDown':
        next = current - unit * 10
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
        break
      default:
        return
    }
    event.preventDefault()
    apply(index, next)
  }

  const interaction = useSliderInteraction({
    interactive: () => interactive,
    single: () => single,
    min: () => min,
    max: () => max,
    values: () => displayValues,
    percents: () => percents,
    thumb: () => metrics.thumb,
    valueTooltip: () => valueTooltip,
    apply,
    onInteractionStart: () => onInteractionStart?.(),
    onInteractionEnd: () => onInteractionEnd?.(),
  })
  const tooltipText = $derived(interaction.tooltipText)
  const tooltipRatio = $derived(interaction.tooltipRatio)
</script>

<svelte:window
  onpointermove={interaction.handleWindowPointerMove}
  onpointerup={interaction.handleWindowPointerUp}
  onpointercancel={interaction.handleWindowPointerUp} />

{#if !single}
  <div
    bind:this={interaction.trackRef}
    role="presentation"
    class="{rootClass} touch-none select-none"
    style={sliderStyle}
    onpointerdown={interaction.handleTrackPointerDown}
    onlostpointercapture={interaction.handlePointerCaptureLost}>
    <!-- The bar spans the input row's full width; thumb travel stays inset by
         half a thumb so every extreme handle remains inside the control box. -->
    <div class="{SLIDER_TRACK_CHROME} h-[var(--slider-track-height)]"></div>
    <div class="relative h-full" style="margin-inline: calc(var(--slider-thumb) / 2)">
      <div
        class="{SLIDER_FILL_CHROME} h-[var(--slider-track-height)]"
        style="left: {fillLeft}%; width: {fillRight - fillLeft}%"></div>
      {#each displayValues as value, index (index)}
        <div
          bind:this={interaction.thumbRefs[index]}
          role="slider"
          tabindex={interactive ? 0 : -1}
          aria-label={thumbLabel(index)}
          aria-orientation="horizontal"
          aria-valuemin={index === 0 ? min : displayValues[index - 1]}
          aria-valuemax={index === displayValues.length - 1 ? max : displayValues[index + 1]}
          aria-valuenow={value}
          aria-valuetext={valueText(value, index)}
          aria-readonly={readonly || undefined}
          aria-disabled={disabled || undefined}
          class="{SLIDER_THUMB_CHROME} h-[var(--slider-thumb)] w-[var(--slider-thumb)] touch-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 {interactive
            ? 'cursor-pointer'
            : 'cursor-not-allowed'}"
          style="left: {percents[index] ?? 0}%"
          onpointerdown={event => interaction.handleThumbPointerDown(index, event)}
          onpointerenter={() => interaction.hoverThumb(index)}
          onpointerleave={() => interaction.leaveThumb(index)}
          onfocus={() => interaction.hoverThumb(index)}
          onblur={() => interaction.leaveThumb(index)}
          onlostpointercapture={interaction.handlePointerCaptureLost}
          onkeydown={event => handleThumbKeydown(index, event)}></div>
      {/each}
    </div>
    {#if tooltipText}
      <span role="tooltip" class={TOOLTIP_CHROME} style={tooltipStyle(tooltipRatio)}>{tooltipText}</span>
    {/if}
  </div>
{:else}
  <div class={rootClass} style={sliderStyle}>
    <div class="{SLIDER_TRACK_CHROME} h-[var(--slider-track-height)]"></div>
    <div
      class="{SLIDER_FILL_CHROME} left-0 h-[var(--slider-track-height)]"
      style="width: calc(var(--slider-thumb) / 2 + (100% - var(--slider-thumb)) * {singleRatio})"></div>
    <input
      type="range"
      aria-label={ariaLabel}
      aria-valuetext={valueText(singleValue, 0)}
      {min}
      {max}
      step={singleContinuous ? 'any' : resolvedStep}
      value={singleValue}
      disabled={disabled || readonly}
      oninput={handleSingleInput}
      onfocus={interaction.handleSingleFocus}
      onblur={interaction.handleSingleBlur}
      onpointerdown={interaction.handleSinglePointerDown}
      onpointerup={interaction.handleSinglePointerUp}
      onpointercancel={interaction.handleSinglePointerUp}
      onpointerenter={interaction.handleSinglePointerEnter}
      onpointerleave={interaction.handleSinglePointerLeave}
      onkeydown={handleSingleKeydown}
      class="peer absolute inset-x-0 top-0 z-10 h-full w-full cursor-pointer appearance-none bg-transparent outline-none disabled:cursor-not-allowed [&::-moz-range-progress]:bg-transparent [&::-moz-range-thumb]:h-[var(--slider-thumb)] [&::-moz-range-thumb]:w-[var(--slider-thumb)] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-transparent [&::-moz-range-track]:bg-transparent [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:h-[var(--slider-thumb)] [&::-webkit-slider-thumb]:w-[var(--slider-thumb)] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-0 [&::-webkit-slider-thumb]:bg-transparent" />
    <div
      aria-hidden="true"
      class="{SLIDER_THUMB_CHROME} pointer-events-none h-[var(--slider-thumb)] w-[var(--slider-thumb)] peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-slate-900"
      style="left: calc(var(--slider-thumb) / 2 + (100% - var(--slider-thumb)) * {singleRatio})"></div>
    {#if tooltipText}
      <span role="tooltip" class={TOOLTIP_CHROME} style={tooltipStyle(tooltipRatio)}>{tooltipText}</span>
    {/if}
  </div>
{/if}
