<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale}>
  <path
    fill-rule="evenodd"
    d="M 1.43 8.57h 17.14a 1.43 1.43 0 0 1 0 2.86H 1.43a 1.43 1.43 0 0 1 0 -2.86Z"
    clip-rule="evenodd" />
</IconBase>
