<script lang="ts">
  // The date field: one editable text field (the shared `TextInput`) plus a
  // portalled month-grid popover. The calendar icon sits inside the field and
  // opens the panel; typed text is filtered to the characters the `format`
  // pattern can contain and parsed strictly on commit (filter and revert, never
  // an error state). With `time`, the panel gains an hour/minute row and the
  // value carries a time. `DateInput` composes one field for a single date and
  // `DateRange` two for a range pair, so the calendar lives here once.
  import { fromAction } from 'svelte/attachments'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import CalendarIcon from '#lib/icons/CalendarIcon.svelte'
  import CaretLeftIcon from '#lib/icons/CaretLeftIcon.svelte'
  import CaretRightIcon from '#lib/icons/CaretRightIcon.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps } from './field-props'
  import Button from './Button.svelte'
  import NumberInput from './NumberInput.svelte'
  import TextInput from './TextInput.svelte'
  import { dimensionMetrics, sizeVarAction } from './size-metrics'
  import type { DateFieldSibling, DateSpan } from './date-input-core'
  import { resolvePickerRatios, type DateInputTheme, type PickerRatioOverrides } from './date-input-metrics'
  import { fieldOverrides, withLine, type TextInputRatioOverrides } from './text-input-metrics'
  import { createCalendarGrid } from './use-calendar-grid.svelte'
  import { createDateTextField } from './use-date-text-field.svelte'
  import { createTimeSegments } from './use-time-segments.svelte'
  import { useDateFieldState } from './use-date-field-state.svelte'

  const i18n = getI18nContext()

  interface Props extends ClearableProps, FieldChromeProps<PickerRatioOverrides> {
    value?: string
    onChange?: (value: string) => void
    // Display pattern, and the pattern the typed text is parsed against
    // (`DateInput`/`DateRange` resolve the default from `time` and pass it here).
    format: string
    // Edit a date-time: the panel gains an hour/minute row and the value is
    // serialized as `${date}T${HH:mm:ss}`.
    time?: boolean
    // Person-facing name of this field ("Select date", "From"), used as its
    // visible prompt and default placeholder.
    label: string
    // Accessible name; defaults to `label`, so a caller can show one prompt and
    // announce another.
    ariaLabel?: string
    // Replaces the whole input class string (the override owns the metrics).
    inputClass?: string
    // Extra classes appended after the base (or the inputClass override).
    className?: string
    // Bindable native input element.
    inputRef?: HTMLInputElement | null
    // Accessible name for the calendar affordance inside the field.
    actionLabel: string
    theme?: DateInputTheme
    // Keep the panel open after a pick, so the time can be set.
    closeOnSelect?: boolean
    // The pair's other end (a range field): the day it holds and the action
    // that takes the focus there. A field that is filled while the other end
    // is empty hands the focus over, so the range continues in the next field.
    sibling?: DateFieldSibling
    // The span the calendar highlights: the days between the two bounds read
    // as one highlighted range, its ends as the selected days.
    highlight?: DateSpan
  }

  let {
    value = '',
    onChange,
    size = 'md',
    ratios,
    format,
    time = false,
    label,
    ariaLabel,
    actionLabel,
    theme = {},
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    inputClass,
    className = '',
    inputRef = $bindable(null),
    closeOnSelect = true,
    sibling,
    highlight,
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
  // The field text rides the picker's font, radius, and paddings; the picker
  // carries no field clear/trailer keys, so those stay out of the subset.
  const fieldRatios: TextInputRatioOverrides = $derived(fieldOverrides(resolvedRatios))

  let grid = $state.raw<ReturnType<typeof createCalendarGrid> | null>(null)
  let field = $state.raw<ReturnType<typeof createDateTextField> | null>(null)

  const fieldState = useDateFieldState({
    value: () => value,
    format: () => format,
    time: () => time,
    locale: () => i18n.locale,
    label: () => label,
    ariaLabel: () => ariaLabel,
    highlight: () => highlight,
    clearable: () => clearable,
    clearPlacement: () => clearPlacement,
    defaultValue: () => defaultValue,
    sibling: () => sibling,
    closeOnSelect: () => closeOnSelect,
    onChange: next => onChange?.(next),
    onClear: () => onClear,
    getInputRef: () => inputRef,
    anchorView: day => grid?.anchorView(day),
    focusDayNode: day => grid?.focusDayNode(day),
    setFocusDay: day => grid?.setFocusDay(day),
    clearPreview: () => {
      if (field) {
        field.previewDay = ''
      }
    },
    setDraft: text => {
      if (field) {
        field.draft = text
      }
    },
  })

  // The month grid: view cursor, roving focus, day nodes, and the re-anchor
  // rules that keep it on the committed value.
  grid = createCalendarGrid({
    getOpen: () => fieldState.open,
    getSingle: () => fieldState.single,
    getAnchorDay: () => fieldState.anchorDay,
    getLocale: () => i18n.locale,
  })

  // The editable field: its draft text and the filter/parse/revert commit.
  field = createDateTextField({
    getValue: () => value,
    getValueFormat: () => fieldState.valueFormat,
    getFormat: () => format,
    getLocale: () => i18n.locale,
    getCommittedText: () => fieldState.committedText,
    getHasValue: () => fieldState.hasValue,
    getSingle: () => fieldState.single,
    getOpen: () => fieldState.open,
    onChange: next => fieldState.commitValue(next),
    previewTo: day => grid?.anchorView(day),
    openPanel: () => fieldState.openPanel(),
  })

  const panelAriaLabel = $derived(i18n.t('date.calendar'))
  const panelClearLabel = $derived(i18n.t('date.clear'))
  // The footer's clear cross rides a trimmed share of the icon slot (the share
  // the other affordance glyphs take), so it reads lighter than the calendar
  // glyph it sits beside.
  const clearIconSize = $derived(metrics.icon * 0.8)

  const isSelected = (day: string) => day === (field?.previewDay || fieldState.single)

  // Take the focus and open the panel: the pair's other end hands the focus
  // here once this field is filled, so the calendar opens where the range
  // continues.
  export function focusAndOpen(day?: string) {
    fieldState.focusAndOpen(day)
  }

  // Drop an uncommitted draft back to this field's committed text: a pair
  // clear that leaves this end's value unchanged calls it.
  export function resetDraft() {
    fieldState.resetDraft()
  }

  // The time row (rendered in the panel when `time`): the committed value's own
  // segments, edited through the shared carry-on-step helper.
  const timeSegments = createTimeSegments(
    () => value,
    next => onChange?.(next),
  )

  function handleSegmentInput(unit: 'hour' | 'minute' | 'second', event: Event): void {
    const target = event.currentTarget
    if (target instanceof HTMLInputElement) {
      timeSegments.setSegment(unit, target.value)
    }
  }
</script>

{#snippet calendarGlyph()}
  <CalendarIcon />
{/snippet}

{#snippet clearGlyph()}
  <CloseIcon />
{/snippet}

{#snippet calendarButton()}
  <!-- The field's right-hand affordance: it opens the panel from inside the
       field (the input's gutter class reserves the room it occupies). -->
  <span class="absolute inset-y-0 right-[var(--pick-pad-x)] flex items-center">
    <Button
      variant="ghost"
      size={metrics.icon}
      icon={calendarGlyph}
      ariaLabel={actionLabel}
      preventFocusSteal
      onClick={() => fieldState.toggle()} />
  </span>
{/snippet}

{#if grid && field}
<div
  class="relative min-w-0 max-w-full{fullWidth ? ' w-full' : ''}"
  bind:this={fieldState.containerRef}>
  <!-- The field is the shared text field (its own `--input-*` chrome), with the
       calendar icon inside it and its text validated against `format` on
       commit. `DateInput`/`DateRange` supply the `--pick-*` set this gutter reads, and the
       field hugs the pattern's own text unless `fullWidth` hands its width to
       the container.
  -->
  <TextInput
    bind:inputRef
    bind:value={field.draft}
    ariaLabel={fieldState.fieldAriaLabel}
    aria-haspopup="dialog"
    aria-expanded={fieldState.open}
    autocomplete="off"
    placeholder={label}
    {size}
    ratios={fieldRatios}
    {variant}
    {hideOutline}
    {fullWidth}
    inputStyle={fullWidth ? 'width:100%' : `width:${fieldState.fieldWidth}`}
    {inputClass}
    className={[
      'max-w-full pr-[calc(var(--pick-pad-x)+var(--pick-icon)+var(--pick-icon-gap))]',
      className,
    ].filter(Boolean).join(' ')}
    trailing={calendarButton}
    {clearable}
    {clearLabel}
    {clearPlacement}
    defaultValue={fieldState.defaultText}
    onClear={fieldState.handleClear}
    wrapperStyle={fieldState.clearWrapperStyle}
    oninput={field.onFieldInput}
    onblur={field.commitFieldText}
    onkeydown={field.onFieldKeydown} />

  {#if fieldState.open}
    <!-- The panel is portalled to `document.body` by `positionPanel`, so it
         cannot inherit the root's `--pick-*` set; `sizeVarAction` writes the
         same variables onto the panel itself, so it resizes with `size`. -->
    <div
      bind:this={fieldState.panelRef}
      role="dialog"
      aria-label={panelAriaLabel}
      {@attach positionPanel(() => ({
        getTrigger: () => inputRef,
        getOpen: () => fieldState.open,
        align: 'left',
        autoPlace: true,
        gap: metrics.panelGap,
      }))}
      {@attach fromAction(sizeVarAction, () => ({ prefix: 'pick', metrics }))}
      class="fixed top-0 left-0 z-40 w-[var(--pick-panel-width)] max-w-[calc(100vw-1rem)] rounded-[var(--pick-panel-radius)] border border-slate-700 bg-slate-900/95 p-[var(--pick-panel-pad)] shadow-2xl shadow-slate-950/60 backdrop-blur">
      <div class="mb-[var(--pick-block-gap)] flex items-center justify-between gap-[var(--pick-tight-gap)]">
        <button
          type="button"
          aria-label={i18n.t('date.prevMonth')}
          onclick={grid.prevMonth}
          class={`flex h-[var(--pick-nav-size)] w-[var(--pick-nav-size)] items-center justify-center rounded-[var(--pick-radius)] transition outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${theme.navButton ?? 'text-slate-400 hover:bg-slate-800 hover:text-cyan-300'}`}>
          <CaretLeftIcon size={metrics.icon} />
        </button>
        <span class="text-[length:var(--pick-sm-font)] font-semibold text-slate-200">{grid.monthLabel}</span>
        <button
          type="button"
          aria-label={i18n.t('date.nextMonth')}
          onclick={grid.nextMonth}
          class={`flex h-[var(--pick-nav-size)] w-[var(--pick-nav-size)] items-center justify-center rounded-[var(--pick-radius)] transition outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${theme.navButton ?? 'text-slate-400 hover:bg-slate-800 hover:text-cyan-300'}`}>
          <CaretRightIcon size={metrics.icon} />
        </button>
      </div>

      <div
        bind:this={grid.gridRef}
        class="grid grid-cols-7 gap-[var(--pick-tight-gap)]"
        role="grid"
        aria-label={panelAriaLabel}
        aria-multiselectable={fieldState.spanStart && fieldState.spanEnd ? 'true' : undefined}>
        <div class="contents" role="row">
          {#each grid.weekdayLabels as label}
            <div
              role="columnheader"
              class={`py-[var(--pick-tight-pad-y)] text-center text-[length:var(--pick-head-font)] font-semibold uppercase ${theme.columnHeader ?? 'text-slate-500'}`}>
              {label}
            </div>
          {/each}
        </div>
        {#each grid.weeks as week}
          <div class="contents" role="row">
            {#each week as cell, ci (cell.day ?? `blank-${ci}`)}
              <div
                role="gridcell"
                aria-selected={cell.day ? isSelected(cell.day) || fieldState.isRangeDay(cell.day) : undefined}
                class="flex justify-center">
                {#if cell.day}
                  {const selected = $derived(isSelected(cell.day))}
                  {const spanBound = $derived(fieldState.isSpanEnd(cell.day))}
                  {const between = $derived(fieldState.inSpan(cell.day))}
                  <button
                    type="button"
                    {@attach fromAction(grid.dayRef, () => cell.day)}
                    tabindex={cell.day === grid.focusDay ? 0 : -1}
                    aria-label={cell.aria}
                    aria-current={fieldState.isToday(cell.day) ? 'date' : undefined}
                    onclick={() => {
                      if (cell.day) fieldState.selectDay(cell.day)
                    }}
                    onkeydown={event => {
                      if (cell.day) grid.onDayKeydown(event, cell.day)
                    }}
                    class={`flex h-[var(--pick-cell-size)] w-[var(--pick-cell-size)] items-center justify-center rounded-[var(--pick-radius)] text-[length:var(--pick-sm-font)] transition outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
                      selected || spanBound
                        ? 'bg-cyan-500 font-semibold text-onaccent'
                        : between
                            ? `underline decoration-dotted underline-offset-2 ${theme.rangeSpan ?? 'bg-cyan-500/15 text-cyan-100'}`
                            : fieldState.isToday(cell.day)
                                ? `font-semibold ${theme.today ?? 'text-cyan-300'} hover:bg-slate-800`
                                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                    }`}>
                    {grid.numberFormat.format(cell.label)}
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        {/each}
      </div>

      {#if time}
        <!-- The hour/minute/second row: each field's panel can set its own
             time, so `time` and a range pair coexist. The boxes are steppable
             and carry no min/max, so a step past a segment's own range carries
             into the next unit (rolling the date at the top of the day)
             instead of stopping at the edge; each shows its two digits. -->
        <div class="mt-[var(--pick-block-gap)] flex items-center gap-[var(--pick-tight-gap)] border-t border-slate-800 pt-[var(--pick-block-gap)]">
          <NumberInput
            value={timeSegments.hourText}
            {size}
            ratios={fieldRatios}
            ariaLabel={i18n.t('time.hour')}
            oninput={event => handleSegmentInput('hour', event)} />
          <span aria-hidden="true" class="text-[length:var(--pick-sm-font)] text-slate-500">:</span>
          <NumberInput
            value={timeSegments.minuteText}
            {size}
            ratios={fieldRatios}
            ariaLabel={i18n.t('time.minute')}
            oninput={event => handleSegmentInput('minute', event)} />
          <span aria-hidden="true" class="text-[length:var(--pick-sm-font)] text-slate-500">:</span>
          <NumberInput
            value={timeSegments.secondText}
            {size}
            ratios={fieldRatios}
            ariaLabel={i18n.t('time.second')}
            oninput={event => handleSegmentInput('second', event)} />
        </div>
      {/if}

      <div class="mt-[var(--pick-block-gap)] flex items-center justify-between gap-[var(--pick-tight-gap)] border-t border-slate-800 pt-[var(--pick-block-gap)]">
        <span class={`min-w-0 truncate text-[length:var(--pick-sm-font)] ${theme.metaText ?? 'text-slate-500'}`}>{fieldState.fieldText}</span>
        <!-- The clear affordance is the field's own cross (the shared icon-only
             `Button`), not a text label: it reads as "clear" anywhere in the
             suite, and its accessible name still spells it out. -->
        <Button
          variant="ghost"
          size={clearIconSize}
          icon={clearGlyph}
          ariaLabel={panelClearLabel}
          tooltip={panelClearLabel}
          disabled={!fieldState.hasValue}
          onClick={() => fieldState.clear()} />
      </div>
    </div>
  {/if}
</div>
{/if}
