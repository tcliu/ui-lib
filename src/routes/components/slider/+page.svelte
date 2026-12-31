<script lang="ts">
  import Slider, { SLIDER_RATIOS, type SliderRatioOverrides } from '#lib/components/Slider.svelte'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { boolField, jsonField, sizeField, textField } from '#showcase/playground/snippet-field.js'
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
  import { type TriState } from '#showcase/playground/snippet-build.js'
  import { parseSliderValuesJson, parseSliderValuesValue, buildSliderSnippet } from './demo-snippet'

  const SLIDER_LABEL = 'Amount'

  const INITIAL = {
    min: staged('0', true),
    max: staged('100', true),
    step: staged('1'),
    values: staged([25, 50, 75], true),
    snapBase: staged(''),
    size: staged('md'),
    ratios: staged({} as SliderRatioOverrides),
    disabled: staged('no' as TriState),
    readonly: staged('no' as TriState),
    ariaLabel: staged(SLIDER_LABEL, true),
    className: staged(''),
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  function asNumber(value: string | undefined): number | undefined {
    if (value === undefined || value.trim() === '') {
      return undefined
    }
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }

  function numberOr(value: string | undefined, fallback: number): number {
    return asNumber(value) ?? fallback
  }

  const demoMin = $derived(numberOr(applied(pg.min), 0))
  const demoMax = $derived(numberOr(applied(pg.max), 100))
  const demoStep = $derived(numberOr(applied(pg.step), 1))
  const demoValues = $derived(applied(pg.values))
  const demoSnapBase = $derived(asNumber(applied(pg.snapBase)))
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoDisabled = $derived(appliedFlag(pg.disabled) ?? false)
  const demoReadonly = $derived(appliedFlag(pg.readonly) ?? false)
  const demoAriaLabel = $derived(applied(pg.ariaLabel) || SLIDER_LABEL)
  const demoClassName = $derived(applied(pg.className) || undefined)
  const demoReadout = $derived(demoValues ? `values: ${demoValues.join(', ')}` : '')
  const demoOnValuesChange = $derived(
    pg.values.on ? (next: number[]) => stage(pg.values, next) : undefined,
  )

  const code = $derived.by(() =>
    buildSliderSnippet({
      min: pg.min,
      max: pg.max,
      step: pg.step,
      values: pg.values,
      snapBase: pg.snapBase,
      size: pg.size,
      ratios: pg.ratios,
      disabled: pg.disabled,
      readonly: pg.readonly,
      ariaLabel: pg.ariaLabel,
      className: pg.className,
    }),
  )

  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'ariaLabel',
      type: 'string',
      defaultValue: `'${SLIDER_LABEL}'`,
      note: 'Base accessible name; single mode uses it directly, and multi-thumb mode derives the localized thumb names from it.',
      clearable: true,
      ...eye(pg.ariaLabel),
      sync: { kind: 'scopeText', scopeRef: 'sliderLabel' },
    }),
    {
      name: 'ariaValueText',
      type: 'string | ((value: number, index: number) => string)',
      defaultValue: '—',
      note: 'Accessible value text for the native single-thumb range or each multi-thumb slider; omitted falls back to the numeric value.',
    },
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: "''",
      note: 'Extra classes for the slider root; the control fills its container width.',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.className),
    }),
    boolField({
      name: 'disabled',
      defaultValue: 'false',
      note: 'Disables the native range or all thumbs and dims the track.',
      ...eyeFlag(pg.disabled),
    }),
    {
      name: 'max',
      type: 'number',
      defaultValue: '100',
      editorDefaultValue: '100',
      note: 'Domain ceiling and upper clamp for every thumb.',
      editor: 'number',
      clearable: true,
      ...eye(pg.max),
      onChange: value => stage(pg.max, value),
      toggle: eyeResetToggle(pg.max, () => (pg.max.value = '100')),
      sync: { kind: 'number' },
    },
    {
      name: 'min',
      type: 'number',
      defaultValue: '0',
      editorDefaultValue: '0',
      note: 'Domain floor and lower clamp for every thumb.',
      editor: 'number',
      clearable: true,
      ...eye(pg.min),
      onChange: value => stage(pg.min, value),
      toggle: eyeResetToggle(pg.min, () => (pg.min.value = '0')),
      sync: { kind: 'number' },
    },
    componentRatiosField({
      base: SLIDER_RATIOS,
      type: 'SliderRatioOverrides?',
      note: 'Partial override of the shared track bar, thumb, and tooltip ratios; the track area follows the thumb and the tooltip line follows its font.',
      value: pg.ratios,
    }),
    boolField({
      name: 'readonly',
      defaultValue: 'false',
      note: 'Read-only field; pointer and keyboard input are inert while the values stay visible.',
      ...eyeFlag(pg.readonly),
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels scaled by fixed ratios.',
      ...eye(pg.size),
    }),
    {
      name: 'snapBase',
      type: 'number?',
      defaultValue: '—',
      note: 'Step-grid origin; defaults to min when omitted. Single mode renders the native range continuous and snaps in JS when the origin sits off the min grid.',
      editor: 'number',
      clearable: true,
      ...eye(pg.snapBase),
      onChange: value => stage(pg.snapBase, value),
      toggle: eyeToggle(pg.snapBase),
      sync: { kind: 'number' },
    },
    {
      name: 'step',
      type: 'number?',
      defaultValue: '1',
      editorDefaultValue: '1',
      note: 'Keyboard, pointer-snap, and multi-thumb step; Ctrl, Alt, or Shift accelerates thumb keys tenfold (any two a hundredfold, all three a thousandfold).',
      editor: 'number',
      clearable: true,
      placeholder: '1',
      ...eye(pg.step),
      onChange: value => stage(pg.step, value),
      toggle: eyeToggle(pg.step),
      sync: { kind: 'number' },
    },
    jsonField({
      name: 'values',
      type: 'number[]?',
      note: 'Controlled thumb values (pair with `onValuesChange`); one value renders the native single-thumb range, two or more render the multi-thumb control (equal neighbors allowed, crossing blocked).',
      value: JSON.stringify(pg.values.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseSliderValuesJson(draft)
        if (parsed) {
          stage(pg.values, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseSliderValuesJson(draft) != null,
        invalidMessage: 'Invalid values JSON. Use a non-empty array of finite numbers.',
      },
      toggle: eyeToggle(pg.values),
      sync: {
        kind: 'scriptJson',
        parseJson: parseSliderValuesValue,
        setJson: value => (pg.values.value = value as number[]),
      },
    }),
    {
      name: 'onInteractionEnd',
      type: '() => void',
      defaultValue: '—',
      note: 'Single-mode pointer/focus release hook for a caller-owned open window.',
    },
    {
      name: 'onInteractionStart',
      type: '() => void',
      defaultValue: '—',
      note: 'Single-mode pointer/focus start hook for a caller-owned open window.',
    },
    {
      name: 'onKeydown',
      type: '(event: KeyboardEvent) => void',
      defaultValue: '—',
      note: 'Single-mode native range keydown passthrough for custom stepping.',
    },
    {
      name: 'onValuesChange',
      type: '(values: number[], changedIndex: number) => void',
      defaultValue: '—',
      note: 'Called with the snapped, ordered values and the moved thumb index.',
    },
    {
      name: 'valueTooltip',
      type: '(value: number, index: number) => string',
      defaultValue: '—',
      note: 'Formats the hovered single slider or the hovered, focused, or dragged thumb value into the shared tooltip; omitted hides it.',
    },
  ])
</script>

<ShowcasePage {fields} title="Slider" {code} {history} scope={{ sliderLabel: SLIDER_LABEL }} sync={{ tag: 'Slider' }}>
  <div class="flex w-64 max-w-full flex-col gap-2">
    <Slider
      min={demoMin}
      max={demoMax}
      step={demoStep}
      values={demoValues}
      snapBase={demoSnapBase}
      size={demoSize}
      ratios={demoRatios}
      disabled={demoDisabled}
      readonly={demoReadonly}
      ariaLabel={demoAriaLabel}
      className={demoClassName}
      onValuesChange={demoOnValuesChange} />
    {#if demoReadout}
      <p class="text-sm text-slate-400">{demoReadout}</p>
    {/if}
  </div>
</ShowcasePage>
