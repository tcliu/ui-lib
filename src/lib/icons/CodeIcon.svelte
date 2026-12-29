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
  <path d="m 6.2 4.94l -5.06 5.06l 5.06 5.06" />
  <path d="m 13.8 4.94l 5.06 5.06l -5.06 5.06" />
  <path d="M 11.27 2.41L 8.73 17.59" />
</IconBase>
