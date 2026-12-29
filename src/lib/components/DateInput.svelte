<script lang="ts">
  // The single date input: one editable field with its own calendar. `DateField`
  // owns the field chrome and the calendar; this layer resolves the default
  // pattern and labels the field. A from/to pair lives in `DateRange`.
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps } from './field-props'
  import DateField from './DateField.svelte'
  import Slider from './Slider.svelte'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import {
    DATETIME_VALUE_FORMAT,
    DEFAULT_DATE_FORMAT,
    DEFAULT_DATETIME_FORMAT,
    todayIso,
  } from './date-input-core'
  import { dateBoundDay, dayOrdinal } from './date-range-core'
  import {
    resolvePickerRatios,
    type DateInputTheme,
    type PickerRatioOverrides,
  } from './date-input-metrics'
  import { withLine } from './text-input-metrics'
  import { createDateInputSlider } from './use-date-input-slider.svelte'

  const i18n = getI18nContext()

  interface Props extends ClearableProps, FieldChromeProps<PickerRatioOverrides> {
    // Edit a date-time: the panel gains an hour/minute/second row and the
    // value serializes as `${date}T${HH:mm:ss}`.
    time?: boolean
    value?: string
    onChange?: (value: string) => void
    // Optional day bounds for the slider domain; omitted sides open around
    // the current value.
    min?: string
    max?: string
    // Render the single-thumb day slider under the field; defaults off.
    slider?: boolean
    // Visible prompt (defaults to the shared "Select date" / "Select date and
    // time" message).
    placeholder?: string
    // Accessible name for the field; defaults to the prompt.
    ariaLabel?: string
    // Replaces the field's input class string.
    inputClass?: string
    // Extra classes appended after the field's input base.
    className?: string
    // Bindable native input element.
    inputRef?: HTMLInputElement | null
    // Display pattern, and the pattern typed text is parsed against; defaults
    // to a date, or a date-time when `time` is set.
    format?: string
    theme?: DateInputTheme
    // Close the panel after a day pick; defaults to closing, except when the
    // field edits a time, where the pick only starts the entry.
    closeOnSelect?: boolean
  }

  let {
    time = false,
    value = '',
    onChange,
    min,
    max,
    slider = false,
    size = 'md',
    ratios,
    placeholder,
    ariaLabel,
    format,
    theme = {},
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    inputClass,
    className,
    inputRef = $bindable(null),
    closeOnSelect,
    defaultValue,
    clearable = false,
    clearLabel,
    clearPlacement,
    onClear,
  }: Props = $props()

  const resolvedRatios = $derived(resolvePickerRatios(ratios))
  // The picker's line box follows its font, so a font retune carries the panel
  // rows and the field's calendar affordance with it.
  const metrics = $derived(dimensionMetrics(size, withLine(resolvedRatios)))
  const inputStyle = $derived(sizeVarStyle('pick', metrics))
  const displayFormat = $derived(format ?? (time ? DEFAULT_DATETIME_FORMAT : DEFAULT_DATE_FORMAT))
  const valueFormat = $derived(time ? DATETIME_VALUE_FORMAT : DEFAULT_DATE_FORMAT)
  const closeOnPick = $derived(closeOnSelect ?? !time)
  const message = $derived(placeholder ?? i18n.t(time ? 'date.selectTime' : 'date.select'))
  const calendarLabel = $derived(i18n.t('date.calendar'))
  const layoutClass = $derived.by(() => {
    if (slider) {
      return `flex min-w-0 flex-col gap-[var(--pick-slider-gap)] ${fullWidth ? 'w-full' : 'w-fit max-w-full'}`
    }
    const width = fullWidth ? 'w-full min-w-0' : 'max-w-full'
    return `flex items-center ${width} gap-[var(--pick-gap)]`
  })
  const minDay = $derived(dateBoundDay(min, valueFormat, i18n.locale))
  const maxDay = $derived(dateBoundDay(max, valueFormat, i18n.locale))
  const minOrdinal = $derived(minDay ? (dayOrdinal(minDay) ?? undefined) : undefined)
  const maxOrdinal = $derived(maxDay ? (dayOrdinal(maxDay) ?? undefined) : undefined)
  const today = dayOrdinal(todayIso()) ?? 0
  const resolvedSliderLabel = $derived(`${ariaLabel ?? message} ${i18n.t('number.slider')}`)

  function commitValue(next: string) {
    onChange?.(next)
  }

  const sliderState = createDateInputSlider({
    enabled: () => slider,
    value: () => value,
    valueFormat: () => valueFormat,
    time: () => time,
    locale: () => i18n.locale,
    min: () => minOrdinal,
    max: () => maxOrdinal,
    origin: () => today,
    write: commitValue,
  })

  function handleSliderValues(next: number[]) {
    const value = next[0]
    if (value !== undefined) sliderState.onInputValue(value)
  }

  function handleSliderKeydown(event: KeyboardEvent) {
    sliderState.onKeydown(event)
  }

  function handleSliderFreeze() {
    sliderState.freeze()
  }

  function handleSliderRelease() {
    sliderState.release()
  }
</script>

<div class={layoutClass} style={inputStyle}>
  <div class={slider ? 'flex items-center max-w-full gap-[var(--pick-gap)]' : 'contents'}>
    <DateField
      bind:inputRef
      value={value}
      onChange={commitValue}
      {size}
      {ratios}
      format={displayFormat}
      {time}
      label={message}
      {ariaLabel}
      actionLabel={calendarLabel}
      {theme}
      {variant}
      {hideOutline}
      {fullWidth}
      {inputClass}
      {className}
      closeOnSelect={closeOnPick}
      {defaultValue}
      {clearable}
      {clearLabel}
      {clearPlacement}
      {onClear} />
  </div>
  {#if slider}
    <Slider
      min={sliderState.bounds.min}
      max={sliderState.bounds.max}
      step={1}
      values={[sliderState.thumb]}
      {size}
      ariaLabel={resolvedSliderLabel}
      onValuesChange={handleSliderValues}
      onKeydown={handleSliderKeydown}
      onInteractionStart={handleSliderFreeze}
      onInteractionEnd={handleSliderRelease} />
  {/if}
</div>
