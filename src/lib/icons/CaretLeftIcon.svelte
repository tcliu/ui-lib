<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  // One of the set's filled direction markers: the viewBox is cropped tight to
  // the 3:2 triangle, so `size` is the height and the width is two-thirds of it
  // — the same arrow as the up/down pair, rotated a quarter turn.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale} viewBox="4 4 8 12">
  <path d="M4 10 12 4v12L4 10Z" />
</IconBase>
