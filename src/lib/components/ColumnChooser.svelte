<script module lang="ts">
  import { PANEL_GAP_RATIO } from '#lib/dropdown-chrome.js'

  // The chooser's own chrome rides the shared axis with its buttons: the 4px
  // trigger/reset gap, the 144px panel floor, the panel's 8px radius and 4px
  // padding, and each row's 4px radius with 6/2px padding at `md`.
  export const COLCHOOSER_RATIOS = {
    gap: 0.25,
    minW: 9,
    panelRadius: 0.5,
    panelPad: 0.25,
    panelGap: PANEL_GAP_RATIO,
    rowRadius: 0.25,
    rowPadX: 0.375,
    rowPadY: 0.125,
  }
  export type ColumnChooserRatios = typeof COLCHOOSER_RATIOS
  export type ColumnChooserRatioOverrides = Partial<ColumnChooserRatios>
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import Button from '#lib/components/Button.svelte'
  import Checkbox from '#lib/components/Checkbox.svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import ColumnsIcon from '#lib/icons/ColumnsIcon.svelte'
  import RefreshIcon from '#lib/icons/RefreshIcon.svelte'
  import { useDropdown } from '#lib/actions/use-dropdown.svelte.js'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  export interface ChooserColumn {
    key: string
    header: string
    checked: boolean
  }

  interface Props {
    /** Accessible name and tooltip for the icon trigger; passed translated. */
    triggerLabel: string
    /** Accessible name and tooltip for the reset button; passed translated. */
    resetAriaLabel: string
    columns: ChooserColumn[]
    onToggle: (key: string, checked: boolean) => void
    onReset: () => void
    size?: SizeInput
    // Partial override of the chooser's chrome ratios; omitted keys keep defaults.
    ratios?: ColumnChooserRatioOverrides
  }

  let {
    triggerLabel,
    resetAriaLabel,
    columns,
    onToggle,
    onReset,
    size = 'md',
    ratios,
  }: Props = $props()

  const resolvedRatios = $derived({ ...COLCHOOSER_RATIOS, ...ratios })
  const chooserMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const chooserStyle = $derived(sizeVarStyle('colchooser', chooserMetrics))

  let open = $state(false)
  let containerRef = $state<HTMLSpanElement | null>(null)
  let triggerRef = $state<HTMLButtonElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)
  let firstCheckboxRef = $state<HTMLInputElement | null>(null)

  function close(focusTrigger = false) {
    open = false
    if (focusTrigger) triggerRef?.focus()
  }

  function openPanel() {
    open = true
    // The panel portals to the end of `document.body`, so leaving focus on the
    // trigger would let Tab walk the page DOM before reaching the checkboxes.
    // Move focus into the panel after it mounts, for keyboard and pointer opens
    // alike; fall back to the panel itself when there are no columns.
    void tick().then(() => {
      if (!open) return
      ;(firstCheckboxRef ?? panelRef)?.focus()
    })
  }

  function toggle() {
    if (open) {
      close(true)
    } else {
      openPanel()
    }
  }

  useDropdown(() => ({
    isOpen: () => open,
    container: () => containerRef,
    onOutsideClick: () => close(),
    // Escape from anywhere (trigger or panel) closes and restores focus so
    // unmounting the panel never drops focus to the body.
    onEscape: () => close(true),
    // Focus leaving the portalled panel or trigger wrapper dismisses it; a
    // move into a nested overlay stays open with the overlay stack's ownership.
    onFocusOut: () => close(),
    panel: () => panelRef,
  }))
</script>

<span
  class="colchooser relative inline-flex gap-[var(--colchooser-gap)]"
  style={chooserStyle}
  bind:this={containerRef}>
  {#snippet triggerIcon()}
    <ColumnsIcon />
  {/snippet}
  {#snippet resetIcon()}
    <RefreshIcon />
  {/snippet}
  <Button
    variant="ghost"
    size={size}
    ariaLabel={triggerLabel}
    tooltip={triggerLabel}
    ariaExpanded={open}
    onClick={toggle}
    bind:buttonEl={triggerRef}
    icon={triggerIcon} />
  <Button
    variant="ghost"
    size={size}
    ariaLabel={resetAriaLabel}
    tooltip={resetAriaLabel}
    onClick={() => onReset()}
    icon={resetIcon} />
  {#if open}
    <!-- The shared overlay stack's pointer latch keeps the panel open across a
         checkbox pointerdown/focus hand-off, so row controls keep normal click-to-focus. -->
    <div
      bind:this={panelRef}
      use:positionPanel={() => ({ getTrigger: () => triggerRef, getOpen: () => open, align: 'right', gap: chooserMetrics.panelGap })}
      style={chooserStyle}
      class="panel fixed top-0 left-0 z-40 max-h-[50dvh] min-w-[var(--colchooser-min-w)] overflow-auto rounded-[var(--colchooser-panel-radius)] border border-slate-700 bg-slate-900/95 p-[var(--colchooser-panel-pad)] shadow-2xl shadow-slate-950/60 backdrop-blur will-change-transform"
      tabindex="-1"
      role="group"
      aria-label={triggerLabel}>
      {#each columns as column, index (column.key)}
        <div class="chooser-row rounded-[var(--colchooser-row-radius)] px-[var(--colchooser-row-pad-x)] py-[var(--colchooser-row-pad-y)] whitespace-nowrap hover:bg-slate-800">
          {#if index === 0}
            <Checkbox
              checked={column.checked}
              label={column.header}
              size={size}
              bind:inputRef={firstCheckboxRef}
              onChange={checked => onToggle(column.key, checked)} />
          {:else}
            <Checkbox
              checked={column.checked}
              label={column.header}
              size={size}
              onChange={checked => onToggle(column.key, checked)} />
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</span>
