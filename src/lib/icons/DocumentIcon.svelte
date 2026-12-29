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
  <path
    d="M 6.97 10h 6.06M 6.97 14.04h 6.06M 15.05 19.09H 4.95a 2.02 2.02 0 0 1 -2.02 -2.02V 2.93a 2.02 2.02 0 0 1 2.02 -2.02h 7.07l 5.05 5.05v 11.11a 2.02 2.02 0 0 1 -2.02 2.02Z" />
  <path d="M 12.02 0.91v 4.04a 1.01 1.01 0 0 0 1.01 1.01h 4.04" />
</IconBase>
