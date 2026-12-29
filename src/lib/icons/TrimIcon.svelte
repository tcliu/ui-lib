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
  strokeWidth={2.05}
  strokeLinecap="round"
  strokeLinejoin="round">
  <rect x="1.03" y="1.03" width="17.95" height="17.95" rx="1.28" />
  <path d="M 1.03 7.44h 17.95M 7.44 1.03v 17.95" />
  <path d="M 8.72 10h 5.13" />
  <path d="M 12.56 7.44l 2.57 2.56l -2.57 2.56" />
</IconBase>
