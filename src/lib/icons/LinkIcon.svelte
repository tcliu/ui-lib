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
  strokeWidth={1.83}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 8.17 10.91a 4.57 4.57 0 0 0 6.89 0.5l 2.74 -2.74a 4.57 4.57 0 0 0 -6.46 -6.46l -1.57 1.56" />
  <path d="M 11.83 9.09a 4.57 4.57 0 0 0 -6.89 -0.5l -2.74 2.74a 4.57 4.57 0 0 0 6.46 6.46l 1.56 -1.56" />
</IconBase>
