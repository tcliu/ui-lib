<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<!-- Calendar page: the date-picker trigger glyph. -->
<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={2.1}
  strokeLinecap="round"
  strokeLinejoin="round">
  <rect x="1.36" y="3.52" width="17.28" height="15.43" rx="2.47" />
  <path d="M 1.36 8.46h 17.28" />
  <path d="M 6.3 1.05v 4.32M 13.7 1.05v 4.32" />
</IconBase>
