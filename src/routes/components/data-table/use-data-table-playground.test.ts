import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './use-data-table-playground.harness.svelte'
import type { useDataTablePlayground } from './use-data-table-playground.svelte'
import { DEFAULT_ROWS } from './demo-snippet'

type Playground = ReturnType<typeof useDataTablePlayground>

let target: HTMLDivElement
let playground: Playground
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
  instance = mount(Harness, {
    target,
    props: { ready: value => (playground = value) },
  })
  flushSync()
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

describe('useDataTablePlayground', () => {
  it('starts with the default rows, columns, and first page', () => {
    expect(playground.rowTotal).toBe(DEFAULT_ROWS.length)
    expect(playground.pageRows).toHaveLength(20)
    expect(playground.visibleColumns).toHaveLength(9)
    expect(playground.chooserEntries.every(entry => entry.checked)).toBe(true)
  })

  it('sorts by ID numerically in both directions', () => {
    const ids = DEFAULT_ROWS.map(row => row.id)
    playground.pg.sortKey.value = 'id'
    playground.pg.sortDirection.value = 'asc'
    flushSync()
    expect(playground.pageRows.map(row => row.id)).toEqual(
      [...ids].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 20),
    )
    playground.pg.sortDirection.value = 'desc'
    flushSync()
    expect(playground.pageRows.map(row => row.id)).toEqual(
      [...ids].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).slice(0, 20),
    )
  })

  it('filters Notes by free-text substring without derived options', () => {
    const notes = playground.visibleColumns.find(column => column.key === 'notes')
    expect(notes?.filterable).toBe(true)
    expect(notes?.filterOptions).toEqual([])
    playground.handleFilter('notes', 'ledger')
    flushSync()
    const expected = DEFAULT_ROWS.filter(row => row.notes.toLowerCase().includes('ledger'))
    expect(playground.rowTotal).toBe(expected.length)
    expect(playground.pageRows.map(row => row.notes)).toEqual(expected.map(row => row.notes))
  })

  it('resets the page on search and filter edits and narrows the rows', () => {
    playground.pg.page = 3
    playground.handleSearchInput()
    expect(playground.pg.page).toBe(1)

    playground.pg.query.value = 'Catalog'
    flushSync()
    expect(playground.rowTotal).toBe(1)
    expect(playground.pageRows.map(row => row.name)).toEqual(['Catalog'])

    playground.pg.query.value = ''
    playground.pg.page = 2
    playground.handleFilter('status', ['Draft'])
    flushSync()
    expect(playground.pg.page).toBe(1)
    expect(playground.pg.filters.value).toEqual({ status: ['Draft'] })
    expect(playground.rowTotal).toBe(DEFAULT_ROWS.filter(row => row.status === 'Draft').length)
  })

  it('toggles row selection and derives the all/some states', () => {
    const ids = DEFAULT_ROWS.map(row => row.id)
    playground.handleToggleAll()
    flushSync()
    expect(playground.pg.selected.size).toBe(ids.length)
    expect(playground.allRowsSelected).toBe(true)
    expect(playground.someRowsSelected).toBe(false)

    playground.handleToggleSelection(ids[0]!, false)
    flushSync()
    expect(playground.pg.selected.has(ids[0]!)).toBe(false)
    expect(playground.allRowsSelected).toBe(false)
    expect(playground.someRowsSelected).toBe(true)

    // With one row deselected, select-all reselects every row; a second
    // select-all from the full set clears the selection.
    playground.handleToggleAll()
    flushSync()
    expect(playground.pg.selected.size).toBe(ids.length)
    playground.handleToggleAll()
    flushSync()
    expect(playground.pg.selected.size).toBe(0)
  })

  it('hides and restores columns through the chooser handlers', () => {
    playground.handleToggleColumn('status', false)
    flushSync()
    expect(playground.visibleColumns.map(column => column.key)).not.toContain('status')
    expect(
      playground.chooserEntries.find(entry => entry.key === 'status')?.checked,
    ).toBe(false)

    playground.handleResetColumns()
    flushSync()
    expect(playground.visibleColumns).toHaveLength(9)
    expect(playground.chooserEntries.every(entry => entry.checked)).toBe(true)
  })

  it('changes page size through the pagination handler', () => {
    playground.handlePageChange(2)
    playground.handlePageSizeChange('all')
    flushSync()
    expect(playground.pg.page).toBe(1)
    expect(playground.demoPageSize).toBe('all')
    expect(playground.pageRows).toHaveLength(DEFAULT_ROWS.length)
  })
})
