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
  strokeWidth={2.14}
  strokeLinecap="round"
  strokeLinejoin="round">
  <circle cx="10" cy="10" r="8.93" />
  <path d="M 7.32 7.32a 2.98 2.98 0 1 1 3.93 2.62c -0.86 0.36 -1.55 1.19 -1.55 2.26V 12.38" />
  <path d="M 10 15.48h 0.01" />
</IconBase>
