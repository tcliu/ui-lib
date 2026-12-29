<script lang="ts">
  import type { Snippet } from 'svelte'
  import { resolveIconPx, resolveIconScale, type IconProps } from './icon-size'

  interface Props extends IconProps {
    // The canonical authored viewport; square glyphs use the shared 20-unit box
    // and the cropped caret family passes its tight 3:2 box.
    viewBox?: string
    // Root paint defaults to the set's filled `currentColor`; a line glyph
    // passes `none` and its stroke treatment, while a glyph whose children own
    // all paint passes `null` to omit the root attribute.
    fill?: string | null
    stroke?: string
    strokeWidth?: number | string
    strokeLinecap?: 'butt' | 'round' | 'square'
    strokeLinejoin?: 'miter' | 'round' | 'bevel'
    children: Snippet
  }

  // Width/height attributes (not classes) so `size` composes with `className`:
  // explicit size classes in className still win, since CSS beats attributes.
  let {
    className = '',
    size = 'md',
    scale = 1,
    viewBox = '0 0 20 20',
    fill = 'currentColor',
    stroke,
    strokeWidth,
    strokeLinecap,
    strokeLinejoin,
    children,
  }: Props = $props()

  // The authored viewBox carries the glyph's aspect; the dominant side is the
  // resolved icon size and the other side follows it, so a cropped caret keeps
  // its tight 3:2 ratio while square glyphs match the shared box. A scale
  // expands that viewBox around its center, leaving the rendered box unchanged
  // so the glyph shrinks in place. A malformed box (wrong token count,
  // non-finite numbers, or a non-positive span) falls back to the shared box.
  const parsedBox = $derived.by(() => {
    const values = viewBox.trim().split(/[\s,]+/).map(Number)
    if (values.length !== 4 || values.some(value => !Number.isFinite(value))) {
      return null
    }
    const [minX, minY, width, height] = values as [number, number, number, number]
    if (width <= 0 || height <= 0) {
      return null
    }
    return { minX, minY, width, height }
  })
  const box = $derived(parsedBox ?? { minX: 0, minY: 0, width: 20, height: 20 })
  const boxView = $derived(parsedBox ? viewBox : '0 0 20 20')
  const px = $derived(resolveIconPx(size))
  const dominant = $derived(Math.max(box.width, box.height))
  const width = $derived((px * box.width) / dominant)
  const height = $derived((px * box.height) / dominant)
  const scaledViewBox = $derived.by(() => {
    const factor = resolveIconScale(scale)
    if (factor === 1) {
      return boxView
    }
    const round = (value: number) => Number(value.toFixed(4))
    const span = (value: number) => Math.max(0.0001, round(value))
    const width = box.width / factor
    const height = box.height / factor
    const minX = box.minX + (box.width - width) / 2
    const minY = box.minY + (box.height - height) / 2
    return `${round(minX)} ${round(minY)} ${span(width)} ${span(height)}`
  })
</script>

<svg
  viewBox={scaledViewBox}
  data-icon
  fill={fill ?? undefined}
  stroke={stroke}
  stroke-width={strokeWidth}
  stroke-linecap={strokeLinecap}
  stroke-linejoin={strokeLinejoin}
  aria-hidden="true"
  width={width}
  height={height}
  class={className}>
  {@render children()}
</svg>
