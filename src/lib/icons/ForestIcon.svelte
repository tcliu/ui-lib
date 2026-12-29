<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale}>
  <path d="M 10 0L 3.13 9.38h 2.75L 1.88 17.5H 5l 1.5 2.5h 7l 1.5 -2.5h 3.13l -4 -8.12H 17.5L 10 0Z" />
</IconBase>
