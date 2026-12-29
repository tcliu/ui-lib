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
    d="M 10 0a 1.43 1.43 0 0 1 1.43 1.43v 7.14h 7.14a 1.43 1.43 0 1 1 0 2.86h -7.14v 7.14a 1.43 1.43 0 1 1 -2.86 0v -7.14H 1.43a 1.43 1.43 0 1 1 0 -2.86h 7.14V 1.43a 1.43 1.43 0 0 1 1.43 -1.43Z"
    clip-rule="evenodd" />
</IconBase>
