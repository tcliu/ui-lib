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
    clip-rule="evenodd"
    d="M 6.51 0.56a 0.89 0.89 0 0 1 0.31 0.92a 8.35 8.35 0 0 0 11.88 9.5a 0.89 0.89 0 0 1 1.27 1.02A 10.14 10.14 0 1 1 5.54 0.46a 0.89 0.89 0 0 1 0.97 0.1Z" />
</IconBase>
