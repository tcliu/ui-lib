<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={2}
  strokeLinecap="round"
  strokeLinejoin="round">
  <circle cx="10" cy="10" r="9" />
  <line x1="10" y1="9" x2="10" y2="14" />
  <circle cx="10" cy="5.5" r="0.6" fill="currentColor" stroke="none" />
</IconBase>
