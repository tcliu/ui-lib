<script lang="ts">
  import DateRange from '#lib/components/DateRange.svelte'
  import { addDays, DEFAULT_DATE_FORMAT, todayIso } from '#lib/components/date-input-core.js'
  import { DATE_STAGE_DEFAULT_WIDTH, DATE_STAGE_MIN_WIDTH } from '#showcase/shell/date-stage.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import type { TriState } from '#showcase/playground/snippet-build.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { boolField, enumField, jsonField, sizeField, textField } from '#showcase/playground/snippet-field.js'
  import {
    applied,
    appliedFlag,
    eye,
    eyeFlag,
    eyeResetToggle,
    eyeToggle,
    stage,
    staged,
  } from '#showcase/playground/staged.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { DATE_RANGE_RATIOS, type DateRangeRatioOverrides } from '#lib/components/date-input-metrics.js'
  import type { DateRangeBounds } from '#lib/components/DateRange.svelte'
  import { buildDateRangeSnippet, parseDateRangeBoundsJson, readDateRangeBoundsState } from './demo-snippet'

  const DEMO_TODAY = todayIso()

  const INITIAL = {
    from: staged(addDays(DEMO_TODAY, -3), true),
    to: staged(addDays(DEMO_TODAY, 3), true),
    min: staged(''),
    max: staged(''),
    slider: staged('no' as TriState),
    step: staged(''),
    time: staged('no' as TriState),
    format: staged(DEFAULT_DATE_FORMAT),
    closeOnSelect: staged('no' as TriState),
    highlightRange: staged('no' as TriState),
    clearable: staged('no' as TriState),
    clearLabel: staged('Clear'),
    defaultValue: staged<DateRangeBounds>({}),
    inputClass: staged(''),
    className: staged(''),
    variant: staged('bordered'),
    hideOutline: staged('no' as TriState),
    fullWidth: staged('no' as TriState),
    size: staged('md'),
    ratios: staged<DateRangeRatioOverrides>({}),
    stageWidth: DATE_STAGE_DEFAULT_WIDTH,
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  const demoFrom = $derived(applied(pg.from))
  const demoTo = $derived(applied(pg.to))
  const demoFormat = $derived(applied(pg.format) || undefined)
  const demoMin = $derived(applied(pg.min) || undefined)
  const demoMax = $derived(applied(pg.max) || undefined)
  const demoInputClass = $derived(applied(pg.inputClass) || undefined)
  const demoClassName = $derived(applied(pg.className) || undefined)
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoStep = $derived.by(() => {
    const value = applied(pg.step)
    if (value === undefined || value.trim() === '') {
      return undefined
    }
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoSlider = $derived(appliedFlag(pg.slider))
  const demoTime = $derived(appliedFlag(pg.time))
  const demoCloseOnSelect = $derived(appliedFlag(pg.closeOnSelect))
  const demoHighlightRange = $derived(appliedFlag(pg.highlightRange))
  const clearable = $derived(appliedFlag(pg.clearable))
  const demoClearLabel = $derived(applied(pg.clearLabel) || undefined)
  const demoDefaultValue = $derived.by(() => {
    const value = applied(pg.defaultValue)
    return value && Object.keys(value).length > 0 ? value : undefined
  })
  const hideOutline = $derived(appliedFlag(pg.hideOutline))
  const fullWidth = $derived(appliedFlag(pg.fullWidth))
  const demoReadout = $derived.by(() => {
    const parts: string[] = []
    if (pg.from.on) {
      parts.push(`from: ${demoFrom || '—'}`)
    }
    if (pg.to.on) {
      parts.push(`to: ${demoTo || '—'}`)
    }
    return parts.join(' · ')
  })
  const variantOptions: { value: 'bordered' | 'embedded'; label: string }[] = [
    { value: 'bordered', label: 'bordered' },
    { value: 'embedded', label: 'embedded' },
  ]

  const demoVariant = $derived(variantOptions.map(option => option.value).find(value => value === applied(pg.variant)))

  function handleFrom(next: string | undefined) {
    stage(pg.from, next ?? '')
  }

  function handleTo(next: string | undefined) {
    stage(pg.to, next ?? '')
  }

  const code = $derived.by(() =>
    buildDateRangeSnippet({
      from: pg.from,
      to: pg.to,
      min: pg.min,
      max: pg.max,
      slider: pg.slider,
      step: pg.step,
      time: pg.time,
      format: pg.format,
      closeOnSelect: pg.closeOnSelect,
      highlightRange: pg.highlightRange,
      clearable: pg.clearable,
      clearLabel: pg.clearLabel,
      defaultValue: pg.defaultValue,
      variant: pg.variant,
      hideOutline: pg.hideOutline,
      fullWidth: pg.fullWidth,
      inputClass: pg.inputClass,
      className: pg.className,
      size: pg.size,
      ratios: pg.ratios,
    }),
  )

  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: '—',
      note: 'Extra classes appended to each field’s input.',
      clearable: true,
      ...eye(pg.className),
    }),
    textField({
      name: 'clearLabel',
      type: 'string?',
      defaultValue: "'Clear'",
      note: 'Accessible name for the clear button.',
      editorDefaultValue: 'Clear',
      clearable: true,
      placeholder: 'Clear',
      ...eye(pg.clearLabel),
    }),
    boolField({
      name: 'clearable',
      defaultValue: 'false',
      note: 'Appends a cross after the range that resets both ends to the default value.',
      ...eyeFlag(pg.clearable),
    }),
    boolField({
      name: 'closeOnSelect',
      defaultValue: 'auto',
      note: 'Close the panel after a day pick; unset follows the control default (closes unless `time` is on).',
      ...eyeFlag(pg.closeOnSelect),
    }),
    jsonField({
      name: 'defaultValue',
      type: '{ from?: string; to?: string }?',
      note: 'Baseline the clear button compares against; the cross hides while the bounds match it; the eye applies the object.',
      value: JSON.stringify(pg.defaultValue.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseDateRangeBoundsJson(draft)
        if (parsed) {
          stage(pg.defaultValue, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseDateRangeBoundsJson(draft) != null,
        invalidMessage: 'Invalid default-value JSON. Use an object with optional string from and to.',
        title: 'Edit default value',
      },
      toggle: eyeToggle(pg.defaultValue),
      sync: {
        kind: 'custom',
        read: (_attrs, declarations) => readDateRangeBoundsState(declarations),
      },
    }),
    textField({
      name: 'format',
      type: 'string?',
      defaultValue: "'YYYY-MM-DD'",
      note: 'Field pattern, dayjs tokens (YYYY, MM, DD, HH, mm, …); typed text is parsed against it and [bracketed] text is literal. Defaults to YYYY-MM-DD, or YYYY-MM-DD HH:mm:ss while `time` is on.',
      editorDefaultValue: DEFAULT_DATE_FORMAT,
      clearable: true,
      placeholder: DEFAULT_DATE_FORMAT,
      ...eye(pg.format),
    }),
    {
      name: 'from',
      type: 'string?',
      defaultValue: "''",
      editorDefaultValue: '',
      note: 'Optional range start as YYYY-MM-DD (a date-time while `time` is on); omitted/blank leaves the side open and an invalid date reads as unset.',
      editor: 'text',
      clearable: true,
      ...eye(pg.from),
      onChange: value => stage(pg.from, value),
      toggle: eyeResetToggle(pg.from, () => (pg.from.value = '')),
      sync: { kind: 'script', attr: 'from', unsetAbsent: true },
    },
    boolField({
      name: 'fullWidth',
      defaultValue: 'false',
      note: 'Stretches the fields and slider to their container width, for a control in a flex or grid row.',
      ...eyeFlag(pg.fullWidth),
    }),
    boolField({
      name: 'hideOutline',
      defaultValue: 'false',
      note: 'Drops each bordered field’s border and focus border while keeping its surface, padding, and text metrics.',
      ...eyeFlag(pg.hideOutline),
    }),
    boolField({
      name: 'highlightRange',
      defaultValue: 'false',
      note: 'Highlight the days between the two ends in each end’s calendar, so the range reads as one span; the ends stay the selected days.',
      ...eyeFlag(pg.highlightRange),
    }),
    textField({
      name: 'inputClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces each field’s default input classes.',
      clearable: true,
      ...eye(pg.inputClass),
    }),
    {
      name: 'inputRef',
      type: 'HTMLInputElement | null',
      defaultValue: 'null',
      note: 'Bindable native input for the range’s `from` end.',
    },
    textField({
      name: 'max',
      type: 'string?',
      defaultValue: '—',
      note: 'Optional slider domain ceiling as an ISO day; omitted sides open around the current values.',
      clearable: true,
      ...eye(pg.max),
    }),
    textField({
      name: 'min',
      type: 'string?',
      defaultValue: '—',
      note: 'Optional slider domain floor as an ISO day; omitted sides open around the current values.',
      clearable: true,
      ...eye(pg.min),
    }),
    componentRatiosField({
      base: DATE_RANGE_RATIOS,
      type: 'DateRangeRatioOverrides?',
      note: 'Partial override of the field-gutter, outside clear-gap, and calendar ratios; the field text follows the picker font and paddings, and the calendar icon gap derives from the range gap.',
      value: pg.ratios,
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels. Scales every field, its calendar, and the slider.',
      ...eye(pg.size),
    }),
    boolField({
      name: 'slider',
      defaultValue: 'false',
      note: 'Render the dual-thumb day slider under the fields; with `time` it defaults to 1-day steps and keeps each end’s clock.',
      ...eyeFlag(pg.slider),
    }),
    {
      name: 'step',
      type: 'number?',
      defaultValue: '—',
      note: 'Slider step in days, or hours when `time` is on; defaults to 1 day (24 hours with `time`). Use 1 with `time` for hourly steps.',
      editor: 'number',
      clearable: true,
      ...eye(pg.step),
      onChange: value => stage(pg.step, value),
      toggle: eyeToggle(pg.step),
      sync: { kind: 'number' },
    },
    boolField({
      name: 'time',
      defaultValue: 'false',
      note: 'Edit a date-time: every panel gains an hour/minute/second row, and values serialize as YYYY-MM-DDTHH:mm:ss. A segment stepped past its range carries into the next unit (23:59:59 + 1s rolls the date).',
      ...eyeFlag(pg.time),
    }),
    {
      name: 'to',
      type: 'string?',
      defaultValue: "''",
      editorDefaultValue: '',
      note: 'Optional range end as YYYY-MM-DD (a date-time while `time` is on); omitted/blank leaves the side open and an invalid date reads as unset.',
      editor: 'text',
      clearable: true,
      ...eye(pg.to),
      onChange: value => stage(pg.to, value),
      toggle: eyeResetToggle(pg.to, () => (pg.to.value = '')),
      sync: { kind: 'script', attr: 'to', unsetAbsent: true },
    },
    enumField({
      name: 'variant',
      type: "'bordered' | 'embedded'",
      defaultValue: "'bordered'",
      note: 'Chrome variant; embedded drops each field’s border, background, and focus ring for a picker rendered inside another surface.',
      options: variantOptions,
      placeholder: 'bordered',
      clearLabel: 'Clear variant',
      ...eye(pg.variant),
    }),
    {
      name: 'theme',
      type: 'DateInputTheme?',
      defaultValue: '—',
      note: 'Optional per-part color overrides; omitted keys keep the app palette.',
    },
    {
      name: 'onClear',
      type: '() => void',
      defaultValue: 'resets to defaultValue',
      note: 'Clear handler; falls back to resetting both ends to the default value when omitted.',
    },
    {
      name: 'onFrom',
      type: '(value: string | undefined) => void',
      defaultValue: '—',
      note: 'Called with the picked range start, or `undefined` when it is cleared at the slider edge.',
    },
    {
      name: 'onTo',
      type: '(value: string | undefined) => void',
      defaultValue: '—',
      note: 'Called with the picked range end, or `undefined` when it is cleared at the slider edge.',
    },
  ])
</script>

<ShowcasePage
  {fields}
  title="DateRange"
  {code}
  {history}
  stage={{ minWidth: DATE_STAGE_MIN_WIDTH }}
  bind:stageWidth={pg.stageWidth}
  sync={{ tag: 'DateRange' }}
  scope={{}}>
  <DateRange
    from={pg.from.on ? demoFrom : undefined}
    to={pg.to.on ? demoTo : undefined}
    onFrom={pg.from.on ? handleFrom : undefined}
    onTo={pg.to.on ? handleTo : undefined}
    min={demoMin}
    max={demoMax}
    slider={demoSlider}
    step={demoStep}
    time={demoTime}
    closeOnSelect={demoCloseOnSelect}
    highlightRange={demoHighlightRange}
    {clearable}
    clearLabel={demoClearLabel}
    defaultValue={demoDefaultValue}
    format={demoFormat}
    variant={demoVariant}
    {hideOutline}
    {fullWidth}
    inputClass={demoInputClass}
    className={demoClassName}
    size={demoSize}
    ratios={demoRatios} />
  {#if demoReadout}
    <span class="text-sm text-slate-400">{demoReadout}</span>
  {/if}
</ShowcasePage>
