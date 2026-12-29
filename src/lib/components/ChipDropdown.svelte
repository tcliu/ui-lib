<script module lang="ts">
  import { PANEL_GAP_RATIO } from '#lib/dropdown-chrome.js'

  // The chip and its floating panel share one public override set. The chip
  // label and option rows use one typography scale (`font`), with each line
  // box derived at 4/3 leading; the trigger's clear slot follows the chevron
  // `icon` share and the chevron→clear `slotGap` follows the chip `gap`, so a
  // size retune carries the whole row instead of leaving copied values behind.
  // Panel paddings and radius stay own knobs because they set the floating
  // surface's independent rhythm.
  export const CHIP_DROPDOWN_RATIOS = {
    font: 0.75,
    padX: 0.5,
    padY: 0.125,
    gap: 0.25,
    icon: 0.625,
    panelPadX: 0.75,
    panelPadY: 0.5,
    panelMinW: 15.375,
    panelEmptyPadY: 1.5,
    panelSearchPadX: 0.5,
    panelSearchPadY: 0.25,
    panelPad: 0.25,
    panelSearchRadius: 0.375,
    panelRowRadius: 0.5,
    panelGap: PANEL_GAP_RATIO,
  }
  export type ChipDropdownRatios = typeof CHIP_DROPDOWN_RATIOS
  export type ChipDropdownRatioOverrides = Partial<ChipDropdownRatios>
  const CHIP_DROPDOWN_LEADING = 4 / 3
  export function resolveChipDropdownRatios(ratios?: ChipDropdownRatioOverrides) {
    const base = { ...CHIP_DROPDOWN_RATIOS, ...ratios }
    const line = base.font * CHIP_DROPDOWN_LEADING
    return {
      ...base,
      line,
      slotGap: base.gap,
      clear: base.icon,
      panelFont: base.font,
      panelLine: line,
    }
  }
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import { useListbox } from '#lib/actions/use-listbox.svelte.js'
  import { useListboxSelectionSync } from '#lib/actions/use-listbox-selection-sync.svelte.js'
  import { normalizeOptions } from '#lib/actions/option-index.js'
  import { handleListboxNavKey } from '#lib/actions/listbox-keynav.js'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import Button from '#lib/components/Button.svelte'
  import TextInput from '#lib/components/TextInput.svelte'
  import ChevronDownIcon from '#lib/icons/ChevronDownIcon.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import type { DropdownPanelProps } from '#lib/dropdown-chrome.js'
  import { CHIP_PANEL_BASE } from '#lib/dropdown-chrome.js'
  import type { SelectOption } from './SelectDropdown.svelte'
  import type { ClearableProps } from './clearable-props'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { useSelectFilter } from './use-select-filter.svelte'

  const i18n = getI18nContext()

  // The menu panel fits its content and floors at the trigger width (set by the
  // positioner), like `SelectDropdown`'s panel, instead of a fixed width.
  const CHIP_MENU_PANEL_CLASS = `${CHIP_PANEL_BASE} w-max max-w-xs`

  interface Props extends DropdownPanelProps, Omit<ClearableProps, 'clearPlacement'> {
    label: string
    options: SelectOption[]
    activeValue?: string
    ariaLabel: string
    disabled?: boolean
    variant?: 'sky' | 'violet' | 'amber' | 'fuchsia' | 'emerald'
    size?: SizeInput
    // Partial override of the chip and panel ratios; omitted keys keep defaults.
    ratios?: ChipDropdownRatioOverrides
    buttonClass?: string
    filterable?: boolean
    filterPlaceholder?: string
    // Accessible name for the filter field; a placeholder is never a label.
    filterLabel?: string
    // Shown when the filtered panel is empty; falls back to the localized label.
    emptyLabel?: string
    onSelect: (value: string) => void
    // No `clearPlacement`: the trigger is a chip, not a text field, so the
    // clear sits on its own right edge. `onClear` falls back to selecting the
    // default value.
  }

  let {
    label,
    options,
    activeValue = '',
    defaultValue,
    ariaLabel,
    align = 'left',
    autoPlace = true,
    disabled = false,
    variant = 'violet',
    size = 'md',
    ratios,
    panelClass = `${CHIP_MENU_PANEL_CLASS} overflow-y-auto p-[var(--chip-panel-pad)]`,
    buttonClass,
    filterable = false,
    filterPlaceholder,
    filterLabel,
    emptyLabel,
    onSelect,
    clearable = false,
    clearLabel,
    onClear,
  }: Props = $props()

  let id = $props.id()
  const panelId = `${id}-panel`

  // Resolved at render time: a prop default would freeze the English string at
  // module load and never follow `setLocale`.
  const resolvedFilterPlaceholder = $derived(filterPlaceholder ?? i18n.t('search.placeholder'))
  const resolvedFilterLabel = $derived(filterLabel ?? i18n.t('search.label'))
  const resolvedEmptyLabel = $derived(emptyLabel ?? i18n.t('dropdown.noOptions'))

  // Normalize once per options array so every row and the filter read one shape.
  const normalizedOptions = $derived(normalizeOptions(options))

  const VARIANT_CHIP: Record<string, string> = {
    sky: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
    violet: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
    amber: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
    fuchsia: 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-200',
    emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  }
  // Hover stays neutral so the cyan focus-visible border is the only colored
  // cue on keyboard focus, matching the bordered select and pagination controls.
  const CHIP_TRIGGER_BASE =
    "inline-flex max-w-full items-center gap-[var(--chip-gap)] rounded-full border px-[var(--chip-pad-x)] py-[var(--chip-pad-y)] text-[length:var(--chip-font)] leading-[var(--chip-line)] font-medium outline-none transition hover:border-slate-500 hover:text-slate-100 focus-visible:border-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 relative before:absolute before:-inset-1.5 before:content-[''] motion-reduce:transition-none"

  // Every metric is a fixed ratio of the size dimension, emitted as `--chip-*`
  // on the root so the trigger and the clear slot both read them; the chevron
  // and the clear cross take their numeric sizes from the same metrics.
  const resolvedRatios = $derived(resolveChipDropdownRatios(ratios))
  const metrics = $derived(
    dimensionMetrics(size, {
      font: resolvedRatios.font,
      line: resolvedRatios.line,
      padX: resolvedRatios.padX,
      padY: resolvedRatios.padY,
      gap: resolvedRatios.gap,
      slotGap: resolvedRatios.slotGap,
      icon: resolvedRatios.icon,
      clear: resolvedRatios.clear,
    }),
  )
  const chipStyle = $derived(sizeVarStyle('chip', metrics))
  const panelMetrics = $derived(
    dimensionMetrics(size, {
      font: resolvedRatios.panelFont,
      line: resolvedRatios.panelLine,
      padX: resolvedRatios.panelPadX,
      padY: resolvedRatios.panelPadY,
      minW: resolvedRatios.panelMinW,
      emptyPadY: resolvedRatios.panelEmptyPadY,
      searchPadX: resolvedRatios.panelSearchPadX,
      searchPadY: resolvedRatios.panelSearchPadY,
      pad: resolvedRatios.panelPad,
      searchRadius: resolvedRatios.panelSearchRadius,
      rowRadius: resolvedRatios.panelRowRadius,
      panelGap: resolvedRatios.panelGap,
    }),
  )
  const panelStyle = $derived(sizeVarStyle('chip-panel', panelMetrics))
  const filterRatios = $derived({
    font: resolvedRatios.panelFont,
    padX: resolvedRatios.panelSearchPadX,
    padY: resolvedRatios.panelSearchPadY,
    radius: resolvedRatios.panelSearchRadius,
  })

  const resolvedButtonClass = $derived(
    buttonClass ?? `${CHIP_TRIGGER_BASE} ${VARIANT_CHIP[variant] ?? VARIANT_CHIP.violet}`,
  )

  const resolvedClearLabel = $derived(clearLabel ?? i18n.t('common.clear'))
  // A disabled chip offers no clear action, and while `activeValue` matches
  // `defaultValue` (empty when unset) there is nothing to clear, so the cross
  // hides.
  const showClear = $derived(clearable && (activeValue ?? '') !== (defaultValue ?? '') && !disabled)

  // Filterable layout is a fixed header + scrolling list contract
  // (`shrink-0` search + `flex-1 overflow-y-auto` options). A custom
  // `panelClass` is intentionally ignored here so an ad-hoc
  // `overflow-y-auto`/`p-1` doesn't create a double-scroll container.
  const resolvedPanelClass = $derived(filterable ? `${CHIP_MENU_PANEL_CLASS} overflow-hidden flex flex-col` : panelClass)

  let open = $state(false)
  let containerRef = $state<HTMLDivElement | null>(null)
  let buttonRef = $state<HTMLButtonElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)
  let inputRef = $state<HTMLInputElement | null>(null)
  // Option elements by index (bound, never queried) for scrollport reveal.
  let optionEls = $state<(HTMLElement | null)[]>([])
  let filterText = $state('')

  // The chip holds the width of its own rendered label across a clear, so an
  // emptied label never collapses the pill. The width is measured from the
  // label, never derived from the options, so a long option never widens a chip
  // that shows a different value. `min-h` floors the label's height the same way.
  let labelEl = $state<HTMLElement | null>(null)
  let heldLabelWidth = $state<number | null>(null)

  // The search text is the query while filtering is on; matches only, so an
  // unmatched search shows the empty row rather than every option.
  const filter = useSelectFilter({
    options: () => normalizedOptions,
    filterable: () => filterable,
    dirty: () => true,
    text: () => filterText,
    echoedLabel: () => '',
    fallbackToAll: false,
  })
  const filteredOptions = $derived(filter.filteredOptions)

  function labelParts(label: string) {
    return filter.labelParts(label)
  }

  $effect(() => {
    if (!open && filterable) {
      filterText = ''
    }
  })

  $effect(() => {
    if (open && filterable) {
      void tick().then(() => inputRef?.focus())
    }
  })

  // Remember the label's rendered width while one is present; the markup then
  // floors the now-empty label at that width after a clear, so the pill keeps
  // its size without borrowing anything from the option list. Reading `metrics`
  // re-measures when the size (and so the label's rendered width) changes.
  $effect(() => {
    void metrics
    if (label === '' || !labelEl) return
    heldLabelWidth = labelEl.getBoundingClientRect().width
  })

  const chipLabelStyle = $derived(
    label === '' && heldLabelWidth != null ? `min-width:${heldLabelWidth}px` : undefined,
  )

  function close() {
    open = false
  }

  function toggle() {
    if (disabled) return
    if (open) close()
    else openPanel()
  }

  function openPanel() {
    if (disabled) return
    // Highlight the active value when opening so keyboard and mouse share the same start.
    listbox.selection.syncToActive(filteredOptions, option => option.value === activeValue)
    if (filterable) filterText = ''
    open = true
  }

  function select(value: string) {
    onSelect(value)
    close()
    buttonRef?.focus()
  }

  // Clearing hides the cross with the value, so return focus to the trigger
  // instead of dropping it to the body. A provided handler owns the clear;
  // otherwise the default value is selected.
  function handleClear() {
    close()
    if (onClear) {
      onClear()
    } else {
      onSelect(defaultValue ?? '')
    }
    buttonRef?.focus()
  }

  // The listbox keys route through the shared navigation handler: it opens a
  // closed panel on an arrow, moves the highlight while open, and leaves a
  // modified navigation key to the text field.
  const nav = {
    isOpen: () => open,
    openPanel,
    move: (direction: 'up' | 'down' | 'first' | 'last') => listbox.moveHighlight(direction),
    count: () => filteredOptions.length,
  }

  function handleButtonKeydown(event: KeyboardEvent) {
    // Non-filterable trigger has no text field: printable keys run type-ahead.
    if (!filterable && listbox.handleTypeahead(event)) {
      event.preventDefault()
      return
    }
    if (handleListboxNavKey(event, nav)) return
    if (event.key === 'Enter' || event.key === ' ') {
      if (!open) {
        event.preventDefault()
        openPanel()
        return
      }
      event.preventDefault()
      const option = filteredOptions[listbox.selection.index]
      if (option) select(option.value)
    }
  }

  function handleFilterKeydown(event: KeyboardEvent) {
    // Modified navigation keys edit the search text (Shift+Home selects to the
    // start, Shift+Arrow extends the selection); the shared handler lets them
    // through instead of moving the list highlight.
    if (handleListboxNavKey(event, nav)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      const option = filteredOptions[listbox.selection.index] ?? filteredOptions[0]
      if (option) select(option.value)
    } else if (event.key === 'Tab') {
      // Close on Tab so the listbox does not linger while focus continues
      // through the natural tab order.
      close()
    } else if (event.key === 'Escape') {
      if (filterText) {
        event.preventDefault()
        event.stopPropagation()
        filterText = ''
        return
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
    typeahead: true,
    onOutsideClick: close,
    onEscape: () => {
      // If the filterable input has text, let its handler clear it first.
      if (filterable && filterText) return true
      close()
      buttonRef?.focus()
      return false
    },
    onScrollClose: close,
  })

  // In filterable mode, keep the highlight anchored on the active value
  // whenever the visible list changes so a typed search that still includes the
  // active value leaves the cursor on it; the clamp still runs in either mode.
  useListboxSelectionSync(listbox, {
    isOpen: () => open,
    options: () => filteredOptions,
    syncWhen: () => filterable,
    onOptionsChange: () =>
      listbox.selection.syncToActive(filteredOptions, option => option.value === activeValue),
  })
</script>

{#snippet optionList()}
  {#each filteredOptions as option, index}
    {@const parts = labelParts(option.label)}
    <button
      type="button"
      bind:this={optionEls[index]}
      id={`${panelId}-option-${index}`}
      role="option"
      tabindex="-1"
      aria-selected={option.value === activeValue}
      onpointerdown={event => event.preventDefault()}
      onclick={() => select(option.value)}
      onfocus={() => listbox.selection.set(index)}
      onmousemove={() => {
        if (listbox.selection.peek() !== index) listbox.selection.set(index)
      }}
      class={`flex w-full min-w-[var(--chip-panel-min-w)] cursor-pointer items-center justify-between rounded-[var(--chip-panel-row-radius)] px-[var(--chip-panel-pad-x)] py-[var(--chip-panel-pad-y)] text-left text-[length:var(--chip-panel-font)] leading-[var(--chip-panel-line)] transition-none outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-inset ${listbox.highlight.flags[index] ? 'bg-slate-800 text-slate-100' : 'text-slate-300'}`}
      style={panelStyle}>
      <span class="min-w-0 truncate">
        {#if parts}
          {parts.before}<span class="font-semibold text-cyan-300">{parts.match}</span>{parts.after}
        {:else}
          {option.label}
        {/if}
      </span>
    </button>
  {:else}
    <div role="presentation" class="min-w-[var(--chip-panel-min-w)] px-[var(--chip-panel-pad-x)] py-[var(--chip-panel-empty-pad-y)] text-center text-[length:var(--chip-panel-font)] text-slate-400" style={panelStyle}>{resolvedEmptyLabel}</div>
  {/each}
{/snippet}

<div
  class="relative inline-flex"
  style={chipStyle}
  bind:this={containerRef}
  data-chip-dropdown
  data-escape-capture={open ? '' : null}>
  {#snippet triggerButton()}
    <button
      type="button"
      bind:this={buttonRef}
      role={filterable ? undefined : 'combobox'}
      aria-label={ariaLabel}
      aria-haspopup={filterable ? undefined : 'listbox'}
      aria-expanded={filterable ? undefined : open}
      aria-controls={!filterable && open ? panelId : undefined}
      aria-activedescendant={!filterable && open && filteredOptions[listbox.selection.index]
        ? `${panelId}-option-${listbox.selection.index}`
        : undefined}
      {disabled}
      onclick={toggle}
      onkeydown={handleButtonKeydown}
      class={resolvedButtonClass}>
      <span bind:this={labelEl} class="min-h-[var(--chip-line)] truncate" style={chipLabelStyle}>{label}</span>
      <ChevronDownIcon size={metrics.icon} className="shrink-0 text-slate-400" />
    </button>
  {/snippet}
  {#snippet closeIcon()}
    <CloseIcon />
  {/snippet}
  {#if clearable}
    <span class="inline-flex items-center gap-[var(--chip-slot-gap)]">
      {@render triggerButton()}
      <!-- The clear slot is reserved whenever `clearable`: the cross toggles
        with the value, but its box stays, so clearing never shifts the chip. -->
      <span data-clear-slot class="inline-flex items-center" class:invisible={!showClear}>
        <Button
          variant="ghost"
          size={metrics.clear}
          icon={closeIcon}
          ariaLabel={showClear ? resolvedClearLabel : undefined}
          onClick={handleClear} />
      </span>
    </span>
  {:else}
    {@render triggerButton()}
  {/if}

  {#if open}
    {#if filterable}
      <div
        bind:this={panelRef}
        use:positionPanel={() => ({ getTrigger: () => containerRef, getOpen: () => open, align, autoPlace, gap: panelMetrics.panelGap })}
        class={resolvedPanelClass}
        style={panelStyle}>
        <div class="shrink-0 bg-slate-900/95 p-[var(--chip-panel-pad)]">
          <TextInput
            bind:inputRef={inputRef}
            bind:value={filterText}
            {size}
            fullWidth
            ratios={filterRatios}
            placeholder={resolvedFilterPlaceholder}
            ariaLabel={resolvedFilterLabel}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            aria-activedescendant={open && filteredOptions[listbox.selection.index]
              ? `${panelId}-option-${listbox.selection.index}`
              : undefined}
            onkeydown={handleFilterKeydown}
            inputStyle="line-height:var(--chip-panel-line)" />
        </div>
        <div id={panelId} role="listbox" aria-label={ariaLabel} tabindex="-1" class="min-h-0 flex-1 overflow-y-auto p-[var(--chip-panel-pad)]">
          {@render optionList()}
        </div>
      </div>
    {:else}
      <div
        bind:this={panelRef}
        id={panelId}
        role="listbox"
        aria-label={ariaLabel}
        use:positionPanel={() => ({ getTrigger: () => containerRef, getOpen: () => open, align, autoPlace, gap: panelMetrics.panelGap })}
        class={resolvedPanelClass}
        style={panelStyle}>
        {@render optionList()}
      </div>
    {/if}
  {/if}
</div>
