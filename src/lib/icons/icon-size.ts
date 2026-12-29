// Shared icon sizing: names are aliases for the size dimension and numbers
// scale continuously (e.g. a dropdown chevron tracking an interpolated control
// size), then every icon renders at the shared icon ratio of that size — a
// glyph fills its viewBox, so the ratio is what holds it at the optical size
// the component around it was tuned for. Width/height stay attributes, never
// classes, so `size` composes with `className`. The scales themselves live in
// `$lib/size-scale` alongside every other sized component.
import { ICON_RATIO, SIZE_PX, type SizeInput } from '#lib/size-scale.js'

export type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export type IconSizeInput = SizeInput

// The props every shared glyph accepts, with the shared `size`/`className`
// sizing and the `scale` that insets the artwork inside its unchanged box.
export interface IconProps {
  className?: string
  size?: IconSizeInput
  // Artwork scale inside the unchanged icon box (`1` fills it); e.g. `0.8`
  // insets the glyph 10% on every side so the box and slot stay at 100%.
  scale?: number
}

// The artwork scale is bounded so an extreme value can neither emit an
// infinite viewBox nor round its scaled span to zero. Anything outside the
// range falls back to filling the icon box.
export const MIN_ICON_SCALE = 0.01
export const MAX_ICON_SCALE = 100

export function resolveIconPx(size: IconSizeInput): number {
  if (typeof size === 'number' && Number.isFinite(size)) {
    return Math.max(1, size) * ICON_RATIO
  }
  const step = typeof size === 'string' ? size : 'md'
  return (Object.hasOwn(SIZE_PX, step) ? SIZE_PX[step as keyof typeof SIZE_PX] : SIZE_PX.md) * ICON_RATIO
}

// A finite scale within the bounded positive range is honored; anything else
// falls back to filling the icon box.
export function resolveIconScale(scale = 1): number {
  return typeof scale === 'number' &&
    Number.isFinite(scale) &&
    scale >= MIN_ICON_SCALE &&
    scale <= MAX_ICON_SCALE
    ? scale
    : 1
}
