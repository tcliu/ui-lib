<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import type { DropdownAlign } from '#lib/dropdown-chrome.js'
  import type { MatchedLabelParts } from '#lib/actions/option-index.js'
  import ListboxRows from './ListboxRows.svelte'

  // Shared floating listbox panel for the dropdown surfaces: one positioned
  // `role="listbox"` container, the optional empty row, and the option rows
  // (aria-activedescendant pattern — rows keep `tabindex="-1"` and never take
  // focus). The caller owns the trigger, filtering, active value, and commit;
  // it customizes the row content through the `option` snippet (default: the
  // label with its matched span emphasized).
  interface Props {
    id: string
    ariaLabel?: string
    panelClass: string
    // Inline metrics for the owner's size-derived panel chrome (padding,
    // radius), published on the panel root so its classes can read them.
    panelStyle?: string
    optionRowClass: string
    // Inline geometry for interpolated owner sizes; the class carries the
    // static chrome either way.
    optionRowStyle?: string
    options: T[]
    /** Per-row highlight flags from the owner's listbox core (O(1) updates). */
    highlightFlags: boolean[]
    /** Whether a row is the committed value (`aria-selected`). */
    isActive: (option: T, index: number) => boolean
    onSelect: (option: T, index: number) => void
    /** Hover/focus moved the highlight to this row. */
    onActivate: (index: number) => void
    /** Register a row element so the owner can reveal the active row. */
    setOptionEl: (index: number, el: HTMLElement | null) => void
    getTrigger: () => HTMLElement | null
    getOpen: () => boolean
    panelEl?: HTMLDivElement | null
    align?: DropdownAlign
    autoPlace?: boolean
    // Distance between the trigger and the panel in px, derived from the
    // owner's size ratios by the caller.
    gap: number
    emptyLabel?: string
    emptyRowClass?: string
    emptyRowStyle?: string
    activeClass: string
    idleClass: string
    optionKey?: (option: T, index: number) => string | number
    labelOf?: (option: T) => string
    matchParts?: (option: T) => MatchedLabelParts | null
    // Optional element rendered before the default label (e.g. a colour dot);
    // an `option` snippet still replaces the whole row content.
    leading?: Snippet<[T]>
    option?: Snippet<[T]>
  }

  let {
    id,
    ariaLabel,
    panelClass,
    panelStyle,
    optionRowClass,
    optionRowStyle,
    options,
    highlightFlags,
    isActive,
    onSelect,
    onActivate,
    setOptionEl,
    getTrigger,
    getOpen,
    panelEl = $bindable(null),
    align,
    autoPlace,
    gap,
    emptyLabel,
    emptyRowClass,
    emptyRowStyle,
    activeClass,
    idleClass,
    optionKey,
    labelOf,
    matchParts,
    leading,
    option,
  }: Props = $props()
</script>

<div
  bind:this={panelEl}
  id={id}
  role="listbox"
  aria-label={ariaLabel}
  {@attach positionPanel(() => ({ getTrigger, getOpen, align, autoPlace, gap }))}
  class={panelClass}
  style={panelStyle}>
  <ListboxRows
    idPrefix={id}
    {optionRowClass}
    {optionRowStyle}
    {options}
    {highlightFlags}
    {isActive}
    {onSelect}
    {onActivate}
    {setOptionEl}
    {emptyLabel}
    {emptyRowClass}
    {emptyRowStyle}
    {activeClass}
    {idleClass}
    {optionKey}
    {labelOf}
    {matchParts}
    {leading}
    {option} />
</div>
