<script module lang="ts">
  import { PANEL_GAP_RATIO } from '#lib/dropdown-chrome.js'

  // The panel's own floor and chrome plus its tight chip-row layout ratios.
  export const COLUMN_FILTER_RATIOS = {
    minW: 12,
    gap: 0.25,
    panelPad: 0.375,
    radius: 0.5,
    dot: 0.3125,
    dotRing: 0.125,
    panelGap: PANEL_GAP_RATIO,
    clearGutter: 1.625,
  }
  export type ColumnFilterRatios = typeof COLUMN_FILTER_RATIOS
  export type ColumnFilterRatioOverrides = Partial<ColumnFilterRatios>
</script>

<script lang="ts">
  import { tick, untrack } from 'svelte'
  import Button from './Button.svelte'
  import AutoComplete from './AutoComplete.svelte'
  import ClearButton from './ClearButton.svelte'
  import DateRange from './DateRange.svelte'
  import NumberRange from './NumberRange.svelte'
  import TagInput from './TagInput.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'
  import FilterIcon from '#lib/icons/FilterIcon.svelte'
  import { useDropdown } from '#lib/actions/use-dropdown.svelte.js'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import { DEFAULT_PANEL_CLASS } from './select-dropdown-styles'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { resolveClearMetrics, TEXT_INPUT_RATIOS } from './text-input-metrics'
  import type { SizeInput } from '#lib/size-scale.js'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import {
    filterOptionLabel,
    filterOptionLabels,
    filterOptionValue,
    filterOptionValues,
    isColumnFilterActive,
    isDateTimeRangeFilter,
    isNumberRangeFilter,
    type ColumnFilterValue,
    type DateTimeRangeFilter,
    type DateRangeFilter,
    type NumberRangeFilter,
  } from './table-column-filters'

  // One column's filter, opened from a funnel trigger in its header: the panel
  // holds one of the four filter surfaces — a free-text AutoComplete (single
  // value), a TagInput whose tags are the selected values (multiple values, OR
  // within the column), a NumberRange for numeric bounds, or a DateRange pair
  // (with `time` for date-time bounds). The text and multi-value surfaces
  // own their in-field clear, and the numeric NumberRange owns its trailing
  // clear cross; the date range has no in-field clear, so the panel's trailing
  // ClearButton owns clearing it while a bound is set. The trigger tints while
  // the column is filtered.
  interface Props {
    // Header text, used to label the trigger, the panel, and the clear action.
    column: string
    // Current filter value: text for a single-value filter, selected values for
    // a multi-value filter, or bounds for a range filter (`{ min?, max? }`
    // numeric or `{ from?, to? }` date/date-time).
    value: ColumnFilterValue
    options: SelectOption[]
    // Multi-select mode: options become tags and narrow by exact value.
    multiple?: boolean
    // Number-range mode: the panel hosts a NumberRange; the value is `{ min?, max? }`.
    range?: boolean
    rangeMin?: number
    rangeMax?: number
    rangeStep?: number
    // Date-range mode: the panel hosts a DateRange pair; the value is `{ from?, to? }`.
    dateRange?: boolean
    // Date-time-range mode: the DateRange pair carries `time`; the value
    // is `{ from?, to? }` of ISO date-time instants.
    dateTimeRange?: boolean
    onInput: (value: string) => void
    // Multi-select tag notification; ignored in single-value mode.
    onValuesChange?: (values: string[]) => void
    // Range-filter notification; ignored outside range mode.
    onRangeChange?: (value: NumberRangeFilter) => void
    // Date-range notification; ignored outside date-range mode.
    onDateRangeChange?: (value: DateRangeFilter) => void
    // Date-time-range notification; ignored outside date-time-range mode.
    onDateTimeRangeChange?: (value: DateTimeRangeFilter) => void
    onClear: () => void
    size?: SizeInput
    // Partial override of the filter panel's own ratios.
    ratios?: ColumnFilterRatioOverrides
  }

  let {
    column,
    value,
    options,
    multiple = false,
    range = false,
    rangeMin,
    rangeMax,
    rangeStep,
    dateRange = false,
    dateTimeRange = false,
    onInput,
    onValuesChange,
    onRangeChange,
    onDateRangeChange,
    onDateTimeRangeChange,
    onClear,
    size = 'md',
    ratios,
  }: Props = $props()

  // The panel's own floor and chrome ride the shared axis; the field keeps the
  // table's size. The badge dot marks a column with a set filter without
  // changing the glyph's shape.
  const resolvedRatios = $derived({ ...COLUMN_FILTER_RATIOS, ...ratios })
  const filterMetrics = $derived(
    dimensionMetrics(size, {
      minW: resolvedRatios.minW,
      gap: resolvedRatios.gap,
      panelPad: resolvedRatios.panelPad,
      radius: resolvedRatios.radius,
      dot: resolvedRatios.dot,
      dotRing: resolvedRatios.dotRing,
      panelGap: resolvedRatios.panelGap,
    }),
  )
  const filterStyle = $derived(sizeVarStyle('filter', filterMetrics))
  const tagRatios = $derived({ gap: resolvedRatios.gap, clearGutter: resolvedRatios.clearGutter })
  // The date-range clear sits in a fixed slot at its own size-derived box, so
  // toggling the filter never mounts/unmounts the cross and re-centers the
  // panel around a different width.
  const clearMetrics = $derived(resolveClearMetrics(size, TEXT_INPUT_RATIOS.padX, TEXT_INPUT_RATIOS))

  const i18n = getI18nContext()
  const label = $derived(i18n.t('table.filterColumn', { column }))
  const placeholder = $derived(i18n.t('table.filter'))
  const clearLabel = $derived(i18n.t('table.clear', { name: column }))
  const active = $derived(isColumnFilterActive(value))
  const rangeValue = $derived(isNumberRangeFilter(value) ? value : {})
  const dateRangeMode = $derived(dateRange || dateTimeRange)
  const dateRangeValue = $derived(
    dateRangeMode && isDateTimeRangeFilter(value) ? value : {},
  )
  const selectedValues = $derived(
    Array.isArray(value) ? value : typeof value === 'string' && value.trim() !== '' ? [value] : [],
  )
  // A filter option's canonical value is the match key; its label is the
  // display text in both the single field and the multi-value tags.
  const tagOptions = $derived(filterOptionLabels(options))
  const selectedLabels = $derived(selectedValues.map(entry => filterOptionLabel(options, entry)))

  let open = $state(false)
  let containerRef = $state<HTMLSpanElement | null>(null)
  let triggerRef = $state<HTMLButtonElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)
  let inputRef = $state<HTMLInputElement | null>(null)
  let rangeRef = $state<{ focus: () => void } | null>(null)
  let dateRangeRef = $state<HTMLInputElement | null>(null)
  let dateFrom = $state('')
  let dateTo = $state('')
  let lastDateFrom = ''
  let lastDateTo = ''
  let dateEmitQueued = false
  let singleDraft = $state('')
  let lastSingleValue: string | null = null

  // The date pair keeps local drafts so a swap emitted by DateRange's two
  // callbacks merges both ends before the parent re-renders; external filter
  // changes sync back into the drafts.
  $effect(() => {
    const nextFrom = dateRangeValue.from ?? ''
    const nextTo = dateRangeValue.to ?? ''
    if (nextFrom !== lastDateFrom) {
      lastDateFrom = nextFrom
      dateFrom = nextFrom
    }
    if (nextTo !== lastDateTo) {
      lastDateTo = nextTo
      dateTo = nextTo
    }
  })

  // The single-value field keeps the typed text separate from the committed
  // canonical filter value: a prop echo of our own emission keeps the draft,
  // while an external change resolves to the option's display label. Blur and
  // option picks resolve the label without rewriting the filter value. Track
  // the resolved label so an options/locale change refreshes a label-backed
  // draft without clobbering free-typed text.
  let lastSingleLabel = ''
  $effect(() => {
    const next = typeof value === 'string' ? value : ''
    const resolvedLabel = next === '' ? '' : filterOptionLabel(options, next)
    if (next !== lastSingleValue) {
      lastSingleValue = next
      lastSingleLabel = resolvedLabel
      const draftCanonical = untrack(() => filterOptionValue(options, singleDraft))
      if (draftCanonical === next) {
        return
      }
      singleDraft = resolvedLabel
      return
    }
    if (resolvedLabel !== lastSingleLabel) {
      const showingLabel = untrack(() => singleDraft) === lastSingleLabel
      if (showingLabel) singleDraft = resolvedLabel
      lastSingleLabel = resolvedLabel
    }
  })

  function handleSingleFocusOut(): void {
    if (multiple || range || dateRangeMode) {
      return
    }
    const canonical = filterOptionValue(options, singleDraft)
    const display = canonical === '' ? '' : filterOptionLabel(options, canonical)
    if (display !== singleDraft) {
      singleDraft = display
    }
  }

  function numberRangePayload(min: number | undefined, max: number | undefined): NumberRangeFilter {
    return {
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
    }
  }

  function dateRangePayload(fromValue: string, toValue: string): DateTimeRangeFilter {
    const from = fromValue.trim()
    const to = toValue.trim()
    return {
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }
  }

  function emitDateRange(next: DateTimeRangeFilter) {
    if (dateTimeRange) {
      onDateTimeRangeChange?.(next)
    } else {
      onDateRangeChange?.(next)
    }
  }

  // A wrong-side commit makes DateRange report both ends in sequence; coalesce
  // same-turn pair updates into one final emission.
  function scheduleDateRangeEmit() {
    if (dateEmitQueued) {
      return
    }
    dateEmitQueued = true
    queueMicrotask(() => {
      dateEmitQueued = false
      emitDateRange(dateRangePayload(dateFrom, dateTo))
    })
  }

  function handleDateFrom(next: string | undefined) {
    dateFrom = next ?? ''
    lastDateFrom = dateFrom
    scheduleDateRangeEmit()
  }

  function handleDateTo(next: string | undefined) {
    dateTo = next ?? ''
    lastDateTo = dateTo
    scheduleDateRangeEmit()
  }

  function close(focusTrigger = false): void {
    open = false
    if (focusTrigger) {
      triggerRef?.focus()
    }
  }

  async function toggle(): Promise<void> {
    open = !open
  }

  // The panel portals to `body`, so a responsive column hidden by a browser
  // resize would otherwise leave its detached filter floating on screen.
  $effect(() => {
    if (!open) {
      return
    }
    const handleResize = () => close()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  })

  // The panel portals into place after `open` flips, so focus the field once
  // the mount and its `inputRef` binding have settled.
  $effect(() => {
    if (!open) {
      return
    }
    const target = range ? rangeRef : dateRangeMode ? dateRangeRef : inputRef
    void tick().then(() => target?.focus())
  })

  // Nested portalled overlays (the field's suggestion listbox or date picker)
  // register on the shared overlay stack, so ownership, Escape ordering, and
  // outside-click inclusion all come from `useDropdown` rather than a DOM query.
  useDropdown(() => ({
    isOpen: () => open,
    container: () => containerRef,
    onOutsideClick: () => close(),
    // Escape from the trigger or the panel closes and restores focus, so the
    // unmounting panel never drops focus to the body. A nested overlay is
    // topmost on the shared stack and consumes its own Escape first.
    onEscape: () => close(true),
    // The shared overlay stack owns focusout dismissal, including focus leaving
    // a nested portalled overlay or tabbing past every owned surface.
    onFocusOut: () => close(),
    panel: () => panelRef,
  }))

  function handleClear(): void {
    if (!multiple && !range && !dateRangeMode) {
      singleDraft = ''
    }
    onClear()
    if (range) {
      void tick().then(() => rangeRef?.focus())
    } else if (dateRangeMode) {
      void tick().then(() => dateRangeRef?.focus())
    } else {
      inputRef?.focus()
    }
  }

</script>

<span
  class="column-filter relative inline-flex"
  style={filterStyle}
  bind:this={containerRef}>
  {#snippet triggerIcon()}
    <FilterIcon variant="thin" scale={0.8} />
  {/snippet}
  <span class="relative inline-flex">
    <Button
      variant="ghost"
      size={size}
      className={active ? 'text-cyan-400' : 'text-slate-400'}
      ariaLabel={label}
      tooltip={label}
      ariaExpanded={open}
      onClick={toggle}
      bind:buttonEl={triggerRef}
      icon={triggerIcon} />
    {#if active}
      <!-- The same bar mark, accented and badged: a filtered column keeps the
           glyph's shape and adds ink instead of swapping icons. -->
      <span
        class="pointer-events-none absolute top-0 right-0 h-[var(--filter-dot)] w-[var(--filter-dot)] translate-x-1/4 -translate-y-1/4 rounded-full bg-cyan-400 ring-[length:var(--filter-dot-ring)] ring-slate-900"
        data-filter-badge
        aria-hidden="true"></span>
    {/if}
  </span>
  {#if open}
    <div
      bind:this={panelRef}
      {@attach positionPanel(() => ({ getTrigger: () => triggerRef, getOpen: () => open, align: 'center', gap: filterMetrics.panelGap }))}
      class="panel fixed top-0 left-0 z-40 {multiple || range || dateRangeMode
        ? 'w-fit'
        : 'min-w-[var(--filter-min-w,max-content)]'} rounded-[var(--filter-radius,0.5rem)] border border-slate-700 bg-slate-900/95 p-[var(--filter-panel-pad,0.375rem)] shadow-2xl shadow-slate-950/60 backdrop-blur will-change-transform"
      style={filterStyle}
      role="group"
      aria-label={label}>
      <div class="flex items-center gap-[var(--filter-gap)]">
        <div
          class="min-w-0 flex-1"
          onfocusout={handleSingleFocusOut}
          onblur={handleSingleFocusOut}>
          {#if dateRangeMode}
            <DateRange
              bind:inputRef={dateRangeRef}
              time={dateTimeRange}
              from={dateFrom}
              to={dateTo}
              onFrom={handleDateFrom}
              onTo={handleDateTo}
              {size} />
          {:else if range}
            <NumberRange
              bind:this={rangeRef}
              {size}
              ariaLabel={label}
              from={rangeValue.min}
              to={rangeValue.max}
              min={rangeMin}
              max={rangeMax}
              step={rangeStep}
              clearable
              clearLabel={clearLabel}
              onClear={handleClear}
              onFrom={value => onRangeChange?.(numberRangePayload(value, rangeValue.max))}
              onTo={value => onRangeChange?.(numberRangePayload(rangeValue.min, value))} />
          {:else if multiple}
            <TagInput
              bind:inputRef
              value={selectedLabels}
              options={tagOptions}
              {size}
              ratios={tagRatios}
              ariaLabel={label}
              placeholder={placeholder}
              clearable
              clearLabel={clearLabel}
              onClear={handleClear}
              onChange={labels =>
                onValuesChange?.(filterOptionValues(options, labels))} />
          {:else}
            <AutoComplete
              bind:inputRef
              bind:value={singleDraft}
              {options}
              {size}
              ariaLabel={label}
              placeholder={placeholder}
              panelClass={DEFAULT_PANEL_CLASS}
              clearable
              clearPlacement="inside"
              clearLabel={clearLabel}
              onClear={handleClear}
              onInput={text => onInput(filterOptionValue(options, text))} />
          {/if}
        </div>
        {#if dateRangeMode}
          <span
            data-filter-clear-slot
            class="inline-flex shrink-0 items-center justify-center"
            style={`width:${clearMetrics.box}px;height:${clearMetrics.box}px`}>
            {#if active}
              <ClearButton ariaLabel={clearLabel} {size} onClick={handleClear} />
            {/if}
          </span>
        {/if}
      </div>
    </div>
  {/if}
</span>
