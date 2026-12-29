<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'
  import { CHEVRON_STYLE, type ChevronVariant } from './chevron-stroke'

  interface Props extends IconProps {
    variant?: ChevronVariant
  }

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  // The four chevrons are one glyph rotated and share the set's lighter
  // `regular` stroke; `variant` picks the treatment — regular by default, bold a
  // chunky flat-ended, sharp-apex mark whose inset artwork still fits the box.

  let { className = '', size = 'md', variant = 'regular', scale = 1 }: Props = $props()

  const style = $derived(CHEVRON_STYLE[variant])
</script>

<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={style.stroke}
  strokeLinecap={style.linecap}
  strokeLinejoin={style.linejoin}>
  {#if variant === 'regular'}
    <path d="M 1.22 14.39L 10 5.61L 18.78 14.39" />
  {:else}
    <path d="M 1.59 11.59L 10 3.18L 18.41 11.59" />
  {/if}
</IconBase>
