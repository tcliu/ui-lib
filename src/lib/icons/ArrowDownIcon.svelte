<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  // The set's shaft-and-head direction marks; the four arrows share one stroke
  // and differ only in orientation, so reordering controls read at a glance.

  let { className = '', size = 'md', scale = 1 }: IconProps = $props()
</script>

<IconBase
  {className}
  {size}
  {scale}
  fill="none"
  stroke="currentColor"
  strokeWidth={2}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path d="M 10 1V 19M 5.5 13.5L 10 19L 14.5 13.5" />
</IconBase>
