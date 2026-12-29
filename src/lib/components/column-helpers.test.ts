import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveColumnWidths } from './column-helpers'

describe('resolveColumnWidths', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('re-bases valid percentage widths to fill the row', () => {
    const [first, second] = resolveColumnWidths([
      { key: 'first', width: '30%' },
      { key: 'second', width: '30%' },
    ])
    expect(first?.widthStyle).toBe('width: 50.00%')
    expect(second?.widthStyle).toBe('width: 50.00%')
  })

  it('rejects malformed percentage widths and reports them', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const [trailing, prefix, valid] = resolveColumnWidths([
      { key: 'trailing', width: '50%foo' },
      { key: 'prefix', width: 'abc%' },
      { key: 'valid', width: '25%' },
    ])
    expect(trailing?.widthStyle).toBeUndefined()
    expect(prefix?.widthStyle).toBeUndefined()
    expect(valid?.widthStyle).toBe('width: 100.00%')
    expect(error).toHaveBeenCalledWith(expect.stringContaining('column "trailing"'), '50%foo')
    expect(error).toHaveBeenCalledWith(expect.stringContaining('column "prefix"'), 'abc%')
  })

  it('rejects malformed percentage min widths and keeps valid ones', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const [bad, valid] = resolveColumnWidths([
      { key: 'bad', minWidth: '!10%' },
      { key: 'valid', minWidth: '10%' },
    ])
    expect(bad?.minWidthStyle).toBeUndefined()
    expect(valid?.minWidthStyle).toBe('min-width: 10%')
    expect(error).toHaveBeenCalledWith(expect.stringContaining('column "bad"'), '!10%')
  })
})
