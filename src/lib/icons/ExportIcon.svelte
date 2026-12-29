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
  strokeWidth={2.43}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 10 1.22v 12.16m 0 0l 4.73 -4.73M 10 13.38L 5.27 8.65M 1.89 18.78h 16.22" />
</IconBase>
