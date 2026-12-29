// Shared playground size input: a step name, an icon-scale pixel number, or
// unset. Anything else is invalid and renders the component default.

import { MAX_ICON_SCALE, MIN_ICON_SCALE } from '#lib/icons/icon-size.js'
import { SIZE_ORDER, type SizeName } from '#lib/size-scale.js'

export type { SizeName }

export function parseSizeValue(size: string): SizeName | number | undefined {
  if (size === '') {
    return undefined
  }
  if (/^\d+(\.\d+)?$/.test(size)) {
    return Number(size)
  }
  return (SIZE_ORDER as string[]).includes(size) ? (size as SizeName) : undefined
}

// A `size=` attribute line for block-style snippets: named steps render as
// strings, pixel numbers as expressions, invalid input renders nothing (the
// demo falls back to the default). `attr` names the attribute, so a control
// whose scale prop is not called `size` (e.g. `buttonSize`) still reuses this.
export function sizeAttributeLine(size: string, indent = '  ', attr = 'size'): string[] {
  const parsed = parseSizeValue(size)
  if (parsed === undefined) {
    return []
  }
  return typeof parsed === 'number' ? [`${indent}${attr}={${parsed}}`] : [`${indent}${attr}="${parsed}"`]
}

// A `size` attribute fragment for inline snippets (leading space, no indent).
export function sizeAttributeFragment(size: string): string {
  const parsed = parseSizeValue(size)
  if (parsed === undefined) {
    return ''
  }
  return typeof parsed === 'number' ? ` size={${parsed}}` : ` size="${parsed}"`
}

// Positive decimal text for an icon's artwork `scale` within the bounded
// 0.01–100 range; zero, out-of-range, non-finite, and non-numeric drafts fall
// back to the full-size glyph. Shared by the parser and the snippet sync
// pattern so neither stages nor emits an invalid scale.
export const SCALE_VALUE_PATTERN =
  /^(?:0*(?:100(?:\.0+)?|[1-9]\d?(?:\.\d+)?)|0+\.(?:[1-9]\d*|0[1-9]\d*))$/

export function parseScaleValue(scale: string): number | undefined {
  const text = scale.trim()
  if (!SCALE_VALUE_PATTERN.test(text)) {
    return undefined
  }
  const parsed = Number(text)
  return Number.isFinite(parsed) && parsed >= MIN_ICON_SCALE && parsed <= MAX_ICON_SCALE
    ? parsed
    : undefined
}

// A `scale` attribute fragment for inline snippets (leading space, no indent);
// the default fill (1) and invalid values emit nothing.
export function scaleAttributeFragment(scale: string): string {
  const parsed = parseScaleValue(scale)
  if (parsed === undefined || parsed === 1) {
    return ''
  }
  return ` scale={${parsed}}`
}
