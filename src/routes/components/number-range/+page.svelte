<script lang="ts">
  import NumberRange, { NUMBER_RANGE_RATIOS } from '#lib/components/NumberRange.svelte'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { boolField, jsonField, sizeField, textField } from '#showcase/playground/snippet-field.js'
  import { applied, appliedFlag, eye, eyeFlag, eyeToggle, stage, staged } from '#showcase/playground/staged.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { type TriState } from '#showcase/playground/snippet-build.js'
  import type { NumberRangeBounds, NumberRangeRatioOverrides } from '#lib/components/NumberRange.svelte'
  import { buildNumberRangeSnippet, parseRangeBoundsJson, readRangeBoundsState } from './demo-snippet'

  const RANGE_LABEL = 'Amount range'

  // Customizer playground state. Every curated option starts at its component
  // default or the committed demo seed, so the cleared form applies no
  // overrides and Show-code omits the defaults. Clearing a Value unsets it;
  // Reset restores the defaults below.
  const INITIAL = {
    from: staged('25', true),
    to: staged('75', true),
    min: staged(''),
    max: staged(''),
    step: staged('1'),
    slider: staged('yes' as TriState),
    disabled: staged('no' as TriState),
    readonly: staged('no' as TriState),
    clearable: staged('no' as TriState),
    clearLabel: staged('Clear'),
    defaultValue: staged({} as NumberRangeBounds),
    ariaLabel: staged(RANGE_LABEL, true),
    size: staged('md'),
    ratios: staged({} as NumberRangeRatioOverrides),
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  function asNumber(value: string): number | undefined {
    if (value.trim() === '') {
      return undefined
    }
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }

  const demoFrom = $derived.by(() => {
    const value = applied(pg.from)
    return value === undefined ? undefined : asNumber(value)
  })
  const demoTo = $derived.by(() => {
    const value = applied(pg.to)
    return value === undefined ? undefined : asNumber(value)
  })
  const demoMin = $derived.by(() => {
    const value = applied(pg.min)
    return value === undefined ? undefined : asNumber(value)
  })
  const demoMax = $derived.by(() => {
    const value = applied(pg.max)
    return value === undefined ? undefined : asNumber(value)
  })
  const demoStep = $derived.by(() => {
    const value = applied(pg.step)
    return value === undefined ? undefined : asNumber(value)
  })
  const demoAriaLabel = $derived(applied(pg.ariaLabel) || RANGE_LABEL)
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const slider = $derived(appliedFlag(pg.slider))
  const disabled = $derived(appliedFlag(pg.disabled))
  const readonly = $derived(appliedFlag(pg.readonly))
  const clearable = $derived(appliedFlag(pg.clearable))
  const demoClearLabel = $derived(applied(pg.clearLabel) || undefined)
  const demoDefaultValue = $derived.by(() => {
    const value = applied(pg.defaultValue)
    return value && Object.keys(value).length > 0 ? value : undefined
  })
  const demoReadout = $derived.by(() => {
    const parts: string[] = []
    if (pg.from.on) {
      parts.push(`from: ${demoFrom ?? '—'}`)
    }
    if (pg.to.on) {
      parts.push(`to: ${demoTo ?? '—'}`)
    }
    return parts.join(' · ')
  })

  function handleFrom(next: number | undefined) {
    stage(pg.from, next === undefined ? '' : String(next))
  }

  function handleTo(next: number | undefined) {
    stage(pg.to, next === undefined ? '' : String(next))
  }

  const code = $derived.by(() =>
    buildNumberRangeSnippet({
      from: pg.from,
      to: pg.to,
      min: pg.min,
      max: pg.max,
      step: pg.step,
      slider: pg.slider,
      disabled: pg.disabled,
      readonly: pg.readonly,
      clearable: pg.clearable,
      clearLabel: pg.clearLabel,
      defaultValue: pg.defaultValue,
      ariaLabel: pg.ariaLabel,
      size: pg.size,
      ratios: pg.ratios,
    }),
  )

  // Editable rows first (primitives and plain data, A–Z), then the function
  // props (A–Z). The bound ends read their numeric script seeds back through
  // the custom sync shape so snippet edits surface in the Value column.
  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'ariaLabel',
      type: 'string',
      defaultValue: `'${RANGE_LABEL}'`,
      note: 'Accessible name for the range group; the fields and slider thumbs derive their localized names from it.',
      clearable: true,
      ...eye(pg.ariaLabel),
      sync: { kind: 'scopeText', scopeRef: 'rangeLabel' },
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
      note: 'Appends a cross after the range that resets both bounds to the default value.',
      ...eyeFlag(pg.clearable),
    }),
    jsonField({
      name: 'defaultValue',
      type: '{ from?: number; to?: number }?',
      note: 'Baseline the clear button compares against; the cross hides while the bounds match it; the eye applies the object.',
      value: JSON.stringify(pg.defaultValue.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseRangeBoundsJson(draft)
        if (parsed) {
          stage(pg.defaultValue, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseRangeBoundsJson(draft) != null,
        invalidMessage: 'Invalid default-value JSON. Use an object with optional numeric from and to.',
        title: 'Edit default value',
      },
      toggle: eyeToggle(pg.defaultValue),
      sync: {
        kind: 'custom',
        read: (_attrs, declarations) => readRangeBoundsState(declarations),
      },
    }),
    boolField({
      name: 'disabled',
      defaultValue: 'false',
      note: 'Disables both fields and the slider.',
      ...eyeFlag(pg.disabled),
    }),
    textField({
      name: 'from',
      type: 'number?',
      defaultValue: '—',
      note: 'Bindable lower bound (empty when open-ended); a typed value is kept as text while editing and clamped to the ordered range.',
      clearable: true,
      ...eye(pg.from),
      sync: { kind: 'scriptNumber' },
    }),
    {
      name: 'max',
      type: 'number?',
      defaultValue: '—',
      note: 'Optional slider domain ceiling; omitted, the open side expands around the values instead of imposing a cap.',
      editor: 'number',
      clearable: true,
      ...eye(pg.max),
      onChange: value => stage(pg.max, value),
      toggle: eyeToggle(pg.max),
      sync: { kind: 'number' },
    },
    {
      name: 'min',
      type: 'number?',
      defaultValue: '—',
      note: 'Optional slider domain floor; omitted, the open side expands around the values instead of imposing a cap.',
      editor: 'number',
      clearable: true,
      ...eye(pg.min),
      onChange: value => stage(pg.min, value),
      toggle: eyeToggle(pg.min),
      sync: { kind: 'number' },
    },
    componentRatiosField({
      base: NUMBER_RANGE_RATIOS,
      type: 'NumberRangeRatioOverrides?',
      note: 'Partial override of the range layout and slider ratios (width, field gap, clear gap, slider gap matching NumberInput, track height, thumb; the track area follows the thumb); the fields keep their NumberInput ratios.',
      value: pg.ratios,
    }),
    boolField({
      name: 'readonly',
      defaultValue: 'false',
      note: 'Read-only fields and an inert slider; the values stay visible.',
      ...eyeFlag(pg.readonly),
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels scaled by the shared ratios, forwarded to both NumberInputs and the slider.',
      ...eye(pg.size),
    }),
    boolField({
      name: 'slider',
      defaultValue: 'true',
      note: 'Renders the dual-thumb slider; turn off to keep only the NumberInput fields.',
      ...eyeFlag(pg.slider),
    }),
    {
      name: 'step',
      type: 'number?',
      defaultValue: '1',
      editorDefaultValue: '1',
      note: 'Step for both fields, the slider, and keyboard moves; Ctrl, Alt, or Shift accelerates tenfold (any two a hundredfold, all three a thousandfold). Defaults to 1.',
      editor: 'number',
      clearable: true,
      ...eye(pg.step),
      onChange: value => stage(pg.step, value),
      placeholder: '1',
      toggle: eyeToggle(pg.step),
      sync: { kind: 'number' },
    },
    textField({
      name: 'to',
      type: 'number?',
      defaultValue: '—',
      note: 'Bindable upper bound (empty when open-ended); a typed value is kept as text while editing and clamped to the ordered range.',
      clearable: true,
      ...eye(pg.to),
      sync: { kind: 'scriptNumber' },
    }),
    {
      name: 'onClear',
      type: '() => void',
      defaultValue: 'resets the bounds',
      note: 'Clear handler; falls back to resetting both bounds to the default value when omitted.',
    },
    {
      name: 'onFrom',
      type: '(value: number | undefined) => void',
      defaultValue: '—',
      note: 'Called with the parsed lower bound (undefined when cleared) alongside the bindable update.',
    },
    {
      name: 'onTo',
      type: '(value: number | undefined) => void',
      defaultValue: '—',
      note: 'Called with the parsed upper bound (undefined when cleared) alongside the bindable update.',
    },
  ])
</script>

<ShowcasePage
  {fields}
  title="NumberRange"
  {code}
  {history}
  scope={{ rangeLabel: RANGE_LABEL }}
  sync={{ tag: 'NumberRange' }}>
  <NumberRange
    from={pg.from.on ? demoFrom : undefined}
    to={pg.to.on ? demoTo : undefined}
    onFrom={pg.from.on ? handleFrom : undefined}
    onTo={pg.to.on ? handleTo : undefined}
    min={demoMin}
    max={demoMax}
    step={demoStep}
    {slider}
    {disabled}
    {readonly}
    {clearable}
    clearLabel={demoClearLabel}
    defaultValue={demoDefaultValue}
    ariaLabel={demoAriaLabel}
    size={demoSize}
    ratios={demoRatios} />
  {#if demoReadout}
    <span class="text-sm text-slate-400">{demoReadout}</span>
  {/if}
</ShowcasePage>
