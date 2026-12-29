<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'
  import { STAR_STYLE, type StarVariant } from './icon-variants'

  interface Props extends IconProps {
    variant?: StarVariant
  }

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  // The star mark: `regular` is the outlined favorite star, `solid` the filled
  // one; both artwork paths are normalized to fill the square box.

  let { className = '', size = 'md', variant = 'regular', scale = 1 }: Props = $props()

  const style = $derived(STAR_STYLE[variant])
</script>

<IconBase
  {className}
  {size}
  {scale}
  fill={variant === 'solid' ? 'currentColor' : 'none'}
  stroke={variant === 'solid' ? 'none' : 'currentColor'}
  strokeWidth={style.stroke}
  strokeLinecap={style.linecap}
  strokeLinejoin={style.linejoin}>
  {#if variant === 'regular'}
    <path
      d="M 10 1L 12.02 7.88L 18.56 7.88L 13.27 12.12L 15.29 19L 10 14.75L 4.71 19L 6.73 12.12L 1.44 7.88L 7.98 7.88Z" />
  {:else}
    <path
      d="M 10 0L 12.25 7.64L 19.51 7.64L 13.63 12.35L 15.88 19.99L 10 15.27L 4.12 19.99L 6.37 12.35L 0.49 7.64L 7.75 7.64Z" />
  {/if}
</IconBase>
