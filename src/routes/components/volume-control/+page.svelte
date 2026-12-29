<script lang="ts">
  import VolumeControl, {
    VOLUME_CONTROL_RATIOS,
    type VolumeControlRatioOverrides,
  } from '#lib/components/VolumeControl.svelte'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { boolField, sizeField, textField } from '#showcase/playground/snippet-field.js'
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
  import { type TriState } from '#showcase/playground/snippet-build.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { buildVolumeControlSnippet, parseVolumeValue } from './demo-snippet'

  const VOLUME_LABEL = 'Volume'

  const INITIAL = {
    value: staged('0.6', true),
    ariaLabel: staged(VOLUME_LABEL, true),
    step: staged('0.01'),
    size: staged('md'),
    ratios: staged({} as VolumeControlRatioOverrides),
    disabled: staged('no' as TriState),
    muteLabel: staged(''),
    unmuteLabel: staged(''),
    className: staged(''),
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  function numberOr(value: string | undefined, fallback: number): number {
    if (value === undefined || value.trim() === '') {
      return fallback
    }
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
  }

  const demoValue = $derived(parseVolumeValue(applied(pg.value) ?? ''))
  const demoAriaLabel = $derived(applied(pg.ariaLabel) || VOLUME_LABEL)
  const demoStep = $derived(numberOr(applied(pg.step), 0.01))
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoDisabled = $derived(appliedFlag(pg.disabled))
  const demoMuteLabel = $derived(applied(pg.muteLabel) || undefined)
  const demoUnmuteLabel = $derived(applied(pg.unmuteLabel) || undefined)
  const demoClassName = $derived(applied(pg.className) || undefined)

  const code = $derived.by(() =>
    buildVolumeControlSnippet({
      value: pg.value,
      ariaLabel: pg.ariaLabel,
      step: pg.step,
      size: pg.size,
      ratios: pg.ratios,
      disabled: pg.disabled,
      muteLabel: pg.muteLabel,
      unmuteLabel: pg.unmuteLabel,
      className: pg.className,
    }),
  )

  // Editable rows first A–Z, then the function props A–Z.
  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'ariaLabel',
      type: 'string',
      defaultValue: `'${VOLUME_LABEL}'`,
      note: 'The volume slider’s accessible name.',
      clearable: true,
      ...eye(pg.ariaLabel),
      sync: { kind: 'scopeText', scopeRef: 'volumeLabel' },
    }),
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: "''",
      note: 'Extra classes appended to the control row.',
      clearable: true,
      ...eye(pg.className),
    }),
    boolField({
      name: 'disabled',
      defaultValue: 'false',
      note: 'Disables both the speaker toggle and the slider.',
      ...eyeFlag(pg.disabled),
    }),
    textField({
      name: 'muteLabel',
      type: 'string?',
      defaultValue: 'locale',
      note: 'Accessible name and tooltip for the speaker toggle while audible.',
      clearable: true,
      ...eye(pg.muteLabel),
    }),
    componentRatiosField({
      base: VOLUME_CONTROL_RATIOS,
      type: 'VolumeControlRatioOverrides?',
      note: 'Speaker-to-slider gap and slider width ratios.',
      value: pg.ratios,
    }),
    sizeField({
      note: 'Control scale; the speaker button, toggle gap, slider, and slider width scale together.',
      ...eye(pg.size),
    }),
    {
      name: 'step',
      type: 'number?',
      defaultValue: '0.01',
      editorDefaultValue: '0.01',
      note: 'Slider step for pointer quantization and keyboard moves.',
      editor: 'number',
      clearable: true,
      placeholder: '0.01',
      ...eye(pg.step),
      onChange: value => stage(pg.step, value),
      toggle: eyeToggle(pg.step),
      sync: { kind: 'number' },
    },
    textField({
      name: 'unmuteLabel',
      type: 'string?',
      defaultValue: 'locale',
      note: 'Accessible name and tooltip for the speaker toggle while silent.',
      clearable: true,
      ...eye(pg.unmuteLabel),
    }),
    {
      name: 'value',
      type: 'number',
      defaultValue: '—',
      note: 'Controlled normalized volume in 0–1; dragging the slider or toggling the speaker calls `onValueChange`.',
      editor: 'number',
      ...eye(pg.value),
      onChange: value => stage(pg.value, value),
      toggle: eyeResetToggle(pg.value, () => (pg.value.value = '0.6')),
      sync: { kind: 'scriptNumber' },
    },
    {
      name: 'onValueChange',
      type: '(value: number) => void',
      defaultValue: '—',
      note: 'Called with the clamped normalized volume on slider and mute changes.',
    },
    {
      name: 'valueTooltip',
      type: '(value: number) => string',
      defaultValue: 'percentage',
      note: 'Formats the hovered or dragged volume for the slider tooltip; defaults to a whole percentage.',
    },
  ])
</script>

<ShowcasePage
  {fields}
  title="VolumeControl"
  {code}
  {history}
  scope={{ volumeLabel: VOLUME_LABEL }}
  sync={{ tag: 'VolumeControl' }}>
  <div class="flex w-64 max-w-full flex-col gap-2 pt-8">
    <VolumeControl
      value={demoValue}
      ariaLabel={demoAriaLabel}
      step={demoStep}
      size={demoSize}
      ratios={demoRatios}
      disabled={demoDisabled}
      muteLabel={demoMuteLabel}
      unmuteLabel={demoUnmuteLabel}
      className={demoClassName}
      onValueChange={next => stage(pg.value, String(next))} />
    <p class="text-sm text-slate-400">value: {demoValue}</p>
  </div>
</ShowcasePage>
