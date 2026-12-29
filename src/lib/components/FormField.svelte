<script module lang="ts">
  // Fixed ratios of the size dimension, calibrated so `md` reproduces the
  // original field: a 14px label, a 6px stack gap, an 8px inline gap, and the
  // 96px inline label column.
  export const FORM_FIELD_RATIOS = { font: 0.875, gap: 0.375, inlineGap: 0.5, inlineCol: 6 }
  export type FormFieldRatios = typeof FORM_FIELD_RATIOS
  export type FormFieldRatioOverrides = Partial<FormFieldRatios>
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  interface Props {
    label: string
    htmlFor?: string
    className?: string
    /**
     * `stacked` (default) puts the label above the control. `inline` puts the
     * label in a size-scaled column beside the control at >=sm and stacks below
     * sm.
     */
    layout?: 'stacked' | 'inline'
    size?: SizeInput
    // Partial override of the field's label and gap ratios.
    ratios?: FormFieldRatioOverrides
    children?: Snippet
  }

  let {
    label,
    htmlFor,
    className = '',
    layout = 'stacked',
    size = 'md',
    ratios,
    children,
  }: Props = $props()

  const resolvedRatios = $derived({ ...FORM_FIELD_RATIOS, ...ratios })
  const metrics = $derived(dimensionMetrics(size, resolvedRatios))
  const fieldStyle = $derived(sizeVarStyle('ff', metrics))

  const wrapperClass = $derived(
    layout === 'inline'
      ? `grid min-w-0 grid-cols-1 items-center gap-[var(--ff-inline-gap)] sm:grid-cols-[var(--ff-inline-col)_minmax(0,1fr)] ${className}`
      : `flex min-w-0 flex-col gap-[var(--ff-gap)] ${className}`,
  )
</script>

<div class={wrapperClass} style={fieldStyle}>
  <label for={htmlFor} class="w-fit cursor-pointer text-[length:var(--ff-font)] text-slate-300">{label}</label>
  {@render children?.()}
</div>
