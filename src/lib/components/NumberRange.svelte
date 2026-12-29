<script module lang="ts">
  import { NUMBER_INPUT_RATIOS } from './NumberInput.svelte'
  import { SLIDER_RATIOS } from './slider-ratios'

  // The composite's own layout ratios: the two-field row gap, its default width
  // (two NumberInput fields side by side plus the track beneath them), and the
  // dual-thumb slider's track, gap, and thumb metrics. The fields scale on
  // their own NumberInput ratios; the composite overrides their width so the
  // row stays compact.
  export const NUMBER_RANGE_RATIOS = {
    gap: 0.5,
    // Space between the fields row and its outside clear cross: 10% wider
    // than the column-filter panel's row gap.
    clearGap: 0.275,
    // Match NumberInput's field-to-slider spacing so a range row and a single
    // numeric field with its slider sit at the same distance.
    sliderGap: NUMBER_INPUT_RATIOS.sliderGap,
    // A compact two-field row: each NumberInput sits at 6.75 × size wide
    // ((width - gap) / 2), and standalone NumberInput defaults to 1.2× that.
    width: 14,
    ...SLIDER_RATIOS,
  }
  export type NumberRangeRatios = typeof NUMBER_RANGE_RATIOS
  export type NumberRangeRatioOverrides = Partial<NumberRangeRatios>
  export type NumberRangeBounds = { from?: number; to?: number }
</script>

<script lang="ts">
  import { setContext } from 'svelte'
  import Button from './Button.svelte'
  import NumberInput, { NUMBER_INPUT_DEFER_CLAMP } from './NumberInput.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import type { ClearableProps } from './clearable-props'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { resolveClearMetrics, TEXT_INPUT_RATIOS } from './text-input-metrics'
  import { projectSliderEnds, snapSliderRangeValue } from './slider-core'
  import Slider from './Slider.svelte'
  import { useNumberRangeFields } from './use-number-range-fields.svelte'
  import { useNumberRangeWindow } from './use-number-range-window.svelte'

  // `ClearableProps`: the two-field row's right edge belongs to the steppers
  // and the track spans the row, so a configured clear cross always sits after
  // the range; there is no in-field edge to overlay, hence no `clearPlacement`.
  interface Props extends Omit<ClearableProps<NumberRangeBounds>, 'clearPlacement'> {
    // Lower bound, numeric (unset when the lower field is empty). Bindable and
    // also reported through `onFrom` for a one-way caller.
    from?: number
    // Upper bound, numeric (unset when the upper field is empty).
    to?: number
    onFrom?: (value: number | undefined) => void
    onTo?: (value: number | undefined) => void
    // Slider domain bounds. Both are optional; an omitted side opens around
    // the current values and grows as they move instead of imposing a cap.
    min?: number
    max?: number
    // Step for the fields, slider, and keyboard moves; defaults to 1.
    step?: number
    // Render the dual-thumb slider; defaults on.
    slider?: boolean
    disabled?: boolean
    readonly?: boolean
    // Accessible name for the group; the fields and slider thumbs derive their
    // own localized names from it.
    ariaLabel: string
    size?: SizeInput
    ratios?: NumberRangeRatioOverrides
  }

  let {
    from = $bindable(),
    to = $bindable(),
    onFrom,
    onTo,
    min,
    max,
    step,
    slider = true,
    disabled = false,
    readonly = false,
    ariaLabel,
    size = 'md',
    ratios,
    defaultValue,
    clearable = false,
    clearLabel,
    onClear,
  }: Props = $props()

  const i18n = getI18nContext()
  // The inner fields keep out-of-domain drafts editable while typing; this
  // composite clamps and snaps them on commit (write/commit enforcement).
  setContext(NUMBER_INPUT_DEFER_CLAMP, true)

  const resolvedRatios = $derived({ ...NUMBER_RANGE_RATIOS, ...ratios })
  const layoutMetrics = $derived(
    dimensionMetrics(size, {
      gap: resolvedRatios.gap,
      clearGap: resolvedRatios.clearGap,
      sliderGap: resolvedRatios.sliderGap,
      width: resolvedRatios.width,
    }),
  )
  const rangeStyle = $derived(sizeVarStyle('range', layoutMetrics))
  const clearMetrics = $derived(resolveClearMetrics(size, TEXT_INPUT_RATIOS.padX, TEXT_INPUT_RATIOS))
  const clearStyle = $derived(sizeVarStyle('clear', clearMetrics))
  const rootStyle = $derived(clearable ? `${rangeStyle};${clearStyle}` : rangeStyle)
  const interactive = $derived(!disabled && !readonly)

  const windowState = useNumberRangeWindow({
    min: () => min,
    max: () => max,
    step: () => step,
    from: () => from,
    to: () => to,
  })
  const minBound = $derived(windowState.minBound)
  const maxBound = $derived(windowState.maxBound)
  const resolvedStep = $derived(windowState.step)
  const domain = $derived(windowState.domain)

  const fields = useNumberRangeFields({
    from: () => from,
    to: () => to,
    min: () => minBound,
    max: () => maxBound,
    step: () => resolvedStep,
    interactive: () => interactive,
    setFrom: next => {
      from = next
      onFrom?.(next)
    },
    setTo: next => {
      to = next
      onTo?.(next)
    },
    refit: (nextFrom, nextTo, edited, current) =>
      windowState.refit(nextFrom, nextTo, edited, current),
    currentWindow: () => windowState.currentWindow(),
  })

  const minFieldLabel = $derived(`${ariaLabel} ${i18n.t('range.min')}`)
  const maxFieldLabel = $derived(`${ariaLabel} ${i18n.t('range.max')}`)
  const minIncrementLabel = $derived(`${minFieldLabel} ${i18n.t('number.increment')}`)
  const minDecrementLabel = $derived(`${minFieldLabel} ${i18n.t('number.decrement')}`)
  const maxIncrementLabel = $derived(`${maxFieldLabel} ${i18n.t('number.increment')}`)
  const maxDecrementLabel = $derived(`${maxFieldLabel} ${i18n.t('number.decrement')}`)
  const minPlaceholder = $derived(i18n.t('range.min'))
  const maxPlaceholder = $derived(i18n.t('range.max'))
  const resolvedClearLabel = $derived(clearLabel ?? i18n.t('common.clear'))
  const defaultFrom = $derived(
    defaultValue?.from !== undefined && Number.isFinite(defaultValue.from)
      ? defaultValue.from
      : undefined,
  )
  const defaultTo = $derived(
    defaultValue?.to !== undefined && Number.isFinite(defaultValue.to)
      ? defaultValue.to
      : undefined,
  )
  const showClear = $derived(
    clearable && (from !== defaultFrom || to !== defaultTo) && !disabled && !readonly,
  )

  let minInputRef = $state<HTMLInputElement | null>(null)
  let maxInputRef = $state<HTMLInputElement | null>(null)

  /** Focus the lower NumberInput. */
  export function focus() {
    minInputRef?.focus()
  }

  function handleClear() {
    if (disabled || readonly) {
      return
    }
    if (onClear) {
      onClear()
    } else {
      fields.resetBounds(defaultFrom, defaultTo)
    }
    focus()
  }

  const sliderEnds = $derived(projectSliderEnds(from, to, domain.min, domain.max))
  const sliderFrom = $derived(sliderEnds.from)
  const sliderTo = $derived(sliderEnds.to)
  const sliderRatios = $derived({
    trackHeight: resolvedRatios.trackHeight,
    thumb: resolvedRatios.thumb,
  })

  function invertedBounds(): boolean {
    return from !== undefined && to !== undefined && from > to
  }

  function snapRangeEnd(next: number, opposite: number, end: 'from' | 'to'): number {
    return snapSliderRangeValue(next, opposite, end, {
      min: domain.min,
      max: domain.max,
      step: domain.step,
      base: domain.base,
    })
  }

  function applyFromSlider(next: number) {
    const bounded = snapRangeEnd(next, sliderTo, 'from')
    // Reaching the domain floor clears the open-ended side, so a full-span
    // filter is blank rather than pinned at its own minimum.
    if (bounded <= domain.min) {
      if (invertedBounds()) {
        const upper = from
        fields.writeFromSlider(undefined)
        fields.writeToSlider(upper)
      } else {
        fields.writeFromSlider(undefined)
      }
      return
    }
    if (invertedBounds()) {
      fields.writeToSlider(bounded)
    } else {
      fields.writeFromSlider(bounded)
    }
  }

  function applyToSlider(next: number) {
    const bounded = snapRangeEnd(next, sliderFrom, 'to')
    if (bounded >= domain.max) {
      if (invertedBounds()) {
        const lower = to
        fields.writeFromSlider(lower)
        fields.writeToSlider(undefined)
      } else {
        fields.writeToSlider(undefined)
      }
      return
    }
    if (invertedBounds()) {
      fields.writeFromSlider(bounded)
    } else {
      fields.writeToSlider(bounded)
    }
  }

  function applySliderValues(next: number[], changedIndex: number) {
    const value = next[changedIndex]
    if (value === undefined) {
      return
    }
    if (changedIndex === 0) {
      applyFromSlider(value)
    } else {
      applyToSlider(value)
    }
  }
</script>

{#snippet clearIcon()}
  <CloseIcon />
{/snippet}
{#snippet clearControl()}
  <Button
    variant="ghost"
    size={clearMetrics.button}
    icon={clearIcon}
    ariaLabel={resolvedClearLabel}
    preventFocusSteal
    onClick={handleClear}
    className="size-[var(--clear-box)] shrink-0" />
{/snippet}

<div
  role="group"
  aria-label={ariaLabel}
  class="flex w-fit max-w-full flex-col gap-[var(--range-slider-gap)]"
  style={rootStyle}>
  <div class="flex max-w-full items-center gap-[var(--range-clear-gap)]">
    <div class="grid w-[var(--range-width)] min-w-0 grid-cols-2 gap-[var(--range-gap)]">
      <NumberInput
        bind:inputRef={minInputRef}
        bind:value={() => fields.minText, fields.writeMinText}
        ariaLabel={minFieldLabel}
        incrementLabel={minIncrementLabel}
        decrementLabel={minDecrementLabel}
        placeholder={minPlaceholder}
        min={minBound}
        max={maxBound}
        step={resolvedStep}
        snapBase={minBound ?? 0}
        {size}
        {disabled}
        {readonly}
        onblur={interactive ? fields.commitMinField : undefined}
        onkeydown={interactive ? fields.handleFieldKeydown : undefined}
        fullWidth />
      <NumberInput
        bind:inputRef={maxInputRef}
        bind:value={() => fields.maxText, fields.writeMaxText}
        ariaLabel={maxFieldLabel}
        incrementLabel={maxIncrementLabel}
        decrementLabel={maxDecrementLabel}
        placeholder={maxPlaceholder}
        min={minBound}
        max={maxBound}
        step={resolvedStep}
        snapBase={minBound ?? 0}
        {size}
        {disabled}
        {readonly}
        onblur={interactive ? fields.commitMaxField : undefined}
        onkeydown={interactive ? fields.handleFieldKeydown : undefined}
        fullWidth />
    </div>
    {#if clearable}
      {#if showClear}
        {@render clearControl()}
      {:else}
        <span aria-hidden="true" class="h-[var(--clear-box)] w-[var(--clear-box)] shrink-0"></span>
      {/if}
    {/if}
  </div>

  {#if slider}
    <div class="flex max-w-full items-center gap-[var(--range-clear-gap)]">
      <div class="w-[var(--range-width)] min-w-0">
        <Slider
          min={domain.min}
          max={domain.max}
          step={resolvedStep}
          values={[sliderFrom, sliderTo]}
          snapBase={minBound ?? 0}
          size={size}
          ratios={sliderRatios}
          disabled={disabled}
          readonly={readonly}
          ariaLabel={ariaLabel}
          onValuesChange={applySliderValues} />
      </div>
      {#if clearable}
        <span aria-hidden="true" class="h-[var(--clear-box)] w-[var(--clear-box)] shrink-0"></span>
      {/if}
    </div>
  {/if}
</div>
