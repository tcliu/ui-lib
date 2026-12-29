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
  strokeWidth={2.81}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 8.44 1.41a 7.03 7.03 0 1 1 0 14.06a 7.03 7.03 0 0 1 0 -14.06M 13.44 13.44l 5.15 5.15" />
</IconBase>
