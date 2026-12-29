import { describe, expect, it } from 'vitest'
import {
  ALL_PAGE_SIZE_OPTION,
  DEFAULT_PAGE_SIZE_OPTIONS,
  pageSizeOptionKey,
  resolvePageSize,
} from './pagination-options'

describe('pageSizeOptionKey', () => {
  it('maps numeric choices and the all choice to stable option keys', () => {
    expect(pageSizeOptionKey(10)).toBe('10')
    expect(pageSizeOptionKey(25.5)).toBe('25.5')
    expect(pageSizeOptionKey(ALL_PAGE_SIZE_OPTION)).toBe('all')
  })
})

describe('resolvePageSize', () => {
  it('truncates positive numeric sizes and floors invalid ones at one', () => {
    expect(resolvePageSize(10, 200)).toBe(10)
    expect(resolvePageSize(10.9, 200)).toBe(10)
    expect(resolvePageSize(1, 200)).toBe(1)
    expect(resolvePageSize(0, 200)).toBe(1)
    expect(resolvePageSize(-5, 200)).toBe(1)
    expect(resolvePageSize(0.5, 200)).toBe(1)
    expect(resolvePageSize(Number.NaN, 200)).toBe(1)
    expect(resolvePageSize(Number.POSITIVE_INFINITY, 200)).toBe(1)
  })

  it('resolves all to the full finite row count with a floor of one', () => {
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, 200)).toBe(200)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, 1)).toBe(1)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, 0)).toBe(1)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, -4)).toBe(1)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, 12.8)).toBe(12)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, Number.NaN)).toBe(1)
    expect(resolvePageSize(ALL_PAGE_SIZE_OPTION, Number.POSITIVE_INFINITY)).toBe(1)
  })

  it('keeps all as the final default page-size choice', () => {
    expect(DEFAULT_PAGE_SIZE_OPTIONS).toEqual([10, 20, 50, 100, 'all'])
  })
})
