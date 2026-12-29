<script module lang="ts">
  // The copy affordance's own spacing rides the size axis with its button: the
  // 4px text→button gap and the 6px top-right offset at `md`.
  export const COPYABLE_RATIOS = { gap: 0.25, offset: 0.375 }
  export type CopyableRatios = typeof COPYABLE_RATIOS
  export type CopyableRatioOverrides = Partial<CopyableRatios>
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import CopyButton from './CopyButton.svelte'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import type { SizeInput } from '#lib/size-scale.js'

  interface Props {
    text?: string
    copyText?: string
    textClass?: string
    containerClass?: string
    ariaLabel?: string
    tooltip?: string
    copyPosition?: 'inline' | 'top-right'
    children?: Snippet
    size?: SizeInput
    // Partial override of the copy affordance's spacing ratios.
    ratios?: CopyableRatioOverrides
  }

  let {
    text,
    copyText = text,
    textClass = 'text-slate-400',
    containerClass = '',
    ariaLabel,
    tooltip,
    copyPosition = 'inline',
    children,
    size = 'md',
    ratios,
  }: Props = $props()

  const resolvedRatios = $derived({ ...COPYABLE_RATIOS, ...ratios })
  const copyableMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const copyableStyle = $derived(sizeVarStyle('copyable', copyableMetrics))

  // hide copy button when there's nothing to copy (empty or whitespace)
  function hasCopyText() {
    return (copyText ?? '').toString().trim().length > 0
  }
</script>

{#snippet copyButton()}
  <!-- Reveals on hover/focus via the surrounding `group` ancestor on
       hover-capable devices (hidden state gated behind `(hover: hover)`),
       always visible on touch devices; must not be portalled. -->
  <span class="shrink-0 transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:hover)]:opacity-0">
    <CopyButton value={copyText ?? ''} {size} {ariaLabel} {tooltip} />
  </span>
{/snippet}

{#if copyPosition === 'top-right'}
  <!-- Top-right mode: the copy button sits to the right of the wrapped content
       on the same row as its first line. -->
  <div class={`group flex items-start gap-[var(--copyable-gap)] ${containerClass}`} style={copyableStyle}>
    <div class="min-w-0 flex-1">
      {#if children}
        {@render children()}
      {:else}
        <span class={`${textClass} block`}>{text}</span>
      {/if}
    </div>
    {#if hasCopyText()}
      <span class="mt-[var(--copyable-offset)] mr-[var(--copyable-offset)]">
        {@render copyButton()}
      </span>
    {/if}
  </div>
{:else}
  <div class={`group flex min-w-0 flex-1 items-center gap-[var(--copyable-gap)] ${containerClass}`} style={copyableStyle}>
    <span class={`${textClass} min-w-0 truncate`}>
      {#if children}
        {@render children()}
      {:else}
        {text}
      {/if}
    </span>
    {#if hasCopyText()}
      {@render copyButton()}
    {/if}
  </div>
{/if}
