<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  // One of the set's filled direction markers: the viewBox is cropped tight to
  // the 3:2 triangle, so `size` is the width and the height is two-thirds of it
  // — a square render would letterbox the glyph back and gap a stacked pair
  // without negative margins.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale} viewBox="4 8 12 8">
  <path d="M10 16 4 8h12l-6 8Z" />
</IconBase>
