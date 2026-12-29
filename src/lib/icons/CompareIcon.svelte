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
  <rect x="1.14" y="2.41" width="8.23" height="15.19" rx="1.9" />
  <rect x="10.63" y="2.41" width="8.23" height="15.19" rx="1.9" />
</IconBase>
