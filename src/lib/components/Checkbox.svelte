<script module lang="ts">
  // Every metric is a fixed ratio of the size dimension, so each keeps a
  // constant metric:dimension ratio across the whole range (calibrated at the
  // md default). The tile `box` is the semantic knob: the tick (70% of the
  // box) and the corner (30%) derive from it instead of being separate values
  // that would go stale when the box is resized.
  export const CBX_RATIOS = { gap: 0.5625, box: 1.25, font: 0.875 }
  export type CheckboxRatios = typeof CBX_RATIOS
  export type CheckboxRatioOverrides = Partial<CheckboxRatios>
  const CBX_TICK_SHARE = 0.7
  const CBX_RADIUS_SHARE = 0.3
  export function resolveCheckboxRatios(ratios?: CheckboxRatioOverrides) {
    const base = { ...CBX_RATIOS, ...ratios }
    return {
      ...base,
      icon: base.box * CBX_TICK_SHARE,
      radius: base.box * CBX_RADIUS_SHARE,
    }
  }
</script>

<script lang="ts">
  import CheckIcon from '#lib/icons/CheckIcon.svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  interface Props {
    checked: boolean
    label?: string
    ariaLabel?: string
    name?: string
    disabled?: boolean
    indeterminate?: boolean
    stopPropagation?: boolean
    size?: SizeInput
    // Partial override of the checkbox's size ratios; omitted keys keep defaults.
    ratios?: CheckboxRatioOverrides
    wrapperClass?: string
    inputRef?: HTMLInputElement | null
    onChange?: (checked: boolean) => void
  }

  let {
    checked = $bindable(),
    label,
    ariaLabel,
    name,
    disabled = false,
    indeterminate = false,
    stopPropagation = true,
    size = 'md',
    ratios,
    wrapperClass = '',
    inputRef = $bindable(null),
    onChange,
  }: Props = $props()

  const resolvedRatios = $derived(resolveCheckboxRatios(ratios))
  const metrics = $derived(dimensionMetrics(size, resolvedRatios))
  const boxStyle = $derived(sizeVarStyle('cbx', metrics))
  const iconPx = $derived(metrics.icon)

  $effect(() => {
    if (!inputRef) return
    inputRef.indeterminate = indeterminate
  })
</script>

<label
  style={boxStyle}
  class={`relative inline-flex cursor-pointer items-center gap-[var(--cbx-gap)] before:absolute before:-inset-1 before:content-[''] ${disabled ? 'cursor-not-allowed opacity-40' : ''} ${wrapperClass}`}>
  <input
    bind:checked
    bind:this={inputRef}
    {name}
    type="checkbox"
    class="peer sr-only"
    {disabled}
    aria-label={ariaLabel ?? label}
    onclick={event => {
      if (stopPropagation) {
        event.stopPropagation()
      }
    }}
    onchange={event => onChange?.((event.currentTarget as HTMLInputElement).checked)} />
  <span
    aria-hidden="true"
    class={`inline-flex h-[var(--cbx-box)] w-[var(--cbx-box)] items-center justify-center rounded-[var(--cbx-radius)] border transition peer-focus-visible:border-transparent peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500/70 ${checked ? 'border-cyan-500 bg-cyan-300 text-slate-950' : 'border-slate-700 bg-slate-950 text-transparent'}`}>
    <CheckIcon size={iconPx} />
  </span>
  {#if label}
    <span class="text-[length:var(--cbx-font)] text-slate-300">{label}</span>
  {/if}
</label>
