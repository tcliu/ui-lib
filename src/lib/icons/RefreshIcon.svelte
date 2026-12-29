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
  strokeWidth={2.02}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 3.26 10a 6.74 6.74 0 0 1 12.02 -4.16M 16.74 10a 6.74 6.74 0 0 1 -12.02 4.16" />
  <path d="M 15.62 1.01v 4.5h -4.5M 4.38 18.99v -4.5h 4.5" />
</IconBase>
