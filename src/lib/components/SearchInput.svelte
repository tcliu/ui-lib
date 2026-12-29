<script module lang="ts">
  import { TEXT_INPUT_RATIOS } from './text-input-metrics'

  // The field's ratios plus the leading search icon's own metric, so one
  // partial object tunes the whole control. The icon slot drives its leading
  // inset (2/3 of the slot) and trailing gap (1/3 of the slot), and the text
  // gutter derives from all three, so retuning the glyph carries its placement.
  export const SEARCH_INPUT_RATIOS = {
    ...TEXT_INPUT_RATIOS,
    icon: 0.9,
  }
  export type SearchInputRatios = typeof SEARCH_INPUT_RATIOS
  export type SearchInputRatioOverrides = Partial<SearchInputRatios>
  const SEARCH_ICON_INSET_SHARE = 2 / 3
  const SEARCH_ICON_GAP_SHARE = 1 / 3
  export function resolveSearchInputRatios(ratios?: SearchInputRatioOverrides) {
    const base = { ...SEARCH_INPUT_RATIOS, ...ratios }
    return {
      ...base,
      iconLeft: base.icon * SEARCH_ICON_INSET_SHARE,
      iconGap: base.icon * SEARCH_ICON_GAP_SHARE,
    }
  }
</script>

<script lang="ts">
  import SearchIcon from '#lib/icons/SearchIcon.svelte'
  import TextInput from './TextInput.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { fieldOverrides, type TextInputRatioOverrides } from './text-input-metrics'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps, TextEntryProps } from './field-props'

  const i18n = getI18nContext()

  interface Props extends ClearableProps, FieldChromeProps<SearchInputRatioOverrides>, TextEntryProps {
    ariaLabel: string
    // Contextual layout for the outer wrapper (caps, flex grow/basis,
    // margins); `fullWidth` adds the stretch (`w-full min-w-0`) itself.
    wrapperClass?: string
    // Replaces the whole input class string (the override owns the metrics).
    inputClass?: string
    // Extra classes appended after the base (or the inputClass override).
    className?: string
    inputRef?: HTMLInputElement | null
    // Native input plumbing, forwarded to the shared text field.
    id?: string
    name?: string
    disabled?: boolean
    required?: boolean
    readonly?: boolean
    // SearchInput owns no trailing adornment, so `clearPlacement` `auto` stays
    // inside.
    oninput?: (event: Event) => void
    onkeydown?: (event: KeyboardEvent) => void
    onfocus?: (event: FocusEvent) => void
    onblur?: (event: FocusEvent) => void
  }

  let {
    value = $bindable(),
    defaultValue,
    ariaLabel,
    placeholder,
    size = 'md',
    ratios,
    wrapperClass = '',
    inputClass,
    className = '',
    id,
    name,
    disabled = false,
    required = false,
    readonly = false,
    textAlign,
    hideOutline = false,
    variant = 'bordered',
    fullWidth = false,
    inputRef = $bindable(null),
    clearable = false,
    clearLabel,
    clearPlacement = 'auto',
    onClear,
    oninput,
    onkeydown,
    onfocus,
    onblur,
  }: Props = $props()

  const resolvedRatios = $derived(resolveSearchInputRatios(ratios))
  // The icon's left inset and trailing gap derive from its slot share, and the
  // text gutter sums all three, so tuning the glyph carries the text with it
  // instead of letting the label slide under the icon.
  const metrics = $derived(
    dimensionMetrics(size, {
      iconLeft: resolvedRatios.iconLeft,
      icon: resolvedRatios.icon,
      padLeft: resolvedRatios.iconLeft + resolvedRatios.icon + resolvedRatios.iconGap,
    }),
  )
  const style = $derived(sizeVarStyle('search', metrics))
  const fieldRatios: TextInputRatioOverrides = $derived(fieldOverrides(resolvedRatios))

  const resolvedPlaceholder = $derived(placeholder ?? i18n.t('search.placeholder'))
  // `type="search"` makes WebKit paint its own cancel glyph. The shared clear
  // cross is the only clear affordance, so a standalone literal hides the
  // native `::-webkit-search-*` pseudo-elements; a listener otherwise sees two
  // crosses with `clearable`.
  const HIDE_NATIVE_CANCEL =
    '[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden'
  // Keep the gutter class in a plain string so Tailwind's source scanner emits
  // it; a class that appears only inside an interpolated template literal is
  // never generated.
  const SEARCH_GUTTER_CLASS = 'pl-[var(--search-pad-left)]'
</script>

<div class="{wrapperClass}{fullWidth ? ' w-full min-w-0' : ''}">
  <TextInput
    {fullWidth}
    bind:value
    bind:inputRef
    type="search"
    {ariaLabel}
    placeholder={resolvedPlaceholder}
    {id}
    {name}
    {disabled}
    {required}
    {readonly}
    {size}
    ratios={fieldRatios}
    {inputClass}
    {hideOutline}
    {variant}
    {textAlign}
    className={`${HIDE_NATIVE_CANCEL} ${SEARCH_GUTTER_CLASS}${className ? ` ${className}` : ''}`}
    wrapperStyle={style}
    {defaultValue}
    {clearable}
    {clearLabel}
    {clearPlacement}
    {onClear}
    {oninput}
    {onkeydown}
    {onfocus}
    {onblur}>
    {#snippet leading()}
      <SearchIcon
        size={metrics.icon}
        className="pointer-events-none absolute top-1/2 left-[var(--search-icon-left)] -translate-y-1/2 text-slate-500" />
    {/snippet}
  </TextInput>
</div>
