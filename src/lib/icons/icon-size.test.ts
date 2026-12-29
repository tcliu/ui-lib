import { describe, expect, it } from 'vitest'
import { ICON_RATIO } from '#lib/size-scale.js'
import { resolveIconPx, resolveIconScale, type IconSizeInput } from './icon-size'

describe('resolveIconPx', () => {
  it('maps size names to the shared icon ratio of their pixel size', () => {
    expect(resolveIconPx('xs')).toBeCloseTo(12 * ICON_RATIO)
    expect(resolveIconPx('sm')).toBeCloseTo(14 * ICON_RATIO)
    expect(resolveIconPx('md')).toBeCloseTo(16 * ICON_RATIO)
    expect(resolveIconPx('lg')).toBeCloseTo(18 * ICON_RATIO)
    expect(resolveIconPx('xl')).toBeCloseTo(20 * ICON_RATIO)
  })

  it('scales finite numbers continuously by the same ratio', () => {
    expect(resolveIconPx(14)).toBeCloseTo(14 * ICON_RATIO)
    expect(resolveIconPx(13.5)).toBeCloseTo(13.5 * ICON_RATIO)
  })

  it('floors at the ratio of 1px and falls back to md for non-finite or unknown sizes', () => {
    expect(resolveIconPx(-4)).toBeCloseTo(ICON_RATIO)
    expect(resolveIconPx(0)).toBeCloseTo(ICON_RATIO)
    expect(resolveIconPx(Number.NaN)).toBeCloseTo(16 * ICON_RATIO)
    expect(resolveIconPx(Number.POSITIVE_INFINITY)).toBeCloseTo(16 * ICON_RATIO)
    expect(resolveIconPx('unknown' as unknown as IconSizeInput)).toBeCloseTo(16 * ICON_RATIO)
    expect(resolveIconPx('toString' as unknown as IconSizeInput)).toBeCloseTo(16 * ICON_RATIO)
    expect(resolveIconPx('constructor' as unknown as IconSizeInput)).toBeCloseTo(16 * ICON_RATIO)
  })

  it('honors a positive finite icon scale and falls back to 1 otherwise', () => {
    expect(resolveIconScale(undefined)).toBe(1)
    expect(resolveIconScale(0.8)).toBe(0.8)
    expect(resolveIconScale(2)).toBe(2)
    expect(resolveIconScale(0)).toBe(1)
    expect(resolveIconScale(-1)).toBe(1)
    expect(resolveIconScale(Number.NaN)).toBe(1)
    expect(resolveIconScale(Number.POSITIVE_INFINITY)).toBe(1)
  })

  it('bounds extreme scales so the scaled viewBox stays finite and nonzero', () => {
    expect(resolveIconScale(100)).toBe(100)
    expect(resolveIconScale(0.01)).toBe(0.01)
    expect(resolveIconScale(1e6)).toBe(1)
    expect(resolveIconScale(0.0001)).toBe(1)
    expect(resolveIconScale(Number.MAX_VALUE)).toBe(1)
  })
})
