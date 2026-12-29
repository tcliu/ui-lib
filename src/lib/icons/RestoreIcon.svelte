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
  strokeWidth={2.35}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 8.04 15.39L 1.18 8.53L 8.04 1.67" />
  <path d="M 1.18 8.53H 13.92a 4.9 4.9 0 0 1 0 9.8H 11.96" />
</IconBase>
