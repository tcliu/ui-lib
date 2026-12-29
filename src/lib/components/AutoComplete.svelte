<script module lang="ts">
  import { SELECT_RATIOS } from './select-dropdown-styles'
  import { CLEAR_RATIOS, TEXT_INPUT_RATIOS } from './text-input-metrics'

  // The field and the option panel share one ratio set: the field's tunable
  // metrics — including the clear affordance and the outside row's gap it
  // renders when `clearPlacement` is `outside` — plus the panel's own min-width,
  // gap, and icon slot. Both line boxes derive from the font, so the shared
  // font retune carries them too.
  export const AUTOCOMPLETE_RATIOS = {
    font: TEXT_INPUT_RATIOS.font,
    radius: TEXT_INPUT_RATIOS.radius,
    padX: TEXT_INPUT_RATIOS.padX,
    padY: TEXT_INPUT_RATIOS.padY,
    ...CLEAR_RATIOS,
    trailerGap: TEXT_INPUT_RATIOS.trailerGap,
    // The panel's own keys keep the shared select names.
    minW: SELECT_RATIOS.minW,
    gap: SELECT_RATIOS.gap,
    icon: SELECT_RATIOS.icon,
    optionGap: SELECT_RATIOS.optionGap,
    optionRadius: SELECT_RATIOS.optionRadius,
    panelPad: SELECT_RATIOS.panelPad,
    panelRadius: SELECT_RATIOS.panelRadius,
    panelGap: SELECT_RATIOS.panelGap,
  }
  export type AutoCompleteRatios = typeof AUTOCOMPLETE_RATIOS
  export type AutoCompleteRatioOverrides = Partial<AutoCompleteRatios>
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { useListbox } from '#lib/actions/use-listbox.svelte.js'
  import { useListboxSelectionSync } from '#lib/actions/use-listbox-selection-sync.svelte.js'
  import { createComboboxEntry } from '#lib/actions/combobox-entry.js'
  import { normalizeOptions, type NormalizedOption } from '#lib/actions/option-index.js'
  import type { DropdownPanelProps } from '#lib/dropdown-chrome.js'
  import TextInput from './TextInput.svelte'
  import ListboxPanel from './ListboxPanel.svelte'
  import { DEFAULT_PANEL_CLASS, SELECT_BOX_UTILITIES, OPTION_BASE } from './select-dropdown-styles'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { fieldOverrides, withLine, type TextInputRatioOverrides } from './text-input-metrics'
  import { useSelectFilter } from './use-select-filter.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps, TextEntryProps } from './field-props'

  // `value` (from `TextEntryProps`) is the live input text: free-typed text
  // persists, and picking an option writes that option's label. `textAlign`
  // aligns the value; `align` (from `DropdownPanelProps`) anchors the option
  // panel.
  interface Props extends DropdownPanelProps, ClearableProps, FieldChromeProps<AutoCompleteRatioOverrides>, TextEntryProps {
    options: SelectOption[]
    // Called with the chosen option's `value` when an option is picked (a
    // notification, not the source of truth — `value` stays the display text).
    onSelect?: (value: string) => void
    // Called with the live input text on every change: typing, clearing, or an
    // option pick writing its label. `value` remains the bindable source; this
    // is the notification a controlled caller (a column filter, a remote query)
    // reacts to without binding.
    onInput?: (value: string) => void
    inputRef?: HTMLInputElement | null
    // Native input id, so an external `<label for>` can name the combobox when
    // `ariaLabel` is omitted.
    id?: string
    name?: string
    required?: boolean
    // Replaces the whole input class string (the override owns the metrics).
    inputClass?: string
    // Extra classes appended after the base (or the inputClass override).
    className?: string
    disabled?: boolean
  }

  let {
    value = $bindable(),
    defaultValue,
    options,
    onSelect,
    onInput,
    ariaLabel,
    placeholder,
    size = 'md',
    ratios,
    inputRef = $bindable(null),
    id,
    name,
    required = false,
    inputClass,
    className = '',
    disabled = false,
    clearable = false,
    clearLabel,
    clearPlacement = 'auto',
    onClear,
    align = 'left',
    autoPlace = true,
    panelClass,
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    textAlign,
  }: Props = $props()

  const i18n = getI18nContext()
  let baseId = $props.id()
  const panelId = `${baseId}-panel`

  // Normalize once per options array so every row and the filter read one shape.
  const normalizedOptions = $derived(normalizeOptions(options))

  // The whole input text is the query (no prefilled echo to strip). Matches
  // only: a query that matches nothing yields an empty list (and the panel
  // hides) instead of falling back to every option, so accepting a suggestion
  // never picks an unrelated first row.
  const filter = useSelectFilter({
    options: () => normalizedOptions,
    filterable: () => true,
    dirty: () => true,
    text: () => value,
    echoedLabel: () => '',
    fallbackToAll: false,
  })
  const filteredOptions = $derived(filter.filteredOptions)

  function labelParts(label: string) {
    return filter.labelParts(label)
  }

  // The option panel is the shared `SelectDropdown` chrome: its rows consume
  // the same `--input-*` text metrics and `--sel-min-w` floor, so both surfaces
  // read alike. The field-only and select-only keys the panel does not render
  // stay out of the emitted vars.
  const resolvedRatios = $derived({ ...AUTOCOMPLETE_RATIOS, ...ratios })
  const panelFieldMetrics = $derived(
    dimensionMetrics(
      size,
      withLine({
        font: resolvedRatios.font,
        padX: resolvedRatios.padX,
        padY: resolvedRatios.padY,
      }),
    ),
  )
  const panelBoxMetrics = $derived(
    dimensionMetrics(size, {
      minW: resolvedRatios.minW,
      optionGap: resolvedRatios.optionGap,
      optionRadius: resolvedRatios.optionRadius,
      panelPad: resolvedRatios.panelPad,
      panelRadius: resolvedRatios.panelRadius,
      panelGap: resolvedRatios.panelGap,
    }),
  )
  const panelStyle = $derived(
    [sizeVarStyle('input', panelFieldMetrics), sizeVarStyle('sel', panelBoxMetrics)].join(';'),
  )
  // The field rides the same font, radius, paddings, clear affordance, and
  // trailer gap as the panel's rows.
  const fieldRatios: TextInputRatioOverrides = $derived(fieldOverrides(resolvedRatios))

  const resolvedPanelClass = $derived(panelClass ?? DEFAULT_PANEL_CLASS)
  const resolvedOptionRowClass = $derived(`${SELECT_BOX_UTILITIES} ${OPTION_BASE}`)
  const panelAriaLabel = $derived(ariaLabel ?? i18n.t('autoComplete.suggestions'))

  let open = $state(false)
  // The panel hides when nothing matches: no listbox, no empty row.
  const showPanel = $derived(open && filteredOptions.length > 0)
  let containerRef = $state<HTMLDivElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)
  // Option elements by index, registered by the shared panel so the listbox
  // core can reveal the active row (never queried from the DOM).
  let optionEls = $state<(HTMLElement | null)[]>([])

  function setOptionEl(index: number, el: HTMLElement | null): void {
    optionEls[index] = el
  }

  // A query that matches nothing hides the panel; typing back to a match
  // reopens it through the input handler.
  $effect(() => {
    if (open && filteredOptions.length === 0) {
      close()
    }
  })

  function close() {
    open = false
  }

  function openPanel() {
    if (filteredOptions.length === 0) {
      open = false
      return
    }
    selectionSync.markCurrent()
    // Highlight the option matching the current text on open; hover/arrows move
    // from there.
    listbox.selection.syncToActive(filteredOptions, option => option.label === value)
    open = true
    // A long list would otherwise open with the highlighted row scrolled out of
    // sight (the option never receives focus). Reveal after the flush, once
    // `positionPanel` has portaled and shown the panel.
    void tick().then(() => listbox.revealActive())
  }

  // Entry and navigation gestures are the shared text-combobox ones: focus, a
  // click, or typing brings a dismissed panel back, and the arrow keys drive the
  // listbox. Enter stays this field's own (accept the active row while open).
  const entry = createComboboxEntry({
    isOpen: () => open,
    openPanel,
    move: direction => listbox.moveHighlight(direction),
    count: () => filteredOptions.length,
    onInput: () => {
      // Read the element's own value so the open filter is fresh even if the
      // `bind:value` write has not landed in this handler's turn yet.
      const next = inputRef?.value
      if (next === undefined) return
      if (next !== value) {
        value = next
      }
      // Report every change, including one the field's own binding already
      // applied, so a controlled caller never misses a keystroke.
      onInput?.(next)
    },
  })

  function select(option: NormalizedOption) {
    value = option.label
    onInput?.(option.label)
    onSelect?.(option.value)
    close()
  }

  // Mirrors `TextInput`'s fallback clear so the notification fires whether the
  // caller supplied its own `onClear` or left the clear to the field.
  function handleClear() {
    if (onClear) {
      onClear()
    } else {
      value = defaultValue ?? ''
    }
    onInput?.(value)
  }

  function handleKeydown(event: KeyboardEvent) {
    if (entry.handleKeydown(event)) return
    // Accept the active suggestion only while the panel is open; a closed field
    // lets Enter reach the surrounding form.
    if (event.key === 'Enter' && open) {
      const option = filteredOptions[listbox.selection.index]
      if (option) {
        event.preventDefault()
        select(option)
      }
    }
  }

  const listbox = useListbox({
    isOpen: () => open,
    onClose: close,
    openPanel,
    options: () => filteredOptions,
    optionLabel: option => option.label,
    getContainer: () => containerRef,
    getPanel: () => panelRef,
    getOptionEl: index => optionEls[index],
    // A text field filters natively; type-ahead is for button triggers only.
    typeahead: false,
    onOutsideClick: close,
    // Escape closes the panel but keeps focus and the typed text. The shared
    // window-level capture consumes the event, so an ancestor dialog stays open.
    onEscape: () => {
      close()
    },
    onScrollClose: close,
  })

  // Keep the highlight on the visible list: reset when the filter changes it
  // and clamp when it shrinks.
  const selectionSync = useListboxSelectionSync(listbox, {
    isOpen: () => open,
    options: () => filteredOptions,
  })
</script>

<div class="relative{fullWidth ? ' w-full min-w-0' : ''}" bind:this={containerRef}>
  <TextInput
    bind:value
    bind:inputRef
    {id}
    {name}
    {required}
    {disabled}
    {placeholder}
    {ariaLabel}
    {size}
    ratios={fieldRatios}
    {variant}
    {hideOutline}
    {fullWidth}
    {textAlign}
    {inputClass}
    {className}
    {defaultValue}
    {clearable}
    {clearLabel}
    {clearPlacement}
    onClear={handleClear}
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={showPanel}
    aria-controls={showPanel ? panelId : undefined}
    aria-activedescendant={showPanel && filteredOptions[listbox.selection.index]
      ? `${panelId}-option-${listbox.selection.index}`
      : undefined}
    onfocus={entry.handleFocus}
    onclick={entry.handleClick}
    oninput={entry.handleInput}
    onkeydown={handleKeydown}>
  </TextInput>
  {#if showPanel}
    <ListboxPanel
      bind:panelEl={panelRef}
      id={panelId}
      ariaLabel={panelAriaLabel}
      panelClass={`fixed top-0 left-0 z-40 will-change-transform ${resolvedPanelClass}`}
      panelStyle={panelStyle}
      gap={panelBoxMetrics.panelGap}
      optionRowClass={resolvedOptionRowClass}
      optionRowStyle={panelStyle}
      options={filteredOptions}
      highlightFlags={listbox.highlight.flags}
      isActive={option => option.label === value}
      onSelect={option => select(option)}
      onActivate={index => {
        if (listbox.selection.peek() !== index) listbox.selection.set(index)
      }}
      setOptionEl={setOptionEl}
      getTrigger={() => containerRef}
      getOpen={() => showPanel}
      {align}
      {autoPlace}
      activeClass="bg-slate-800 text-cyan-200"
      idleClass="text-slate-300"
      labelOf={option => option.label}
      matchParts={option => labelParts(option.label)} />
  {/if}
</div>
