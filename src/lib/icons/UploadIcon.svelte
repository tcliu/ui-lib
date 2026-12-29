<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={2.61}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 10 18.7V 5.65m 0 0l 5.07 5.07M 10 5.65L 4.93 10.72M 1.3 1.3h 17.4" />
</IconBase>
