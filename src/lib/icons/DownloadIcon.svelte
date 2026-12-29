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
  <path d="M 10 1.22v 12.83M 4.59 9.32L 10 14.73L 15.41 9.32M 1.22 18.78h 17.56" />
</IconBase>
