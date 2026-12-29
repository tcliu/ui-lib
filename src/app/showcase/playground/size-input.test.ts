import { describe, expect, it } from 'vitest'
import {
  SCALE_VALUE_PATTERN,
  parseScaleValue,
  parseSizeValue,
  scaleAttributeFragment,
  sizeAttributeFragment,
  sizeAttributeLine,
} from './size-input'

describe('parseSizeValue', () => {
  it('parses playground size input into names, numbers, or unset', () => {
    expect(parseSizeValue('')).toBeUndefined()
    expect(parseSizeValue('sm')).toBe('sm')
    expect(parseSizeValue('xl')).toBe('xl')
    expect(parseSizeValue('14')).toBe(14)
    expect(parseSizeValue('13.5')).toBe(13.5)
    expect(parseSizeValue('huge')).toBeUndefined()
    expect(parseSizeValue('14px')).toBeUndefined()
  })
})

describe('sizeAttributeLine', () => {
  it('emits names as strings, numbers as expressions, nothing for invalid', () => {
    expect(sizeAttributeLine('lg')).toEqual(['  size="lg"'])
    expect(sizeAttributeLine('14')).toEqual(['  size={14}'])
    expect(sizeAttributeLine('')).toEqual([])
    expect(sizeAttributeLine('huge')).toEqual([])
  })
})

describe('sizeAttributeFragment', () => {
  it('emits an inline fragment for names and numbers', () => {
    expect(sizeAttributeFragment('lg')).toBe(' size="lg"')
    expect(sizeAttributeFragment('14')).toBe(' size={14}')
    expect(sizeAttributeFragment('')).toBe('')
    expect(sizeAttributeFragment('huge')).toBe('')
  })
})

describe('parseScaleValue', () => {
  it('parses positive decimal values and rejects zero or non-numeric drafts', () => {
    expect(parseScaleValue('0.8')).toBe(0.8)
    expect(parseScaleValue(' 1 ')).toBe(1)
    expect(parseScaleValue('1.25')).toBe(1.25)
    expect(parseScaleValue('0')).toBeUndefined()
    expect(parseScaleValue('0.0')).toBeUndefined()
    expect(parseScaleValue('')).toBeUndefined()
    expect(parseScaleValue('large')).toBeUndefined()
    expect(parseScaleValue('-1')).toBeUndefined()
    expect(parseScaleValue('.8')).toBeUndefined()
  })

  it('bounds the scale to a finite positive range', () => {
    expect(parseScaleValue('100')).toBe(100)
    expect(parseScaleValue('100.0')).toBe(100)
    expect(parseScaleValue('0.01')).toBe(0.01)
    expect(parseScaleValue('100.01')).toBeUndefined()
    expect(parseScaleValue('0.009')).toBeUndefined()
    expect(parseScaleValue('9'.repeat(400))).toBeUndefined()
  })
})

describe('scaleAttributeFragment', () => {
  it('emits a non-default positive scale and omits the default or invalid values', () => {
    expect(scaleAttributeFragment('0.8')).toBe(' scale={0.8}')
    expect(scaleAttributeFragment('1')).toBe('')
    expect(scaleAttributeFragment('1.0')).toBe('')
    expect(scaleAttributeFragment('0')).toBe('')
    expect(scaleAttributeFragment('large')).toBe('')
    expect(scaleAttributeFragment('')).toBe('')
    expect(scaleAttributeFragment('1e9')).toBe('')
    expect(scaleAttributeFragment('9'.repeat(400))).toBe('')
  })
})

describe('SCALE_VALUE_PATTERN', () => {
  it('matches the same positive decimal values the parser accepts', () => {
    for (const value of ['0.8', '1', '1.25', '00.5', '0.01', '100', '100.0']) {
      expect(SCALE_VALUE_PATTERN.test(value), value).toBe(true)
    }
    for (const value of ['0', '0.0', '', 'large', '-1', '.8', '0.001', '101', '9'.repeat(400)]) {
      expect(SCALE_VALUE_PATTERN.test(value), value).toBe(false)
    }
  })
})
