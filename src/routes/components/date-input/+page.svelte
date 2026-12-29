<script lang="ts">
  import DateInput from '#lib/components/DateInput.svelte'
  import { DEFAULT_DATE_FORMAT, todayIso } from '#lib/components/date-input-core.js'
  import { DATE_STAGE_DEFAULT_WIDTH, DATE_STAGE_MIN_WIDTH } from '#showcase/shell/date-stage.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import type { TriState } from '#showcase/playground/snippet-build.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { boolField, enumField, sizeField, textField } from '#showcase/playground/snippet-field.js'
  import { applied, appliedFlag, eye, eyeFlag, eyeResetToggle, stage, staged } from '#showcase/playground/staged.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { PICKER_RATIOS, type PickerRatioOverrides } from '#lib/components/date-input-metrics.js'
  import { buildDateInputSnippet } from './demo-snippet'

  const DEMO_TODAY = todayIso()

  const INITIAL = {
    value: staged(DEMO_TODAY, true),
    min: staged(''),
    max: staged(''),
    slider: staged('no' as TriState),
    time: staged('no' as TriState),
    format: staged(DEFAULT_DATE_FORMAT),
    placeholder: staged(''),
    ariaLabel: staged(''),
    inputClass: staged(''),
    className: staged(''),
    closeOnSelect: staged('no' as TriState),
    clearable: staged('no' as TriState),
    clearLabel: staged('Clear'),
    clearPlacement: staged('auto'),
    defaultValue: staged(''),
    variant: staged('bordered'),
    hideOutline: staged('no' as TriState),
    fullWidth: staged('no' as TriState),
    size: staged('md'),
    ratios: staged<PickerRatioOverrides>({}),
    stageWidth: DATE_STAGE_DEFAULT_WIDTH,
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  const demoFormat = $derived(applied(pg.format) || undefined)
  const demoMin = $derived(applied(pg.min) || undefined)
  const demoMax = $derived(applied(pg.max) || undefined)
  const demoSlider = $derived(appliedFlag(pg.slider))
  const demoPlaceholder = $derived(applied(pg.placeholder) || undefined)
  const demoAriaLabel = $derived(applied(pg.ariaLabel) || undefined)
  const demoInputClass = $derived(applied(pg.inputClass) || undefined)
  const demoClassName = $derived(applied(pg.className) || undefined)
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoTime = $derived(appliedFlag(pg.time))
  const demoCloseOnSelect = $derived(appliedFlag(pg.closeOnSelect))
  const clearable = $derived(appliedFlag(pg.clearable))
  const demoClearLabel = $derived(applied(pg.clearLabel) || undefined)
  const variantOptions: { value: 'bordered' | 'embedded'; label: string }[] = [
    { value: 'bordered', label: 'bordered' },
    { value: 'embedded', label: 'embedded' },
  ]
  const clearPlacementOptions: { value: 'auto' | 'inside' | 'outside'; label: string }[] = [
    { value: 'auto', label: 'auto' },
    { value: 'inside', label: 'inside' },
    { value: 'outside', label: 'outside' },
  ]

  const demoClearPlacement = $derived(
    clearPlacementOptions.map(option => option.value).find(value => value === applied(pg.clearPlacement)),
  )
  const demoDefaultValue = $derived(applied(pg.defaultValue) || undefined)
  const hideOutline = $derived(appliedFlag(pg.hideOutline))
  const fullWidth = $derived(appliedFlag(pg.fullWidth))
  const demoVariant = $derived(variantOptions.map(option => option.value).find(value => value === applied(pg.variant)))

  const code = $derived.by(() =>
    buildDateInputSnippet({
      value: pg.value,
      min: pg.min,
      max: pg.max,
      slider: pg.slider,
      time: pg.time,
      format: pg.format,
      placeholder: pg.placeholder,
      ariaLabel: pg.ariaLabel,
      inputClass: pg.inputClass,
      className: pg.className,
      closeOnSelect: pg.closeOnSelect,
      clearable: pg.clearable,
      clearLabel: pg.clearLabel,
      clearPlacement: pg.clearPlacement,
      defaultValue: pg.defaultValue,
      variant: pg.variant,
      hideOutline: pg.hideOutline,
      fullWidth: pg.fullWidth,
      size: pg.size,
      ratios: pg.ratios,
    }),
  )

  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'ariaLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Accessible name for the field; defaults to the prompt.',
      clearable: true,
      ...eye(pg.ariaLabel),
    }),
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: '—',
      note: 'Extra classes appended to the input.',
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
    enumField({
      name: 'clearPlacement',
      type: "'auto' | 'inside' | 'outside'",
      defaultValue: "'auto'",
      note: 'Inside sits left of the calendar affordance; outside sits after the field; auto renders outside because the calendar owns the right edge.',
      options: clearPlacementOptions,
      placeholder: 'auto',
      clearLabel: 'Clear placement',
      ...eye(pg.clearPlacement),
    }),
    boolField({
      name: 'clearable',
      defaultValue: 'false',
      note: 'Appends a cross button that clears the value.',
      ...eyeFlag(pg.clearable),
    }),
    boolField({
      name: 'closeOnSelect',
      defaultValue: 'auto',
      note: 'Close the panel after a day pick; unset follows the control default (closes unless `time` is on).',
      ...eyeFlag(pg.closeOnSelect),
    }),
    textField({
      name: 'defaultValue',
      type: 'string?',
      defaultValue: "''",
      note: 'Baseline the clear button compares against; the cross hides while the value matches it and a fallback clear resets to it.',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.defaultValue),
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
    boolField({
      name: 'fullWidth',
      defaultValue: 'false',
      note: 'Stretches the field to its container width, for a field in a flex or grid row.',
      ...eyeFlag(pg.fullWidth),
    }),
    boolField({
      name: 'hideOutline',
      defaultValue: 'false',
      note: 'Drops the bordered field’s border and focus border while keeping its surface, padding, and text metrics.',
      ...eyeFlag(pg.hideOutline),
    }),
    textField({
      name: 'inputClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the field’s default input classes.',
      clearable: true,
      ...eye(pg.inputClass),
    }),
    { name: 'inputRef', type: 'HTMLInputElement | null', defaultValue: 'null', note: 'Bindable native input element.' },
    textField({
      name: 'max',
      type: 'string?',
      defaultValue: '—',
      note: 'Optional slider domain ceiling as an ISO day; omitted sides open around the current value.',
      clearable: true,
      ...eye(pg.max),
    }),
    textField({
      name: 'min',
      type: 'string?',
      defaultValue: '—',
      note: 'Optional slider domain floor as an ISO day; omitted sides open around the current value.',
      clearable: true,
      ...eye(pg.min),
    }),
    textField({
      name: 'placeholder',
      type: 'string?',
      defaultValue: '—',
      note: 'Prompt shown while the field is empty; defaults to the shared message.',
      clearable: true,
      ...eye(pg.placeholder),
    }),
    componentRatiosField({
      base: PICKER_RATIOS,
      type: 'PickerRatioOverrides?',
      note: 'Partial override of the field-gutter and calendar ratios; the field text follows the picker font and paddings, and the calendar icon gap derives from the range gap.',
      value: pg.ratios,
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels. Scales the field, its calendar, and the slider.',
      ...eye(pg.size),
    }),
    boolField({
      name: 'slider',
      defaultValue: 'false',
      note: 'Render the single-thumb day slider under the field.',
      ...eyeFlag(pg.slider),
    }),
    boolField({
      name: 'time',
      defaultValue: 'false',
      note: 'Edit a date-time: the panel gains an hour/minute/second row, and the value serializes as YYYY-MM-DDTHH:mm:ss. A segment stepped past its range carries into the next unit (23:59:59 + 1s rolls the date).',
      ...eyeFlag(pg.time),
    }),
    {
      name: 'value',
      type: 'string?',
      defaultValue: "''",
      editorDefaultValue: '',
      note: 'Selected date as YYYY-MM-DD (a date-time while `time` is on); an invalid date reads as unset. Typing is validated on commit (a valid date writes back, anything else reverts); the eye resets to the default.',
      editor: 'text',
      clearable: true,
      ...eye(pg.value),
      onChange: value => stage(pg.value, value),
      toggle: eyeResetToggle(pg.value, () => (pg.value.value = '')),
      sync: { kind: 'script', attr: 'value', unsetAbsent: true },
    },
    enumField({
      name: 'variant',
      type: "'bordered' | 'embedded'",
      defaultValue: "'bordered'",
      note: 'Chrome variant; embedded drops the field’s border, background, and focus ring for a picker rendered inside another surface.',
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
      name: 'onChange',
      type: '(value: string) => void',
      defaultValue: '—',
      note: 'Called with the picked date (or reset).',
    },
    {
      name: 'onClear',
      type: '() => void',
      defaultValue: 'resets to defaultValue',
      note: 'Clear handler; falls back to resetting the value to the default when omitted.',
    },
  ])
</script>

<ShowcasePage
  {fields}
  title="DateInput"
  {code}
  {history}
  stage={{ minWidth: DATE_STAGE_MIN_WIDTH }}
  bind:stageWidth={pg.stageWidth}
  sync={{ tag: 'DateInput' }}
  scope={{}}>
  <DateInput
    time={demoTime}
    value={pg.value.value}
    onChange={value => (pg.value.value = value)}
    min={demoMin}
    max={demoMax}
    slider={demoSlider}
    closeOnSelect={demoCloseOnSelect}
    {clearable}
    clearLabel={demoClearLabel}
    clearPlacement={demoClearPlacement}
    defaultValue={demoDefaultValue}
    variant={demoVariant}
    {hideOutline}
    {fullWidth}
    format={demoFormat}
    placeholder={demoPlaceholder}
    ariaLabel={demoAriaLabel}
    inputClass={demoInputClass}
    className={demoClassName}
    size={demoSize}
    ratios={demoRatios} />
  <span class="text-sm text-slate-400">value: {pg.value.value || '—'}</span>
</ShowcasePage>
