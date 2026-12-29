import { describe, expect, it } from 'vitest'
import type { DataTableColumn } from './DataTable.svelte'
import {
  applyColumnFilters,
  canonicalDate,
  canonicalDateTime,
  cloneColumnFilterValue,
  collectFilterOptions,
  columnFilterDate,
  columnFilterDateTime,
  columnFilterHasOptions,
  columnFilterMode,
  columnFilterNumber,
  columnFilterText,
  defaultColumnFilter,
  filterOptionLabel,
  filterOptionLabels,
  filterOptionValue,
  filterOptionValues,
  isColumnFilterActive,
  isDateRangeFilter,
  isDateTimeRangeFilter,
  isNumberRangeFilter,
  matchesColumnFilter,
  type ColumnFilterValue,
  type ColumnFilters,
} from './table-column-filters'

interface Row {
  id: number
  name: string | null
  status: string
  amount: number
  updated: string
  created: string
}

const ROWS: Row[] = [
  { id: 1, name: 'alpha', status: 'Active', amount: 10, updated: '2026-01-10', created: '2026-01-10T08:30:00' },
  { id: 2, name: 'beta', status: 'Paused', amount: 200, updated: '2026-02-15', created: '2026-02-15T14:45:00' },
  { id: 3, name: null, status: 'Active', amount: 30, updated: '2026-03-20', created: '2026-03-20T00:00:00' },
  { id: 4, name: 'item2', status: 'Draft', amount: 40, updated: '2026-01-25', created: '2026-01-25T23:59:59' },
  { id: 5, name: 'item10', status: 'Draft', amount: 50, updated: '2026-02-05', created: '2026-02-05T12:00:00' },
]

const COLUMNS: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name', filterable: true },
  { key: 'status', header: 'Status', filterable: true },
  { key: 'amount', header: 'Amount', filterable: true },
]

function keys(rows: Row[]): number[] {
  return rows.map(row => row.id)
}

function filters(value: ColumnFilters): ColumnFilters {
  return value
}

describe('columnFilterText', () => {
  it('reads the row property under the key', () => {
    expect(columnFilterText(COLUMNS[0], ROWS[0])).toBe('alpha')
    expect(columnFilterText(COLUMNS[2], ROWS[1])).toBe('200')
  })

  it('reads an empty string for a missing value', () => {
    expect(columnFilterText(COLUMNS[0], ROWS[2])).toBe('')
  })

  it('prefers the searchValue accessor over the row property', () => {
    const computed: DataTableColumn<Row> = {
      key: 'status',
      header: 'Status',
      searchValue: row => `${row.status} ${row.id}`,
    }
    expect(columnFilterText(computed, ROWS[0])).toBe('Active 1')
  })
})

describe('matchesColumnFilter', () => {
  it('matches everything for a blank or missing query', () => {
    expect(matchesColumnFilter(COLUMNS[0], ROWS[0], '')).toBe(true)
    expect(matchesColumnFilter(COLUMNS[0], ROWS[0], '   ')).toBe(true)
    expect(matchesColumnFilter(COLUMNS[0], ROWS[0], undefined)).toBe(true)
  })

  it('matches case-insensitively on a substring', () => {
    expect(matchesColumnFilter(COLUMNS[0], ROWS[0], 'ALP')).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[0], 'act')).toBe(true)
    expect(matchesColumnFilter(COLUMNS[0], ROWS[0], 'beta')).toBe(false)
  })

  it('treats a missing cell as no match', () => {
    expect(matchesColumnFilter(COLUMNS[0], ROWS[2], 'alpha')).toBe(false)
  })

  it('matches a multi-value filter by exact value, case-insensitively', () => {
    expect(matchesColumnFilter(COLUMNS[1], ROWS[0], ['ACTIVE'])).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[3], ['Active', 'Draft'])).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[1], ['Active', 'Draft'])).toBe(false)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[0], ['Act'])).toBe(false)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[0], [])).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], ROWS[0], ['  '])).toBe(true)
  })

  it('trims cell text when matching a multi-value filter', () => {
    const spacedRow: Row = { ...ROWS[0]!, status: ' Active ' }
    expect(matchesColumnFilter(COLUMNS[1], spacedRow, ['Active'])).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], spacedRow, ['  ACTIVE  '])).toBe(true)
    expect(matchesColumnFilter(COLUMNS[1], spacedRow, ['Draft'])).toBe(false)
  })
})

describe('isColumnFilterActive', () => {
  it('ignores blank text and blank-only arrays', () => {
    expect(isColumnFilterActive(undefined)).toBe(false)
    expect(isColumnFilterActive('')).toBe(false)
    expect(isColumnFilterActive('   ')).toBe(false)
    expect(isColumnFilterActive([])).toBe(false)
    expect(isColumnFilterActive(['', '  '])).toBe(false)
    expect(isColumnFilterActive('Active')).toBe(true)
    expect(isColumnFilterActive(['Active'])).toBe(true)
  })

  it('treats a range as active when either finite bound is set', () => {
    expect(isColumnFilterActive({})).toBe(false)
    expect(isColumnFilterActive({ min: Number.NaN })).toBe(false)
    expect(isColumnFilterActive({ min: 0 })).toBe(true)
    expect(isColumnFilterActive({ max: -5 })).toBe(true)
    expect(isColumnFilterActive({ min: 10, max: 20 })).toBe(true)
    expect(isColumnFilterActive({ from: '2026-01-01' })).toBe(true)
    expect(isColumnFilterActive({ to: '2026-02-01' })).toBe(true)
    expect(isColumnFilterActive({ from: '   ' })).toBe(false)
    expect(isColumnFilterActive({ from: '2026-01-01', to: '2026-02-01' })).toBe(true)
  })
})

describe('columnFilterMode and range guards', () => {
  it('derives the column mode with range precedence over multi-value', () => {
    expect(columnFilterMode({})).toBe('text')
    expect(columnFilterMode({ filterMultiple: true })).toBe('multiple')
    expect(columnFilterMode({ filterRange: true })).toBe('number')
    expect(columnFilterMode({ filterDateRange: true })).toBe('date')
    expect(columnFilterMode({ filterDateTimeRange: true })).toBe('datetime')
    expect(columnFilterMode({ filterMultiple: true, filterRange: true })).toBe('number')
    expect(columnFilterMode({ filterRange: true, filterDateRange: true })).toBe('date')
    expect(columnFilterMode({ filterDateRange: true, filterDateTimeRange: true })).toBe('datetime')
  })

  it('derives option-list eligibility from the shared filter mode', () => {
    expect(columnFilterHasOptions({})).toBe(true)
    expect(columnFilterHasOptions({ filterMultiple: true })).toBe(true)
    expect(columnFilterHasOptions({ filterRange: true })).toBe(false)
    expect(columnFilterHasOptions({ filterDateRange: true })).toBe(false)
    expect(columnFilterHasOptions({ filterDateTimeRange: true })).toBe(false)
    expect(columnFilterHasOptions({ filterMultiple: true, filterRange: true })).toBe(false)
    expect(columnFilterHasOptions({ filterMultiple: true, filterDateRange: true })).toBe(false)
    expect(columnFilterHasOptions({ filterMultiple: true, filterDateTimeRange: true })).toBe(false)
  })

  it('checks each range guard against its own key set and value types', () => {
    expect(isNumberRangeFilter({ min: 1, max: 2 })).toBe(true)
    expect(isNumberRangeFilter({})).toBe(true)
    expect(isNumberRangeFilter({ from: '2026-01-01' })).toBe(false)
    expect(isNumberRangeFilter({ min: 1, low: 2 } as unknown as ColumnFilterValue)).toBe(false)
    expect(isNumberRangeFilter({ min: '1' } as unknown as ColumnFilterValue)).toBe(false)
    expect(isNumberRangeFilter({ min: Number.NaN })).toBe(false)

    expect(isDateRangeFilter({ from: '2026-01-01', to: '2026-02-01' })).toBe(true)
    expect(isDateRangeFilter({})).toBe(true)
    expect(isDateRangeFilter({ min: 1 })).toBe(false)
    expect(isDateRangeFilter({ from: '2026-01-01', since: '2026-01-01' } as unknown as ColumnFilterValue)).toBe(false)
    expect(isDateRangeFilter({ from: 20260101 } as unknown as ColumnFilterValue)).toBe(false)

    expect(isDateTimeRangeFilter({ from: '2026-01-01T00:00:00' })).toBe(true)
    expect(isDateTimeRangeFilter({})).toBe(true)
    expect(isDateTimeRangeFilter({ max: 1 })).toBe(false)
    expect(
      isDateTimeRangeFilter({ to: '2026-01-01T00:00:00', until: 'x' } as unknown as ColumnFilterValue),
    ).toBe(false)
  })

  it('rejects non-plain objects as range filters', () => {
    for (const value of [new Date(), /x/, new Map()]) {
      const cast = value as unknown as ColumnFilterValue
      expect(isNumberRangeFilter(cast)).toBe(false)
      expect(isDateRangeFilter(cast)).toBe(false)
      expect(isDateTimeRangeFilter(cast)).toBe(false)
    }
    const nullProto = Object.assign(Object.create(null), { min: 1, max: 2 })
    expect(isNumberRangeFilter(nullProto)).toBe(true)
  })

  it('clones plain range objects independently of the range guard', () => {
    const dateRange = { from: '2026-01-01', to: '2026-02-01' }
    const cloned = cloneColumnFilterValue(dateRange)
    expect(cloned).toEqual(dateRange)
    expect(cloned).not.toBe(dateRange)
  })
})

describe('number-range filters', () => {
  const RANGE_COLUMNS = [
    { key: 'name', header: 'Name', filterable: true },
    {
      key: 'amount',
      header: 'Amount',
      filterable: true,
      filterRange: true,
      filterNumber: (row: Row) => row.amount,
    },
  ]

  it('detects the range shape and defaults each filter mode to blank', () => {
    expect(isNumberRangeFilter({ min: 1 })).toBe(true)
    expect(isNumberRangeFilter({})).toBe(true)
    expect(isNumberRangeFilter([])).toBe(false)
    expect(isNumberRangeFilter('x')).toBe(false)
    expect(isNumberRangeFilter(undefined)).toBe(false)
    expect(defaultColumnFilter({ filterRange: true })).toEqual({})
    expect(defaultColumnFilter({ filterMultiple: true })).toEqual([])
    expect(defaultColumnFilter({})).toBe('')
    expect(defaultColumnFilter({ filterRange: true, filterMultiple: true })).toEqual({})
  })

  it('clones mutable filter values without sharing references', () => {
    const list = ['a']
    const range = { min: 1, max: 2 }
    const clonedList = cloneColumnFilterValue(list)
    const clonedRange = cloneColumnFilterValue(range)
    expect(clonedList).toEqual(list)
    expect(clonedList).not.toBe(list)
    expect(clonedRange).toEqual(range)
    expect(clonedRange).not.toBe(range)
    expect(cloneColumnFilterValue('text')).toBe('text')
  })

  it('reads a numeric cell from the accessor or parses its text', () => {
    expect(columnFilterNumber(RANGE_COLUMNS[1]!, ROWS[2]!)).toBe(30)
    expect(columnFilterNumber(COLUMNS[2]!, ROWS[2]!)).toBe(30)
    expect(columnFilterNumber(COLUMNS[0]!, ROWS[0]!)).toBeUndefined()
    const missing: DataTableColumn<Row> = {
      key: 'amount',
      header: 'Amount',
      filterNumber: () => null,
    }
    expect(columnFilterNumber(missing, ROWS[0]!)).toBeUndefined()
    const nonFinite: DataTableColumn<Row> = {
      key: 'amount',
      header: 'Amount',
      filterNumber: () => Number.NaN,
    }
    expect(columnFilterNumber(nonFinite, ROWS[0]!)).toBeUndefined()
  })

  it('matches range bounds inclusively, with either end open', () => {
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[0]!, { min: 10, max: 50 })).toBe(true)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[1]!, { min: 10, max: 50 })).toBe(false)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[1]!, { min: 200 })).toBe(true)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[0]!, { max: 10 })).toBe(true)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[0]!, { min: 11 })).toBe(false)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[0]!, {})).toBe(true)
    expect(matchesColumnFilter(COLUMNS[2]!, ROWS[0]!, { min: Number.NaN })).toBe(true)
  })

  it('never matches a missing numeric cell for an active range', () => {
    const missingColumn: DataTableColumn<Row> = {
      key: 'amount',
      header: 'Amount',
      filterable: true,
      filterRange: true,
      filterNumber: () => null,
    }
    expect(matchesColumnFilter(missingColumn, ROWS[0]!, { min: 0 })).toBe(false)
    expect(keys(applyColumnFilters(ROWS, [missingColumn], { amount: { min: 0 } }))).toEqual([])

    // Without an accessor, a blank/missing cell must not parse as zero.
    const textColumn: DataTableColumn<Row> = { key: 'status', header: 'Status' }
    expect(matchesColumnFilter(textColumn, ROWS[0]!, { min: 0 })).toBe(false)
    const blankRow = { ...ROWS[0]!, amount: '' as unknown as number }
    const blankColumn: DataTableColumn<Row> = { key: 'amount', header: 'Amount' }
    expect(matchesColumnFilter(blankColumn, blankRow, { min: 0 })).toBe(false)
    expect(matchesColumnFilter(blankColumn, blankRow, { max: 10 })).toBe(false)
  })

  it('ANDs a range filter with other columns', () => {
    expect(
      keys(
        applyColumnFilters(ROWS, RANGE_COLUMNS, {
          amount: { min: 20, max: 50 },
          name: 'item',
        }),
      ),
    ).toEqual([4, 5])
  })
})

describe('canonicalDate', () => {
  it('accepts strict calendar-valid ISO days and rejects malformed ones', () => {
    expect(canonicalDate('2026-01-10')).toBe('2026-01-10')
    expect(canonicalDate('2026-02-29')).toBeUndefined()
    expect(canonicalDate('2024-02-29')).toBe('2024-02-29')
    expect(canonicalDate('2026-02-30')).toBeUndefined()
    expect(canonicalDate('2026-2-1')).toBeUndefined()
    expect(canonicalDate('TBD')).toBeUndefined()
    expect(canonicalDate('2026-01-10junk')).toBeUndefined()
    expect(canonicalDate('2026-01-10T08:30:00')).toBeUndefined()
    expect(canonicalDate('')).toBeUndefined()
    expect(canonicalDate(null)).toBeUndefined()
  })

  it('validates four-digit years 0000-0099 without mapping them to 19xx', () => {
    expect(canonicalDate('0000-02-29')).toBe('0000-02-29')
    expect(canonicalDate('0099-01-01')).toBe('0099-01-01')
    expect(canonicalDate('0099-02-29')).toBeUndefined()
    expect(canonicalDate('0099-12-31')).toBe('0099-12-31')
    expect(canonicalDate('0100-02-29')).toBeUndefined()
    expect(canonicalDateTime('0000-01-01T00:00:00')).toBe('0000-01-01T00:00:00')
    expect(canonicalDateTime('0099-12-31T23:59:59')).toBe('0099-12-31T23:59:59')
    expect(canonicalDateTime('0099-02-30T00:00:00')).toBeUndefined()
  })
})

describe('date-range filters', () => {
  const DATE_COLUMNS: DataTableColumn<Row>[] = [
    { key: 'name', header: 'Name', filterable: true },
    {
      key: 'updated',
      header: 'Updated',
      filterable: true,
      filterDateRange: true,
    },
  ]

  it('detects the date-range shape and defaults it to blank', () => {
    expect(isDateRangeFilter({ from: '2026-01-01' })).toBe(true)
    expect(isDateRangeFilter({})).toBe(true)
    expect(isDateRangeFilter([])).toBe(false)
    expect(isDateRangeFilter('2026-01-01')).toBe(false)
    expect(defaultColumnFilter({ filterDateRange: true })).toEqual({})
    expect(defaultColumnFilter({ filterDateRange: true, filterMultiple: true })).toEqual({})
    expect(defaultColumnFilter({ filterDateTimeRange: true })).toEqual({})
    expect(defaultColumnFilter({ filterDateTimeRange: true, filterMultiple: true })).toEqual({})
  })

  it('clones date-range objects without sharing references', () => {
    const range = { from: '2026-01-01', to: '2026-02-01' }
    const cloned = cloneColumnFilterValue(range)
    expect(cloned).toEqual(range)
    expect(cloned).not.toBe(range)
  })

  it('reads an ISO day from the accessor or the cell text', () => {
    expect(columnFilterDate(DATE_COLUMNS[1]!, ROWS[0]!)).toBe('2026-01-10')
    const timed: DataTableColumn<Row> = {
      key: 'updated',
      header: 'Updated',
      filterDate: row => `${row.updated}T12:30:00`,
    }
    expect(columnFilterDate(timed, ROWS[1]!)).toBe('2026-02-15')
    const missing: DataTableColumn<Row> = {
      key: 'updated',
      header: 'Updated',
      filterDate: () => undefined,
    }
    expect(columnFilterDate(missing, ROWS[0]!)).toBeUndefined()
  })

  it('matches ISO date bounds inclusively, with either end open', () => {
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[1]!, { from: '2026-02-01', to: '2026-02-28' })).toBe(true)
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[4]!, { from: '2026-02-01', to: '2026-02-28' })).toBe(true)
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[0]!, { from: '2026-02-01', to: '2026-02-28' })).toBe(false)
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[2]!, { from: '2026-02-01' })).toBe(true)
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[3]!, { to: '2026-01-31' })).toBe(true)
    expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[1]!, {})).toBe(true)
  })

  it('never matches a missing date cell for an active range', () => {
    const missing: DataTableColumn<Row> = {
      key: 'updated',
      header: 'Updated',
      filterable: true,
      filterDateRange: true,
      filterDate: () => null,
    }
    expect(matchesColumnFilter(missing, ROWS[1]!, { from: '2026-01-01' })).toBe(false)
    expect(keys(applyColumnFilters(ROWS, [missing], { updated: { from: '2026-01-01' } }))).toEqual([])
  })

  it('rejects malformed date cells instead of matching raw text', () => {
    for (const bad of ['TBD', '2026-02-30', '2026-2-1', '2026-01-10junk']) {
      const badColumn: DataTableColumn<Row> = {
        key: 'updated',
        header: 'Updated',
        filterable: true,
        filterDateRange: true,
        filterDate: () => bad,
      }
      expect(columnFilterDate(badColumn, ROWS[0]!), bad).toBeUndefined()
      expect(matchesColumnFilter(badColumn, ROWS[0]!, { from: '2026-01-01' }), bad).toBe(false)
      expect(matchesColumnFilter(badColumn, ROWS[0]!, { to: '2026-12-31' }), bad).toBe(false)
    }
  })

  it('never matches malformed active date-range bounds', () => {
    for (const bound of ['TBD', '2026-02-30', '2026-2-1', '2026-01-10junk']) {
      expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[1]!, { from: bound }), bound).toBe(false)
      expect(matchesColumnFilter(DATE_COLUMNS[1]!, ROWS[1]!, { to: bound }), bound).toBe(false)
    }
  })

  it('ANDs a date range with other columns', () => {
    expect(
      keys(
        applyColumnFilters(ROWS, DATE_COLUMNS, {
          updated: { from: '2026-02-01' },
          name: 'a',
        }),
      ),
    ).toEqual([2])
  })
})

describe('date-time-range filters', () => {
  const DATE_TIME_COLUMNS: DataTableColumn<Row>[] = [
    { key: 'name', header: 'Name', filterable: true },
    {
      key: 'created',
      header: 'Created',
      filterable: true,
      filterDateTimeRange: true,
    },
  ]

  it('detects the date-time range shape and defaults it to blank', () => {
    expect(isDateTimeRangeFilter({ from: '2026-01-01T00:00:00' })).toBe(true)
    expect(isDateTimeRangeFilter({})).toBe(true)
    expect(isDateTimeRangeFilter([])).toBe(false)
    expect(isDateTimeRangeFilter('2026-01-01')).toBe(false)
    expect(isDateTimeRangeFilter(undefined)).toBe(false)
  })

  it('normalizes date-time cells to ISO instants and rejects malformed ones', () => {
    expect(canonicalDateTime('2026-01-10T08:30:00')).toBe('2026-01-10T08:30:00')
    expect(canonicalDateTime('2026-01-10 08:30:00')).toBe('2026-01-10T08:30:00')
    expect(canonicalDateTime('2026-01-10T08:30')).toBe('2026-01-10T08:30:00')
    expect(canonicalDateTime('2026-01-10')).toBe('2026-01-10T00:00:00')
    expect(canonicalDateTime('2026-02-30T00:00:00')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T24:00:00')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:60:00')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:60')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:00xyz')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10junk')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:00.500')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:00Z')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:00+01:00')).toBeUndefined()
    expect(canonicalDateTime('2026-01-10T08:30:00-0500')).toBeUndefined()
    expect(canonicalDateTime('nope')).toBeUndefined()
    expect(canonicalDateTime('')).toBeUndefined()
    expect(canonicalDateTime(null)).toBeUndefined()
  })

  it('reads a date-time from the accessor or the cell text', () => {
    expect(columnFilterDateTime(DATE_TIME_COLUMNS[1]!, ROWS[0]!)).toBe('2026-01-10T08:30:00')
    const spaced: DataTableColumn<Row> = {
      key: 'created',
      header: 'Created',
      filterDateTime: row => row.created.replace('T', ' '),
    }
    expect(columnFilterDateTime(spaced, ROWS[1]!)).toBe('2026-02-15T14:45:00')
    const missing: DataTableColumn<Row> = {
      key: 'created',
      header: 'Created',
      filterDateTime: () => null,
    }
    expect(columnFilterDateTime(missing, ROWS[0]!)).toBeUndefined()
  })

  it('matches ISO date-time bounds inclusively, with either end open', () => {
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, {
        from: '2026-01-10T08:30:00',
        to: '2026-01-10T08:30:00',
      }),
    ).toBe(true)
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { from: '2026-01-10T08:30:01' }),
    ).toBe(false)
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { to: '2026-01-10T08:29:59' }),
    ).toBe(false)
    // A space-separated or seconds-less bound compares on the same canonical instant.
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { from: '2026-01-10 08:30' }),
    ).toBe(true)
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[1]!, { from: '2026-02-15T00:00:00' }),
    ).toBe(true)
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[1]!, { to: '2026-02-15T23:59:59' }),
    ).toBe(true)
    expect(matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[1]!, {})).toBe(true)
    // A blank or malformed value never matches an active instant bound.
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, { ...ROWS[0]!, created: '' }, { from: '2026-01-01T00:00:00' }),
    ).toBe(false)
    expect(
      matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { from: 'not-a-date' }),
    ).toBe(false)
  })

  it('rejects malformed date-time cells and active bounds', () => {
    for (const bad of ['TBD', '2026-02-30T00:00:00', '2026-01-10T08:30:00xyz', '2026-01-10T08:30:00Z']) {
      const badColumn: DataTableColumn<Row> = {
        key: 'created',
        header: 'Created',
        filterable: true,
        filterDateTimeRange: true,
        filterDateTime: () => bad,
      }
      expect(columnFilterDateTime(badColumn, ROWS[0]!), bad).toBeUndefined()
      expect(
        matchesColumnFilter(badColumn, ROWS[0]!, { from: '2026-01-01T00:00:00' }),
        bad,
      ).toBe(false)
    }
    for (const bound of ['TBD', '2026-02-30T00:00:00', '2026-01-10T08:30:00.500', '2026-01-10T08:30:00Z', '2026-01-10T08:30:00+01:00']) {
      expect(
        matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { from: bound }),
        bound,
      ).toBe(false)
      expect(
        matchesColumnFilter(DATE_TIME_COLUMNS[1]!, ROWS[0]!, { to: bound }),
        bound,
      ).toBe(false)
    }
  })

  it('ANDs a date-time range with other columns', () => {
    expect(
      keys(
        applyColumnFilters(ROWS, DATE_TIME_COLUMNS, {
          created: { from: '2026-02-01T00:00:00', to: '2026-02-28T23:59:59' },
          name: 'item',
        }),
      ),
    ).toEqual([5])
    expect(
      keys(
        applyColumnFilters(ROWS, DATE_TIME_COLUMNS, {
          created: { from: '2026-01-10T08:30:01', to: '2026-01-25T23:59:59' },
        }),
      ),
    ).toEqual([4])
  })
})

describe('applyColumnFilters', () => {
  it('returns the rows untouched when nothing is active', () => {
    expect(keys(applyColumnFilters(ROWS, COLUMNS, {}))).toEqual([1, 2, 3, 4, 5])
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ name: '  ' })))).toEqual([1, 2, 3, 4, 5])
  })

  it('ANDs every active column filter', () => {
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ name: 'a', status: 'Active' })))).toEqual([1])
  })

  it('filters numeric cells by their text', () => {
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ amount: '0' })))).toEqual([1, 2, 3, 4, 5])
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ amount: '20' })))).toEqual([2])
  })

  it('ignores a filter on a column that is not filterable', () => {
    const locked: DataTableColumn<Row>[] = [{ key: 'status', header: 'Status' }]
    expect(keys(applyColumnFilters(ROWS, locked, filters({ status: 'Active' })))).toEqual([1, 2, 3, 4, 5])
  })

  it('ORs selected values within a column and ANDs across columns', () => {
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ status: [] })))).toEqual([1, 2, 3, 4, 5])
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ status: ['active', 'Draft'] })))).toEqual([1, 3, 4, 5])
    expect(
      keys(applyColumnFilters(ROWS, COLUMNS, filters({ status: ['Active', 'Draft'], name: 'item' }))),
    ).toEqual([4, 5])
    expect(keys(applyColumnFilters(ROWS, COLUMNS, filters({ status: ['Paused'] })))).toEqual([2])
  })
})

describe('collectFilterOptions', () => {
  it('dedupes, drops blanks, and sorts with numeric collation', () => {
    expect(collectFilterOptions(ROWS, COLUMNS[1])).toEqual(['Active', 'Draft', 'Paused'])
    expect(collectFilterOptions(ROWS, COLUMNS[0])).toEqual(['alpha', 'beta', 'item2', 'item10'])
  })

  it('caps the list and reads the accessor', () => {
    const computed: DataTableColumn<Row> = {
      key: 'status',
      header: 'Status',
      searchValue: row => String(row.id),
    }
    expect(collectFilterOptions(ROWS, computed, 3)).toEqual(['1', '2', '3'])
  })

  it('resolves one canonical option value and display label for filters', () => {
    const options = [
      { value: 'us', label: 'United States' },
      { value: 'ca' },
      'mx',
    ]
    expect(filterOptionLabel(options, 'us')).toBe('United States')
    expect(filterOptionLabel(options, 'ca')).toBe('ca')
    expect(filterOptionLabel(options, 'mx')).toBe('mx')
    expect(filterOptionLabel(options, 'other')).toBe('other')
    expect(filterOptionValue(options, 'United States')).toBe('us')
    expect(filterOptionValue(options, 'ca')).toBe('ca')
    expect(filterOptionValue(options, 'mx')).toBe('mx')
    expect(filterOptionValue(options, 'typed')).toBe('typed')
    expect(filterOptionLabels(options)).toEqual(['United States', 'ca', 'mx'])
  })

  it('resolves labels and raw canonical values case-insensitively and dedupes multi values', () => {
    const options = [
      { value: 'us', label: 'United States' },
      { value: 'CA', label: 'canada' },
      'mx',
    ]
    expect(filterOptionLabel(options, 'US')).toBe('United States')
    expect(filterOptionLabel(options, 'united states')).toBe('United States')
    expect(filterOptionLabel(options, 'ca')).toBe('canada')
    expect(filterOptionLabel(options, 'CANADA')).toBe('canada')
    expect(filterOptionLabel(options, 'MX')).toBe('mx')
    expect(filterOptionValue(options, 'united states')).toBe('us')
    expect(filterOptionValue(options, 'US')).toBe('us')
    expect(filterOptionValue(options, 'CANADA')).toBe('CA')
    expect(filterOptionValue(options, 'mx')).toBe('mx')
    expect(filterOptionValues(options, ['United States', 'us', 'US', 'canada', 'CA'])).toEqual([
      'us',
      'CA',
    ])
    // Free text stays as typed when no option matches.
    expect(filterOptionValue(options, 'Other')).toBe('Other')
  })
})
