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
  <circle cx="15.45" cy="3.64" r="2.73" />
  <circle cx="4.55" cy="10" r="2.73" />
  <circle cx="15.45" cy="16.36" r="2.73" />
  <line x1="6.9" y1="11.37" x2="13.11" y2="14.99" />
  <line x1="13.1" y1="5.01" x2="6.9" y2="8.63" />
</IconBase>
