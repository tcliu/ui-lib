<script module lang="ts">
  export type DateRangeBounds = { from?: string; to?: string }
</script>

<script lang="ts">
  // The date range: two editable `DateField`s around a separator, each with
  // its own calendar, plus an optional dual-thumb day/hour `Slider`. The pair keeps
  // its two instants in order (a commit on the wrong side exchanges the ends),
  // hands the focus to the empty end once the other fills, and clears an end
  // when its slider thumb reaches a domain edge.
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps } from './field-props'
  import Button from './Button.svelte'
  import DateField from './DateField.svelte'
  import Slider from './Slider.svelte'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { resolveClearMetrics, TEXT_INPUT_RATIOS } from './text-input-metrics'
  import {
    DATETIME_VALUE_FORMAT,
    DEFAULT_DATE_FORMAT,
    DEFAULT_DATETIME_FORMAT,
    compareValues,
    normalizeDateValue,
    valueDay,
    type DateFieldInstance,
    type DateFieldSibling,
    type DateSpan,
  } from './date-input-core'
  import { resolveDateRangeRatios, type DateInputTheme, type DateRangeRatioOverrides } from './date-input-metrics'
  import { withLine } from './text-input-metrics'
  import { useDateRangeSlider } from './use-date-range-slider.svelte'

  const i18n = getI18nContext()

  // The pair's own right edge is the fields row's edge, so a configured clear
  // cross always sits after the range; there is no in-field edge to overlay,
  // hence no `clearPlacement`.
  interface Props
    extends FieldChromeProps<DateRangeRatioOverrides>,
      Omit<ClearableProps<DateRangeBounds>, 'clearPlacement'> {
    // Bindable value bounds as ISO `YYYY-MM-DD` days (or date-times while
    // `time` is on); an unset end is `undefined` and callbacks report each
    // committed end (or `undefined` when cleared).
    from?: string
    to?: string
    onFrom?: (value: string | undefined) => void
    onTo?: (value: string | undefined) => void
    // Optional day bounds for the slider domain; omitted sides open around
    // the current values.
    min?: string
    max?: string
    // Render the dual-thumb day/hour slider under the fields; defaults off.
    slider?: boolean
    // Slider step: days for a date range, or hours when `time` is on. Defaults
    // to one day (1 day, or 24 hours with `time`); pass 1 with `time` for an
    // hourly slider.
    step?: number
    // Edit date-times: every field's panel gains an hour/minute/second row and
    // the values serialize as `${date}T${HH:mm:ss}`.
    time?: boolean
    // Display pattern, and the pattern typed text is parsed against; defaults
    // to a date, or a date-time when `time` is set.
    format?: string
    theme?: DateInputTheme
    // Close each panel after a day pick; defaults to closing, except when a
    // field edits a time, where the pick only starts the entry.
    closeOnSelect?: boolean
    // Highlight the days between the two ends in each end's calendar, so the
    // range reads as one span (the ends stay the selected days).
    highlightRange?: boolean
    // Replaces each field's whole input class string.
    inputClass?: string
    // Extra classes appended after each field's input base.
    className?: string
    // Bindable native input for the range's `from` end.
    inputRef?: HTMLInputElement | null
  }

  let {
    from = $bindable(),
    to = $bindable(),
    onFrom,
    onTo,
    min,
    max,
    slider = false,
    step,
    time = false,
    size = 'md',
    ratios,
    format,
    theme = {},
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    inputClass,
    className,
    inputRef = $bindable(null),
    closeOnSelect,
    highlightRange = false,
    defaultValue,
    clearable = false,
    clearLabel,
    onClear,
  }: Props = $props()

  const resolvedRatios = $derived(resolveDateRangeRatios(ratios))
  // The picker's line box follows its font, so a font retune carries the panel
  // rows and the field's calendar affordance with it.
  const metrics = $derived(dimensionMetrics(size, withLine(resolvedRatios)))
  const inputStyle = $derived(sizeVarStyle('pick', metrics))
  const clearMetrics = $derived(resolveClearMetrics(size, resolvedRatios.padX, TEXT_INPUT_RATIOS))
  const clearStyle = $derived(sizeVarStyle('clear', clearMetrics))
  const rootStyle = $derived(clearable ? `${inputStyle};${clearStyle}` : inputStyle)
  const displayFormat = $derived(format ?? (time ? DEFAULT_DATETIME_FORMAT : DEFAULT_DATE_FORMAT))
  const closeOnPick = $derived(closeOnSelect ?? !time)
  const fromLabel = $derived(i18n.t('range.from'))
  const toLabel = $derived(i18n.t('range.to'))
  const fieldRowClass =
    'grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-[var(--pick-gap)]'
  const layoutWidth = $derived(fullWidth ? 'w-full min-w-0' : 'w-fit max-w-full min-w-0')
  // A non-full-width range hugs its two fields and clamps to its container; a
  // full-width range hands the row and both fields to the container. The clear
  // slot beside the row keeps its size while empty, so the fields never resize
  // when the cross appears.
  const layoutClass = $derived(
    slider ? `flex min-w-0 flex-col gap-[var(--pick-slider-gap)] ${layoutWidth}` : layoutWidth,
  )
  const rowClass = $derived(
    `flex ${fullWidth ? 'w-full' : ''} min-w-0 items-center gap-[var(--pick-clear-gap)]`,
  )
  const gridClass = $derived(
    `${fieldRowClass} ${fullWidth ? 'flex-1' : 'max-w-full'}`,
  )
  const resolvedClearLabel = $derived(clearLabel ?? i18n.t('common.clear'))
  // The committed day of each end, under the value format the fields write
  // back (`YYYY-MM-DD`, or a date-time while `time` is on).
  const valueFormat = $derived(time ? DATETIME_VALUE_FORMAT : DEFAULT_DATE_FORMAT)

  // Parse under the value format before comparing or writing back, so an
  // invalid default or external end reads as unset everywhere.
  function normalizeDate(value: string | undefined): string | undefined {
    return normalizeDateValue(value, valueFormat, i18n.locale)
  }

  const defaultFrom = $derived(normalizeDate(defaultValue?.from))
  const defaultTo = $derived(normalizeDate(defaultValue?.to))
  const normalizedFrom = $derived(normalizeDate(from))
  const normalizedTo = $derived(normalizeDate(to))
  const showClear = $derived(
    clearable && (normalizedFrom !== defaultFrom || normalizedTo !== defaultTo),
  )
  const fromDay = $derived(valueDay(from ?? '', valueFormat, i18n.locale))
  const toDay = $derived(valueDay(to ?? '', valueFormat, i18n.locale))

  // The pair's ends, so one field can hand the focus to the other.
  let fromField = $state<DateFieldInstance | null>(null)
  let toField = $state<DateFieldInstance | null>(null)
  const fromSibling = $derived<DateFieldSibling>({
    day: toDay,
    focusAndOpen: day => toField?.focusAndOpen(day),
  })
  const toSibling = $derived<DateFieldSibling>({
    day: fromDay,
    focusAndOpen: day => fromField?.focusAndOpen(day),
  })
  // The highlighted span: the days between the two ends, only once both exist.
  // Order the ends so an inverted external pair still highlights its range.
  const span: DateSpan | undefined = $derived.by(() => {
    if (!highlightRange || !fromDay || !toDay) return undefined
    const order = compareValues(fromDay, toDay, DEFAULT_DATE_FORMAT, i18n.locale)
    return order !== null && order > 0
      ? { from: toDay, to: fromDay }
      : { from: fromDay, to: toDay }
  })

  // The pair always holds its two instants in order. A commit that lands on
  // the wrong side of the other end exchanges the two values, so the range
  // never inverts. The values travel whole, so each end keeps a value its own
  // format can read. Manual field commits also refit the slider window around
  // the committed pair (moving the edited end to its 25%/75% quarter), while
  // slider drags leave the window steady.
  function writeFrom(next: string | undefined) {
    const nextValue = normalizeDate(next)
    if (from === nextValue) return
    from = nextValue
    onFrom?.(nextValue)
  }

  function writeTo(next: string | undefined) {
    const nextValue = normalizeDate(next)
    if (to === nextValue) return
    to = nextValue
    onTo?.(nextValue)
  }

  const sliderState = useDateRangeSlider({
    from: () => from,
    to: () => to,
    min: () => min,
    max: () => max,
    step: () => step,
    time: () => time,
    valueFormat: () => valueFormat,
    locale: () => i18n.locale,
    writeFrom,
    writeTo,
    commitFrom,
    commitTo,
  })

  function commitFrom(next: string | undefined, refitWindow = true) {
    const nextValue = normalizeDate(next)
    const other = normalizeDate(to)
    const order = compareValues(nextValue ?? '', other ?? '', valueFormat, i18n.locale)
    if (order !== null && order > 0) {
      if (refitWindow) {
        sliderState.refit(other, nextValue, 'to')
      }
      from = other
      to = nextValue
      onFrom?.(other)
      onTo?.(nextValue)
      return
    }
    if (refitWindow) {
      sliderState.refit(nextValue, other, 'from')
    }
    from = nextValue
    onFrom?.(nextValue)
  }

  function commitTo(next: string | undefined, refitWindow = true) {
    const nextValue = normalizeDate(next)
    const other = normalizeDate(from)
    const order = compareValues(nextValue ?? '', other ?? '', valueFormat, i18n.locale)
    if (order !== null && order < 0) {
      if (refitWindow) {
        sliderState.refit(nextValue, other, 'from')
      }
      from = nextValue
      to = other
      onFrom?.(nextValue)
      onTo?.(other)
      return
    }
    if (refitWindow) {
      sliderState.refit(other, nextValue, 'to')
    }
    to = nextValue
    onTo?.(nextValue)
  }

  function resetToDefault() {
    const nextFrom = defaultFrom
    const nextTo = defaultTo
    const fromChanged = normalizeDate(from) !== nextFrom
    const toChanged = normalizeDate(to) !== nextTo
    from = nextFrom
    to = nextTo
    // An end already at the default gets no prop change, so drop any
    // uncommitted draft there directly; a changed end's draft syncs from the
    // new committed value.
    if (!fromChanged) fromField?.resetDraft()
    if (!toChanged) toField?.resetDraft()
    if (fromChanged) onFrom?.(nextFrom)
    if (toChanged) onTo?.(nextTo)
    if (fromChanged || toChanged) sliderState.refit(nextFrom, nextTo)
  }

  function handleClear() {
    if (onClear) {
      onClear()
    } else {
      resetToDefault()
    }
    inputRef?.focus()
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

<div class={layoutClass} style={rootStyle}>
  <div class={rowClass}>
    <div class={gridClass}>
      <DateField
        bind:this={fromField}
        bind:inputRef
        value={from ?? ''}
        onChange={commitFrom}
        {size}
        {ratios}
        format={displayFormat}
        {time}
        label={fromLabel}
        actionLabel={`${fromLabel}: ${i18n.t('date.calendar')}`}
        {theme}
        {variant}
        {hideOutline}
        {fullWidth}
        {inputClass}
        {className}
        closeOnSelect={closeOnPick}
        sibling={fromSibling}
        highlight={span}
        onClear={clearable ? handleClear : undefined} />
      <span aria-hidden="true" class="text-[length:var(--pick-font)] text-slate-500">–</span>
      <DateField
        bind:this={toField}
        value={to ?? ''}
        onChange={commitTo}
        {size}
        {ratios}
        format={displayFormat}
        {time}
        label={toLabel}
        actionLabel={`${toLabel}: ${i18n.t('date.calendar')}`}
        {theme}
        {variant}
        {hideOutline}
        {fullWidth}
        {inputClass}
        {className}
        closeOnSelect={closeOnPick}
        sibling={toSibling}
        highlight={span}
        onClear={clearable ? handleClear : undefined} />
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
    <div class="flex min-w-0 items-center gap-[var(--pick-clear-gap)]">
      <div class="min-w-0 flex-1">
        <Slider
          min={sliderState.dayDomain.min}
          max={sliderState.dayDomain.max}
          step={sliderState.stepValue}
          snapBase={0}
          values={sliderState.sliderValues}
          {size}
          ariaLabel={i18n.t('date.range')}
          onValuesChange={sliderState.handleSliderValues} />
      </div>
      {#if clearable}
        <span aria-hidden="true" class="h-[var(--clear-box)] w-[var(--clear-box)] shrink-0"></span>
      {/if}
    </div>
  {/if}
</div>
