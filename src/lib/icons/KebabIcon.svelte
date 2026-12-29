<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale}>
  <path
    d="M 10 5a 2.5 2.5 0 1 1 0 -5a 2.5 2.5 0 0 1 0 5Zm 0 7.5a 2.5 2.5 0 1 1 0 -5a 2.5 2.5 0 0 1 0 5Zm 0 7.5a 2.5 2.5 0 1 1 0 -5a 2.5 2.5 0 0 1 0 5Z" />
</IconBase>
