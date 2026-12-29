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
  strokeWidth={2.28}
  strokeLinecap="round"
  strokeLinejoin="round">
  <circle cx="10" cy="10" r="8.86" />
  <path d="M 10 4.94v 5.31l 3.54 2.28" />
</IconBase>
