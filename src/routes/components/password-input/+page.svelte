<script lang="ts">
  import { onMount } from 'svelte'
  import type { HTMLInputAttributes } from 'svelte/elements'
  import PasswordInput, { PASSWORD_INPUT_RATIOS } from '#lib/components/PasswordInput.svelte'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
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
  import { enumField, textField, boolField, sizeField } from '#showcase/playground/snippet-field.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { type TriState } from '#showcase/playground/snippet-build.js'
  import type { PasswordInputRatioOverrides } from '#lib/components/PasswordInput.svelte'
  import { buildPasswordInputSnippet } from './demo-snippet'

  // The demo's accessible name and the snippet's scope fallback, so the seeded
  // field, Show-code, and the live render agree.
  const DEMO_LABEL = 'Password'

  // Customizer playground state. Every curated option starts at the
  // component default (the Value column shows it), so the cleared form
  // applies no overrides and Show-code omits the defaults. Clearing a Value
  // unsets it; Reset restores the defaults below.
  const INITIAL = {
    value: staged('', true),
    ariaLabel: staged(DEMO_LABEL, true),
    placeholder: staged(''),
    size: staged('md'),
    ratios: staged({} as PasswordInputRatioOverrides),
    showLabel: staged(''),
    hideLabel: staged(''),
    disabled: staged('no' as TriState),
    hideOutline: staged('no' as TriState),
    fullWidth: staged('no' as TriState),
    required: staged('no' as TriState),
    readonly: staged('no' as TriState),
    clearable: staged('no' as TriState),
    clearLabel: staged('Clear'),
    clearPlacement: staged('auto'),
    defaultValue: staged(''),
    inputClass: staged(''),
    className: staged(''),
    autocomplete: staged('current-password'),
    id: staged(''),
    name: staged(''),
    textAlign: staged(''),
    variant: staged('bordered'),
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })
  let pwdDemo = $state<{ focus: () => void } | null>(null)

  onMount(() => {
    pwdDemo?.focus()
  })

  const clearPlacementOptions = [
    { value: 'auto', label: 'auto' },
    { value: 'inside', label: 'inside' },
    { value: 'outside', label: 'outside' },
  ]
  const textAlignOptions = [
    { value: 'start', label: 'start' },
    { value: 'center', label: 'center' },
    { value: 'end', label: 'end' },
  ]
  const variantOptions = [
    { value: 'bordered', label: 'bordered' },
    { value: 'embedded', label: 'embedded' },
  ]

  const demoAriaLabel = $derived(applied(pg.ariaLabel) || DEMO_LABEL)
  const disabled = $derived(appliedFlag(pg.disabled))
  const hideOutline = $derived(appliedFlag(pg.hideOutline))
  const fullWidth = $derived(appliedFlag(pg.fullWidth))
  const required = $derived(appliedFlag(pg.required))
  const readonly = $derived(appliedFlag(pg.readonly))
  const clearable = $derived(appliedFlag(pg.clearable))
  const demoClearLabel = $derived(applied(pg.clearLabel) || undefined)
  const demoClearPlacement = $derived(
    (applied(pg.clearPlacement) || undefined) as 'auto' | 'inside' | 'outside' | undefined,
  )
  const demoDefaultValue = $derived(applied(pg.defaultValue) || undefined)
  const demoInputClass = $derived(applied(pg.inputClass) || undefined)
  const demoAutocomplete = $derived((applied(pg.autocomplete) || undefined) as HTMLInputAttributes['autocomplete'])
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoTextAlign = $derived((applied(pg.textAlign) || undefined) as 'start' | 'center' | 'end' | undefined)
  const demoVariant = $derived((applied(pg.variant) || undefined) as 'bordered' | 'embedded' | undefined)

  const code = $derived.by(() =>
    buildPasswordInputSnippet({
      value: pg.value,
      ariaLabel: pg.ariaLabel,
      placeholder: pg.placeholder,
      showLabel: pg.showLabel,
      hideLabel: pg.hideLabel,
      size: pg.size,
      ratios: pg.ratios,
      disabled: pg.disabled,
      hideOutline: pg.hideOutline,
      fullWidth: pg.fullWidth,
      required: pg.required,
      readonly: pg.readonly,
      clearable: pg.clearable,
      clearLabel: pg.clearLabel,
      clearPlacement: pg.clearPlacement,
      defaultValue: pg.defaultValue,
      inputClass: pg.inputClass,
      className: pg.className,
      autocomplete: pg.autocomplete,
      id: pg.id,
      name: pg.name,
      textAlign: pg.textAlign,
      variant: pg.variant,
    }),
  )

  // Editable rows first (primitives and plain data, A–Z), then the function
  // props (A–Z).
  const fields: SyncableFieldConfig[] = $derived([
    {
      name: 'ariaLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Accessible name; optional so a wrapper can leave it to an external label.',
      editor: 'text',
      clearable: true,
      ...eye(pg.ariaLabel),
      onChange: value => stage(pg.ariaLabel, value),
      toggle: eyeToggle(pg.ariaLabel),
      sync: { kind: 'scopeText', scopeRef: 'passwordLabel' },
    },
    textField({
      name: 'autocomplete',
      type: 'string?',
      defaultValue: "'current-password'",
      note: 'Native autocomplete token.',
      editorDefaultValue: 'current-password',
      clearable: true,
      placeholder: 'current-password',
      ...eye(pg.autocomplete),
    }),
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: "''",
      note: 'Extra classes for the input.',
      editorDefaultValue: '',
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
      note: 'Inside overlays the field edge; outside sits after it; auto renders outside because the toggle owns the right edge.',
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
    textField({
      name: 'defaultValue',
      type: 'string?',
      defaultValue: "''",
      note: 'Baseline the clear button compares against; the cross hides while the value matches it.',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.defaultValue),
    }),
    boolField({
      name: 'disabled',
      defaultValue: 'false',
      note: 'Disables the field and the toggle.',
      ...eyeFlag(pg.disabled),
    }),
    boolField({
      name: 'fullWidth',
      defaultValue: 'false',
      note: 'Stretches the field to its container width, for a field in a flex or grid row.',
      ...eyeFlag(pg.fullWidth),
    }),
    textField({
      name: 'hideLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Toggle label when visible; falls back to the locale.',
      clearable: true,
      ...eye(pg.hideLabel),
    }),
    boolField({
      name: 'hideOutline',
      defaultValue: 'false',
      note: 'Drops the field’s border and focus border while keeping its surface, padding, and text metrics.',
      ...eyeFlag(pg.hideOutline),
    }),
    textField({
      name: 'id',
      type: 'string?',
      defaultValue: '—',
      note: 'Native input id.',
      clearable: true,
      ...eye(pg.id),
    }),
    textField({
      name: 'inputClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the default input classes.',
      clearable: true,
      ...eye(pg.inputClass),
    }),
    { name: 'inputRef', type: 'HTMLInputElement | null', defaultValue: 'null', note: 'Bindable native input.' },
    textField({
      name: 'name',
      type: 'string?',
      defaultValue: '—',
      note: 'Native input name.',
      clearable: true,
      ...eye(pg.name),
    }),
    textField({
      name: 'placeholder',
      type: 'string?',
      defaultValue: '—',
      note: 'Placeholder text.',
      clearable: true,
      ...eye(pg.placeholder),
    }),
    componentRatiosField({
      base: PASSWORD_INPUT_RATIOS,
      type: 'PasswordInputRatioOverrides?',
      note: 'Partial override of the field and eye-toggle ratios; the line box follows the font.',
      value: pg.ratios,
    }),
    boolField({
      name: 'readonly',
      defaultValue: 'false',
      note: 'Makes the field read-only; the visibility toggle still works.',
      ...eyeFlag(pg.readonly),
    }),
    boolField({ name: 'required', defaultValue: 'false', note: 'Native required flag.', ...eyeFlag(pg.required) }),
    textField({
      name: 'showLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Toggle label when hidden; falls back to the locale.',
      clearable: true,
      ...eye(pg.showLabel),
    }),
    sizeField({ note: 'Control scale; numbers are icon-scale pixels scaled by fixed ratios.', ...eye(pg.size) }),
    enumField({
      name: 'textAlign',
      type: "'start' | 'center' | 'end'",
      defaultValue: '—',
      note: 'Text alignment of the value and placeholder; start/end follow the writing direction.',
      options: textAlignOptions,
      placeholder: 'default',
      clearLabel: 'Clear text align',
      ...eye(pg.textAlign),
    }),
    {
      name: 'value',
      type: 'string',
      defaultValue: "''",
      editorDefaultValue: '',
      note: 'Bindable field value; the eye resets it to empty.',
      editor: 'text',
      clearable: true,
      ...eye(pg.value),
      onChange: value => stage(pg.value, value),
      toggle: eyeResetToggle(pg.value, () => (pg.value.value = '')),
      sync: { kind: 'script' },
    },
    enumField({
      name: 'variant',
      type: "'bordered' | 'embedded'",
      defaultValue: "'bordered'",
      note: 'Bordered keeps the shared chrome and metrics; embedded drops them so the caller’s class owns the box.',
      options: variantOptions,
      placeholder: 'bordered',
      clearLabel: 'Clear variant',
      ...eye(pg.variant),
    }),
    {
      name: 'onClear',
      type: '() => void',
      defaultValue: 'clears value',
      note: 'Clear handler; falls back to clearing the bound value when omitted.',
    },
    { name: 'oninput', type: '(event: Event) => void', defaultValue: '—', note: 'Native input handler.' },
  ])
</script>

<ShowcasePage
  {fields}
  title="PasswordInput"
  {code}
  {history}
  sync={{ tag: 'PasswordInput' }}
  scope={{ passwordLabel: DEMO_LABEL }}>
  <PasswordInput
    bind:this={pwdDemo}
    bind:value={pg.value.value}
    ariaLabel={demoAriaLabel}
    placeholder={applied(pg.placeholder) || 'Password'}
    size={demoSize}
    ratios={demoRatios}
    showLabel={applied(pg.showLabel) || undefined}
    hideLabel={applied(pg.hideLabel) || undefined}
    {disabled}
    {required}
    {readonly}
    {hideOutline}
    {fullWidth}
    autocomplete={demoAutocomplete}
    id={applied(pg.id) || undefined}
    name={applied(pg.name) || undefined}
    inputClass={demoInputClass}
    className={applied(pg.className) || undefined}
    {clearable}
    clearLabel={demoClearLabel}
    clearPlacement={demoClearPlacement}
    defaultValue={demoDefaultValue}
    textAlign={demoTextAlign}
    variant={demoVariant} />
  <span class="text-sm text-slate-400">length: {pg.value.value.length}</span>
</ShowcasePage>
