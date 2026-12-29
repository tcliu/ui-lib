<script lang="ts">
  import SelectDropdown, { type SelectOption } from '#lib/components/SelectDropdown.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { parseOptionArrayJson } from '#showcase/playground/option-json.js'
  import {
    enumField,
    textField,
    boolField,
    sizeField,
    jsonField,
    snippetField,
  } from '#showcase/playground/snippet-field.js'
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
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { SELECT_RATIOS, type SelectRatioOverrides } from '#lib/components/select-dropdown-styles.js'
  import {
    ADORNMENT_SPAN,
    buildSelectDropdownSnippet,
    SELECT_STAGE_DEFAULT_WIDTH,
    SELECT_STAGE_MIN_WIDTH,
  } from './demo-snippet'

  const i18n = getI18nContext()

  const DEFAULT_OPTIONS: SelectOption[] = [
    { value: 'one', label: 'One' },
    { value: 'two', label: 'Two' },
    { value: 'three', label: 'Three' },
    { value: 'four', label: 'Four' },
    { value: 'five', label: 'Five' },
    { value: 'six', label: 'Six' },
    { value: 'seven', label: 'Seven' },
    { value: 'eight', label: 'Eight' },
    { value: 'nine', label: 'Nine' },
    { value: 'ten', label: 'Ten' },
    { value: 'eleven', label: 'Eleven' },
    { value: 'twelve', label: 'Twelve' },
    { value: 'thirteen', label: 'Thirteen' },
    { value: 'fourteen', label: 'Fourteen' },
    { value: 'fifteen', label: 'Fifteen' },
    { value: 'sixteen', label: 'Sixteen' },
    { value: 'seventeen', label: 'Seventeen' },
    { value: 'eighteen', label: 'Eighteen' },
    { value: 'nineteen', label: 'Nineteen' },
    { value: 'twenty', label: 'Twenty' },
  ]

  // Customizer playground state. Every curated option starts at the
  // component default (the Value column shows it), so the cleared form
  // applies no overrides and Show-code omits the defaults. Clearing a Value
  // unsets it; Reset restores the defaults below.
  // Options are committed state edited through the JSON dialog below. The
  // component requires options, so the eye resets to the defaults instead of
  // omitting; committing re-applies.
  const INITIAL = {
    options: staged(DEFAULT_OPTIONS, true),
    value: staged('two', true),
    defaultValue: staged(''),
    ariaLabel: staged('default', true),
    buttonLabel: staged(''),
    disabled: staged('no' as TriState),
    size: staged('md'),
    ratios: staged({} as SelectRatioOverrides),
    variant: staged('bordered'),
    filterable: staged('no' as TriState),
    filterLabel: staged(''),
    filterPlaceholder: staged(''),
    allowCustomValue: staged('no' as TriState),
    hideOutline: staged('no' as TriState),
    fullWidth: staged('no' as TriState),
    leading: staged('', true),
    buttonClass: staged(''),
    controlClass: staged(''),
    optionClass: staged(''),
    emptyLabel: staged(''),
    clearable: staged('no' as TriState),
    clearLabel: staged('Clear selection'),
    align: staged('left'),
    autoPlace: staged('yes' as TriState),
    panelClass: staged(''),
    phoneSheetTitle: staged(''),
    phoneSheetMax: staged(''),
    trailer: staged('', true),
    stageWidth: SELECT_STAGE_DEFAULT_WIDTH,
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })
  // Stage width is interaction state, not a curated option; Reset restores it.

  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const demoVariant = $derived((applied(pg.variant) || undefined) as 'bordered' | 'embedded' | undefined)
  const disabled = $derived(appliedFlag(pg.disabled))
  const filterable = $derived(appliedFlag(pg.filterable))
  const allowCustomValue = $derived(appliedFlag(pg.allowCustomValue))
  const hideOutline = $derived(appliedFlag(pg.hideOutline))
  const fullWidth = $derived(appliedFlag(pg.fullWidth))
  const clearable = $derived(appliedFlag(pg.clearable))
  const autoPlace = $derived(appliedFlag(pg.autoPlace))
  const demoAlign = $derived((applied(pg.align) || undefined) as 'left' | 'right' | undefined)
  const demoButtonClass = $derived(applied(pg.buttonClass) || undefined)
  const demoControlClass = $derived(applied(pg.controlClass) || undefined)
  const demoOptionClass = $derived(applied(pg.optionClass) || undefined)
  const demoEmptyLabel = $derived(applied(pg.emptyLabel) || undefined)
  const demoFilterLabel = $derived(applied(pg.filterLabel) || undefined)
  const demoFilterPlaceholder = $derived(applied(pg.filterPlaceholder) || undefined)
  const demoDefaultValue = $derived(applied(pg.defaultValue) || undefined)
  const demoClearLabel = $derived(applied(pg.clearLabel) || undefined)
  const demoPanelClass = $derived(applied(pg.panelClass) || undefined)
  const demoPhoneSheetTitle = $derived(applied(pg.phoneSheetTitle) || undefined)
  const demoPhoneSheetMax = $derived(applied(pg.phoneSheetMax) || undefined)

  const alignOptions = [
    { value: 'left', label: 'left' },
    { value: 'right', label: 'right' },
  ]

  const variantOptions = [
    { value: 'bordered', label: 'bordered' },
    { value: 'embedded', label: 'embedded' },
  ]

  const code = $derived.by(() =>
    buildSelectDropdownSnippet({
      ariaLabel: pg.ariaLabel,
      buttonLabel: pg.buttonLabel,
      disabled: pg.disabled,
      value: pg.value,
      defaultValue: pg.defaultValue,
      size: pg.size,
      ratios: pg.ratios,
      variant: pg.variant,
      filterable: pg.filterable,
      filterLabel: pg.filterLabel,
      filterPlaceholder: pg.filterPlaceholder,
      allowCustomValue: pg.allowCustomValue,
      hideOutline: pg.hideOutline,
      fullWidth: pg.fullWidth,
      leading: pg.leading,
      trailer: pg.trailer,
      buttonClass: pg.buttonClass,
      controlClass: pg.controlClass,
      optionClass: pg.optionClass,
      emptyLabel: pg.emptyLabel,
      clearable: pg.clearable,
      clearLabel: pg.clearLabel,
      align: pg.align,
      autoPlace: pg.autoPlace,
      panelClass: pg.panelClass,
      phoneSheetTitle: pg.phoneSheetTitle,
      phoneSheetMax: pg.phoneSheetMax,
    }),
  )

  // The seed covers every override except the options array (the snippet reads
  // it from scope), so only options edits need a scope refresh; everything else
  // reseeds. The refresh preserves the editor text by recompiling the draft.

  // Editable rows first (primitives and plain data, A–Z), then the function
  // props (A–Z). Snippet edits map the same way through the preview's sync table.
  const fields: SyncableFieldConfig[] = $derived([
    {
      name: 'activeValue',
      type: 'string?',
      defaultValue: "''",
      editorDefaultValue: '',
      historyScope: 'value',
      note: 'Committed option value (not its label); marked in the panel.',
      editor: 'text',
      clearable: true,
      ...eye(pg.value),
      onChange: value => stage(pg.value, value),
      toggle: eyeToggle(pg.value),
      sync: { kind: 'script', attr: 'value', literalAttr: 'activeValue' },
    },
    enumField({
      name: 'align',
      type: "'left' | 'right'",
      defaultValue: "'left'",
      note: 'Panel edge anchored to the trigger.',
      options: alignOptions,
      placeholder: 'left',
      clearLabel: 'Clear align',
      ...eye(pg.align),
    }),
    boolField({
      name: 'allowCustomValue',
      defaultValue: 'false',
      note: 'Enter commits typed text that matches no option (filterable only).',
      ...eyeFlag(pg.allowCustomValue),
    }),
    textField({
      name: 'ariaLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Accessible name for the control.',
      clearable: true,
      ...eye(pg.ariaLabel),
    }),
    boolField({
      name: 'autoPlace',
      defaultValue: 'true',
      note: 'Flips the panel when crowded.',
      ...eyeFlag(pg.autoPlace),
    }),
    textField({
      name: 'buttonClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the trigger button box classes.',
      clearable: true,
      ...eye(pg.buttonClass),
    }),
    textField({
      name: 'buttonLabel',
      type: 'string?',
      defaultValue: 'derived',
      note: "Overrides the trigger label; omit it and the trigger shows the committed option's label (or the raw value).",
      clearable: true,
      ...eye(pg.buttonLabel),
    }),
    textField({
      name: 'clearLabel',
      type: 'string?',
      defaultValue: "'Clear selection'",
      note: 'Accessible name for the clear button.',
      editorDefaultValue: 'Clear selection',
      clearable: true,
      placeholder: 'Clear selection',
      ...eye(pg.clearLabel),
    }),
    boolField({
      name: 'clearable',
      defaultValue: 'false',
      note: 'Appends a cross button that clears the value.',
      ...eyeFlag(pg.clearable),
    }),
    textField({
      name: 'controlClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the filterable trigger box classes.',
      clearable: true,
      ...eye(pg.controlClass),
    }),
    textField({
      name: 'defaultValue',
      type: 'string?',
      defaultValue: "''",
      note: 'Baseline the clear button compares against: the option value (not its label); the cross hides while the committed value matches it.',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.defaultValue),
    }),
    boolField({
      name: 'disabled',
      defaultValue: 'false',
      note: 'Disables the trigger and its filter; the panel never opens.',
      ...eyeFlag(pg.disabled),
    }),
    textField({
      name: 'emptyLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Shown when the list is empty; defaults to the shared “No options”.',
      clearable: true,
      ...eye(pg.emptyLabel),
    }),
    textField({
      name: 'filterLabel',
      type: 'string?',
      defaultValue: '—',
      note: 'Accessible name for the filter input; wins over the trigger name, then the shared search label.',
      clearable: true,
      ...eye(pg.filterLabel),
    }),
    textField({
      name: 'filterPlaceholder',
      type: 'string?',
      defaultValue: '—',
      note: 'Placeholder for the filter input; falls back to the shared search placeholder.',
      clearable: true,
      ...eye(pg.filterPlaceholder),
    }),
    boolField({
      name: 'filterable',
      defaultValue: 'false',
      note: 'Renders a combobox input with filtering.',
      ...eyeFlag(pg.filterable),
    }),
    boolField({
      name: 'fullWidth',
      defaultValue: 'false',
      note: 'Stretches the container and trigger to the available width, for a dropdown that owns a flex or grid cell.',
      ...eyeFlag(pg.fullWidth),
    }),
    boolField({
      name: 'hideOutline',
      defaultValue: 'false',
      note: 'Drops the bordered trigger’s border, hover tint, and focus border while keeping its surface, metrics, and text rules.',
      ...eyeFlag(pg.hideOutline),
    }),
    snippetField({
      name: 'leading',
      note: 'Content rendered in the trigger before the text; it sits in flow and is sized by the caller (a leading search icon or glyph).',
      value: pg.leading.value,
      onChange: value => stage(pg.leading, value),
      toggle: eyeToggle(pg.leading),
    }),
    textField({
      name: 'optionClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the option row classes.',
      clearable: true,
      ...eye(pg.optionClass),
    }),
    jsonField({
      name: 'options',
      type: '(string | { value: string; label?: string })[]',
      note: 'Selectable options; a bare string (or a missing label) displays as its own value. The eye resets to the default options.',
      value: JSON.stringify(pg.options.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseOptionArrayJson(draft)
        if (parsed) {
          stage(pg.options, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseOptionArrayJson(draft) != null,
        invalidMessage: 'Invalid options JSON. Use an array of strings or { value, label? } objects.',
      },
      toggle: eyeResetToggle(pg.options, () => (pg.options.value = DEFAULT_OPTIONS)),
    }),
    textField({
      name: 'panelClass',
      type: 'string?',
      defaultValue: 'built-in',
      note: 'Replaces the floating panel classes.',
      clearable: true,
      ...eye(pg.panelClass),
    }),
    textField({
      name: 'phoneSheetMax',
      type: 'string?',
      defaultValue: "'27.999rem'",
      note: 'Viewport cutoff for the phone sheet; widen it when the surrounding layout switches to its mobile presentation later.',
      clearable: true,
      ...eye(pg.phoneSheetMax),
    }),
    textField({
      name: 'phoneSheetTitle',
      type: 'string?',
      defaultValue: '—',
      note: 'Opts into a phone bottom sheet with this title; omitted, the list keeps its anchored popover.',
      clearable: true,
      ...eye(pg.phoneSheetTitle),
    }),
    componentRatiosField({
      base: SELECT_RATIOS,
      type: 'SelectRatioOverrides?',
      note: 'Partial override of the trigger and option-row ratios (font, paddings, the chevron’s border gutter and label gap, min-width, gap, icon); the line box follows the font and both chevron metrics stay independent of padX.',
      value: pg.ratios,
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels interpolated between the steps.',
      ...eye(pg.size),
    }),
    snippetField({
      name: 'trailer',
      note: 'Content rendered outside the trigger, after it (and after the clear affordance).',
      value: pg.trailer.value,
      onChange: value => stage(pg.trailer, value),
      toggle: eyeToggle(pg.trailer),
    }),
    enumField({
      name: 'variant',
      type: "'bordered' | 'embedded'",
      defaultValue: "'bordered'",
      note: 'Chrome variant; embedded drops the border, surface, and focus styles for a trigger inside another surface.',
      options: variantOptions,
      placeholder: 'bordered',
      clearLabel: 'Clear variant',
      ...eye(pg.variant),
    }),
    {
      name: 'onClear',
      type: '() => void',
      defaultValue: 'onSelect(default)',
      note: 'Clear handler; selects the default value when omitted.',
    },
    { name: 'onSelect', type: '(value: string) => void', defaultValue: '—', note: 'Called with the chosen value.' },
  ])
</script>

{#snippet demoLeading()}
  <span class={ADORNMENT_SPAN}>{pg.leading.value}</span>
{/snippet}

{#snippet demoTrailer()}
  <span class={ADORNMENT_SPAN}>{pg.trailer.value}</span>
{/snippet}

<ShowcasePage
  {fields}
  title="SelectDropdown"
  {code}
  {history}
  scope={{ options: pg.options.value }}
  stage={{ minWidth: SELECT_STAGE_MIN_WIDTH }}
  bind:stageWidth={pg.stageWidth}
  sync={{ tag: 'SelectDropdown' }}
  scopeRefresh={() => [pg.options.value]}>
  <SelectDropdown
    buttonLabel={applied(pg.buttonLabel) || undefined}
    activeValue={applied(pg.value) || undefined}
    defaultValue={demoDefaultValue}
    ariaLabel={applied(pg.ariaLabel) || undefined}
    {disabled}
    size={demoSize}
    ratios={demoRatios}
    variant={demoVariant}
    {filterable}
    {allowCustomValue}
    {hideOutline}
    {fullWidth}
    leading={applied(pg.leading) ? demoLeading : undefined}
    buttonClass={demoButtonClass}
    controlClass={demoControlClass}
    optionClass={demoOptionClass}
    emptyLabel={demoEmptyLabel}
    filterLabel={demoFilterLabel}
    filterPlaceholder={demoFilterPlaceholder}
    {clearable}
    clearLabel={demoClearLabel}
    align={demoAlign}
    {autoPlace}
    panelClass={demoPanelClass}
    phoneSheetTitle={demoPhoneSheetTitle}
    phoneSheetMax={demoPhoneSheetMax}
    trailer={applied(pg.trailer) ? demoTrailer : undefined}
    options={pg.options.value}
    onSelect={next => (pg.value.value = next)} />
  <span class="text-sm text-slate-400">value: {pg.value.value}</span>
</ShowcasePage>
