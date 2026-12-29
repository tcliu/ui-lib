<script lang="ts">
  import IconBase from './IconBase.svelte'
  import type { IconProps } from './icon-size'
  import { SPEAKER_VARIANTS, type SpeakerVariant } from './icon-variants'

  interface Props extends IconProps {
    // `regular` carries the sound waves; `off` adds a diagonal slash across
    // the speaker and waves.
    variant?: SpeakerVariant
  }

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.

  let { className = '', size = 'md', variant = SPEAKER_VARIANTS[0], scale = 1 }: Props = $props()
  const maskId = $props.id()
</script>

<IconBase {className} {size} {scale}>
  {#if variant === 'regular'}
    <path
      d="M 10.08 2.66a 0.88 0.88 0 0 0 -1.48 -0.65L 3.86 5.3H 0.88a 0.88 0.88 0 0 0 -0.88 0.88v 7.64c 0 0.49 0.39 0.88 0.88 0.88h 2.98l 4.74 3.29a 0.88 0.88 0 0 0 1.48 -0.65V 2.66Z" />
    <path
      d="M 14.13 6a 0.88 0.88 0 0 0 -1.25 1.25a 4.99 4.99 0 0 1 0 7.06a 0.88 0.88 0 1 0 1.25 1.24a 6.76 6.76 0 0 0 0 -9.55Z" />
    <path
      d="M 17.03 3.88a 0.88 0.88 0 0 0 -1.24 1.24a 7.93 7.93 0 0 1 0 11.22a 0.88 0.88 0 1 0 1.24 1.25a 9.4 9.4 0 0 0 0 -13.71Z" />
  {:else}
    <mask id={maskId}>
      <rect x="0" y="0" width="20" height="20" fill="white" />
      <path d="M -0.13 2.13L 17.87 20.13L 20.13 17.87L 2.13 -0.13Z" fill="black" />
    </mask>
    <g mask="url(#{maskId})">
      <path
        d="M 10.08 2.66a 0.88 0.88 0 0 0 -1.48 -0.65L 3.86 5.3H 0.88a 0.88 0.88 0 0 0 -0.88 0.88v 7.64c 0 0.49 0.39 0.88 0.88 0.88h 2.98l 4.74 3.29a 0.88 0.88 0 0 0 1.48 -0.65V 2.66Z" />
      <path
        d="M 14.13 6a 0.88 0.88 0 0 0 -1.25 1.25a 4.99 4.99 0 0 1 0 7.06a 0.88 0.88 0 1 0 1.25 1.24a 6.76 6.76 0 0 0 0 -9.55Z" />
      <path
        d="M 17.03 3.88a 0.88 0.88 0 0 0 -1.24 1.24a 7.93 7.93 0 0 1 0 11.22a 0.88 0.88 0 1 0 1.24 1.25a 9.4 9.4 0 0 0 0 -13.71Z" />
    </g>
    <path d="M 0.36 1.64L 18.36 19.64L 19.64 18.36L 1.64 0.36Z" />
    <circle cx="1" cy="1" r="0.9" />
    <circle cx="19" cy="19" r="0.9" />
  {/if}
</IconBase>
