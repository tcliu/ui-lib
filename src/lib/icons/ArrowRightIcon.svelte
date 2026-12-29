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
  <path d="M 1 10H 19M 13.5 5.5L 19 10L 13.5 14.5" />
</IconBase>
