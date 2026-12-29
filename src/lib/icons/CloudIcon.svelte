<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale}>
  <path
    d="M 0 12.78A 5 5 0 0 0 5 17.78H 15.55a 4.44 4.44 0 0 0 2.08 -8.38a 3.89 3.89 0 0 0 -5.01 -4.74A 5 5 0 0 0 3.4 8.04A 5 5 0 0 0 0 12.78Z" />
</IconBase>
