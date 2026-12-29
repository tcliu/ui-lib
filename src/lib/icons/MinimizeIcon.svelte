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
  strokeWidth={3.59}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 18.21 1.79L 11.54 8.46M 11.54 3.33v 5.13h 5.13M 1.79 18.21l 6.67 -6.67M 8.46 16.67v -5.13H 3.33" />
</IconBase>
