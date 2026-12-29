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
    d="M 0 3.21A 1.07 1.07 0 0 1 1.07 2.14h 17.86a 1.07 1.07 0 0 1 0 2.15H 1.07A 1.07 1.07 0 0 1 0 3.21Zm 0 6.79a 1.07 1.07 0 0 1 1.07 -1.07h 17.86a 1.07 1.07 0 0 1 0 2.14H 1.07A 1.07 1.07 0 0 1 0 10Zm 0 6.79a 1.07 1.07 0 0 1 1.07 -1.08h 17.86a 1.07 1.07 0 0 1 0 2.15H 1.07a 1.07 1.07 0 0 1 -1.07 -1.07Z"
    clip-rule="evenodd" />
</IconBase>
