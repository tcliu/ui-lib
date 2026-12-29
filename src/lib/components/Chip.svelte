<script module lang="ts">
  // Every metric is a fixed ratio of the size dimension, calibrated so the
  // default `md` reproduces the pill's metrics: a 12px label, 8/2 padding, a
  // 4px label→remove gap, and the remove cross's size-derived slot. The line
  // box follows the label font (4/3 leading) and the remove slot follows the
  // font at 75%, so resizing the label carries the pill's text row and cross.
  export const CHIP_RATIOS = {
    font: 0.75,
    padX: 0.5,
    padY: 0.125,
    gap: 0.25,
  }
  export type ChipRatios = typeof CHIP_RATIOS
  export type ChipRatioOverrides = Partial<ChipRatios>
  const CHIP_LEADING = 4 / 3
  const CHIP_REMOVE_SHARE = 0.75
  export function resolveChipRatios(ratios?: ChipRatioOverrides) {
    const base = { ...CHIP_RATIOS, ...ratios }
    return {
      ...base,
      line: base.font * CHIP_LEADING,
      icon: base.font * CHIP_REMOVE_SHARE,
    }
  }
</script>

<script lang="ts">
  import Tooltip from './Tooltip.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { chipVariantClass, type ChipAppearance, type ChipColor } from '#lib/chip-variants.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  const i18n = getI18nContext()

  interface Props {
    label: string
    // A caller-supplied class owns the whole pill (shape included). Omit it to
    // use the named `variant`/`appearance` tokens below.
    chipClass?: string
    // Named color and presentation for the pill; `chipClass` wins when both are
    // set, so existing callers keep their custom look.
    variant?: ChipColor
    appearance?: ChipAppearance
    size?: SizeInput
    // Partial override of the pill's size ratios; omitted keys keep defaults.
    ratios?: ChipRatioOverrides
    style?: string
    removeLabel?: string
    removeButtonClass?: string
    removeButtonStyle?: string
    tooltip?: string
    disabled?: boolean
    // Removable mode: the chip offers a remove affordance next to the label.
    // `onRemove` is the handler; the affordance renders when both are set, so
    // a chip never shows a cross it cannot act on. The toggle mode (`onclick`)
    // owns the whole pill and takes no affordance.
    removable?: boolean
    onRemove?: () => void
    // Toggle mode: renders an `aria-pressed` button instead of the static
    // pill. The variant (or `chipClass`) supplies the color; the pressed frame
    // swaps border weight while the invisible-bold grid keeps the width stable.
    active?: boolean
    onclick?: () => void
  }

  let {
    label,
    chipClass,
    variant = 'cyan',
    appearance = 'soft',
    size = 'md',
    ratios,
    style = '',
    removeLabel,
    removeButtonClass = '',
    removeButtonStyle = '',
    tooltip,
    disabled = false,
    removable = false,
    onRemove,
    active = false,
    onclick,
  }: Props = $props()

  // Derived (not read inline) so a locale switch re-resolves the label.
  const resolvedRemoveLabel = $derived(removeLabel ?? i18n.t('chip.remove', { name: label }))

  // The affordance needs a handler: a removable chip without one shows no
  // cross, so the pill never offers an action that does nothing.
  const showRemove = $derived(removable && Boolean(onRemove))

  const resolvedRatios = $derived(resolveChipRatios(ratios))
  const metrics = $derived(dimensionMetrics(size, resolvedRatios))
  const chipStyle = $derived(sizeVarStyle('chip', metrics))
  // A caller class wins, keeping the pre-variant call sites byte-identical.
  const resolvedChipClass = $derived(chipClass ?? chipVariantClass(variant, appearance))

</script>

<span class={tooltip ? 'group relative inline-flex' : 'inline-flex'} style={chipStyle}>
  {#if onclick}
    <button
      type="button"
      data-chip
      aria-pressed={active}
      {onclick}
      {disabled}
      {style}
      class={`inline-flex w-fit cursor-pointer items-center gap-[var(--chip-gap)] rounded-full px-[var(--chip-pad-x)] py-[var(--chip-pad-y)] text-[length:var(--chip-font)] leading-[var(--chip-line)] transition motion-reduce:transition-none disabled:cursor-not-allowed ${resolvedChipClass} ${active ? 'border-2 font-semibold opacity-100' : 'm-px border opacity-70 hover:opacity-100'}`}>
      <span class="grid">
        <span class="col-start-1 row-start-1 {active ? 'font-semibold' : ''}">{label}</span>
        <span class="invisible col-start-1 row-start-1 font-semibold" aria-hidden="true">{label}</span>
      </span>
    </button>
  {:else}
    <span data-chip {style} class={`${resolvedChipClass} inline-flex items-center gap-[var(--chip-gap)] px-[var(--chip-pad-x)] py-[var(--chip-pad-y)] text-[length:var(--chip-font)] leading-[var(--chip-line)]`}>
      {label}
      {#if showRemove}
        <!-- A remove cross does not take pointer focus: inside a tag field it
             would blur the entry and, on touch, close and reopen the on-screen
             keyboard (a viewport resize pair that can blink a height-driven
             layout). The button stays in the tab order for keyboard removal. -->
        <button
          type="button"
          aria-label={resolvedRemoveLabel}
          onclick={onRemove}
          onpointerdown={event => event.preventDefault()}
          {disabled}
          style={removeButtonStyle}
          class={removeButtonClass}>
          <CloseIcon size={metrics.icon} />
        </button>
      {/if}
    </span>
  {/if}
  {#if tooltip}
    <Tooltip {size}>{tooltip}</Tooltip>
  {/if}
</span>
