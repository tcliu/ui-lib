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
  strokeWidth={1.82}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 13.03 0.91h 6.06v 6.06" />
  <path d="M 7.98 12.02L 19.09 0.91" />
  <path
    d="M 16.06 11.01v 6.06a 2.02 2.02 0 0 1 -2.02 2.02H 2.93a 2.02 2.02 0 0 1 -2.02 -2.02V 5.96a 2.02 2.02 0 0 1 2.02 -2.02h 6.06" />
</IconBase>
