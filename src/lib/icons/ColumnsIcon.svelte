<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase {className} {size} {scale}>
  <path
    d="M 0 3.33A 1.25 1.25 0 0 1 1.25 2.08h 4.17a 1.25 1.25 0 0 1 0 2.5h -4.17A 1.25 1.25 0 0 1 0 3.33Zm 0 6.67A 1.25 1.25 0 0 1 1.25 8.75h 4.17a 1.25 1.25 0 0 1 0 2.5h -4.17A 1.25 1.25 0 0 1 0 10Zm 0 6.67A 1.25 1.25 0 0 1 1.25 15.42h 4.17a 1.25 1.25 0 0 1 0 2.5h -4.17A 1.25 1.25 0 0 1 0 16.67Zm 10 -13.34A 1.25 1.25 0 0 1 11.25 2.08h 7.5a 1.25 1.25 0 0 1 0 2.5h -7.5A 1.25 1.25 0 0 1 10 3.33Zm 0 6.67A 1.25 1.25 0 0 1 11.25 8.75h 7.5a 1.25 1.25 0 0 1 0 2.5h -7.5A 1.25 1.25 0 0 1 10 10Zm 0 6.67A 1.25 1.25 0 0 1 11.25 15.42h 7.5a 1.25 1.25 0 0 1 0 2.5h -7.5A 1.25 1.25 0 0 1 10 16.67Z" />
</IconBase>
