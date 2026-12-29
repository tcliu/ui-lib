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
  strokeWidth={2.43}
  strokeLinecap="round"
  strokeLinejoin="round">
  <path
    d="M 10.82 1.22H 4.6a 2.7 2.7 0 0 0 -2.7 2.7v 6.22a 2.7 2.7 0 0 0 0.8 1.9l 5.94 5.95a 2.7 2.7 0 0 0 3.83 0l 4.84 -4.84a 2.7 2.7 0 0 0 0 -3.82L 12.7 2.03A 2.7 2.7 0 0 0 10.82 1.22Z" />
  <circle cx="6.29" cy="6.96" r="1.69" />
</IconBase>
