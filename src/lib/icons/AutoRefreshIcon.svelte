<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<!-- Clock plus a partial rotation: "refresh, on a schedule". The ring's
     stroke reaches the box edge, so the glyph fills the grid like every other
     square icon. -->
<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={2.16}>
  <circle cx="10" cy="10" r="8.92" />
  <path d="M 10 5.16V 10l 3.31 2.04" />
</IconBase>
