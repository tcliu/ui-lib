import type { Snippet } from 'svelte'
import type {
  DataTableColumn,
  DataTableLayout,
  TableRatioOverrides,
} from '#lib/components/DataTable.svelte'
import {
  applyColumnFilters,
  collectFilterOptions,
  columnFilterHasOptions,
  type ColumnFilterValue,
  type ColumnFilters,
} from '#lib/components/table-column-filters'
import { parseSizeValue } from '#showcase/playground/size-input.js'
import { resolvePageSize, type PageSizeValue } from '#lib/components/pagination-options.js'
import { applied, appliedFlag, staged } from '#showcase/playground/staged.js'
import { appliedRatios } from '#showcase/playground/text-input-ratios.js'
import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
import type { TriState } from '#showcase/playground/snippet-build.js'
import {
  DEFAULT_ROWS,
  parseAmount,
  TABLE_STAGE_PANE,
  TABLE_STAGE_PANE_FILL,
  TABLE_STAGE_PANE_STICKY,
  updateDemoFilter,
  type DemoRow,
} from './demo-snippet'

// Fresh copy behind a helper so the demo never mutates the shared default.
export function freshRows(): DemoRow[] {
  return DEFAULT_ROWS.map(row => ({ ...row }))
}

// Customizer playground state. Every curated option starts at the component
// default (the Value column shows it), so the cleared form applies no overrides
// and Show-code omits the defaults. Clearing a Value unsets it; Reset restores
// the defaults below.
function initialState() {
  return {
    showSearch: staged('yes' as TriState),
    showPagination: staged('' as TriState),
    layout: staged('flow'),
    selectable: staged('no' as TriState),
    dense: staged('no' as TriState),
    resizable: staged('no' as TriState),
    loading: staged('no' as TriState),
    bordered: staged('yes' as TriState),
    placeholder: staged('Search...'),
    emptyMessage: staged('No rows'),
    pageSizeText: '',
    query: staged('', true),
    page: 1,
    resetWidthsText: staged('0'),
    searchAriaLabel: staged('Search'),
    searchKeys: staged(null as string[] | null, true),
    rows: staged(freshRows() as DemoRow[], true),
    chooserLabel: staged('Choose columns'),
    chooserResetLabel: staged('Reset columns'),
    filters: staged({} as ColumnFilters, true),
    selectAllAriaLabel: staged('Select all'),
    selectionCountPosition: staged('end'),
    allSelected: staged('' as TriState),
    someSelected: staged('' as TriState),
    containerClassName: staged(''),
    tableClassName: staged('min-w-0'),
    storageKey: staged(''),
    storagePrefix: staged(''),
    variant: staged('data'),
    size: staged('md'),
    ratios: staged({} as TableRatioOverrides),
    // Bound demo state: the eye resets these to their defaults, and the
    // binding stays, so they start applied.
    sortKey: staged(null as string | null, true),
    sortDirection: staged('asc' as 'asc' | 'desc', true),
    selected: new Set<string>(),
  }
}

export type DataTablePlaygroundState = ReturnType<typeof initialState>

export interface DataTableCellSnippets {
  idCell: Snippet<[DemoRow]>
  nameCell: Snippet<[DemoRow]>
  statusCell: Snippet<[DemoRow]>
  ownerCell: Snippet<[DemoRow]>
  regionCell: Snippet<[DemoRow]>
  dueCell: Snippet<[DemoRow]>
  updatedCell: Snippet<[DemoRow]>
  amountCell: Snippet<[DemoRow]>
  notesCell: Snippet<[DemoRow]>
}

export function useDataTablePlayground(cells: DataTableCellSnippets) {
  let hidden = $state(new Set<string>())
  let pg = $state(initialState())
  const history = usePlaygroundHistory({
    read: () => ({ ...pg, hidden }),
    write: next => {
      const { hidden: nextHidden, ...nextPg } = next as { hidden: Set<string> } & typeof pg
      pg = nextPg
      hidden = nextHidden
    },
  })
  // Eye toggles for the dialog rows below: `rows` is required content, so its
  // eye resets to the defaults; `searchKeys` is optional, so its eye omits
  // while off (the committed list stays in the dialog).
  // The sort-direction eye resets the bindable to its default instead of
  // omitting: the seed always binds `pgSortDirection`, so off-state data
  // equals the default and nothing visibly changes.
  // Demo rows edit through the rows dialog as JSON; the cleared form restores
  // the default set.
  const demoPageSize = $derived.by<PageSizeValue>(() => {
    if (pg.pageSizeText === 'all') return 'all'
    const parsed = Number.parseInt(pg.pageSizeText, 10)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 20
  })
  // The pagination row's trailing count suffix. The `pagination` object prop is
  // read-only, so the suffix is fixed demo data rather than a Value cell.
  const TRAILING_SUFFIX = 'rows'

  const showSearch = $derived(appliedFlag(pg.showSearch))
  const showPagination = $derived(appliedFlag(pg.showPagination))
  const layout = $derived((applied(pg.layout) || 'flow') as DataTableLayout)
  const selectable = $derived(appliedFlag(pg.selectable))
  const dense = $derived(appliedFlag(pg.dense))
  const resizable = $derived(appliedFlag(pg.resizable))
  const loading = $derived(appliedFlag(pg.loading))
  const bordered = $derived(appliedFlag(pg.bordered))
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoVariant = $derived((applied(pg.variant) || undefined) as 'data' | 'docs' | undefined)
  const demoRatios = $derived(appliedRatios(pg.ratios))
  const stagePaneClass = $derived(
    layout === 'fill'
      ? TABLE_STAGE_PANE_FILL
      : layout === 'sticky'
        ? TABLE_STAGE_PANE_STICKY
        : TABLE_STAGE_PANE,
  )

  function matches(row: DemoRow, text: string): boolean {
    const needle = text.trim().toLowerCase()
    if (needle === '') {
      return true
    }
    // A caller-set `searchKeys` overrides the derived searchable set, so the
    // Value cell drives the demo; hidden columns stay searchable because the
    // chooser only hides their display.
    const keys = applied(pg.searchKeys)
    const searchColumns = keys
      ? columns.filter(column => keys.includes(column.key))
      : columns.filter(column => column.searchable)
    return searchColumns.some(column => {
      const value = column.searchValue ? column.searchValue(row) : (row as unknown as Record<string, unknown>)[column.key]
      return String(value ?? '')
        .toLowerCase()
        .includes(needle)
    })
  }

  function sortValueOf(column: DataTableColumn<DemoRow>, row: DemoRow): unknown {
    return column.sortValue ? column.sortValue(row) : (row as unknown as Record<string, unknown>)[column.key]
  }

  function compareSortValues(left: unknown, right: unknown, direction: 'asc' | 'desc'): number {
    // A missing value sorts last in either direction, matching the managed model.
    const leftMissing = left === null || left === undefined
    const rightMissing = right === null || right === undefined
    if (leftMissing || rightMissing) {
      return leftMissing === rightMissing ? 0 : leftMissing ? 1 : -1
    }
    const sign = direction === 'desc' ? -1 : 1
    if (typeof left === 'number' && typeof right === 'number') {
      return sign * (left - right)
    }
    return sign * String(left).localeCompare(String(right), undefined, { numeric: true })
  }

  function visibleRows(
    all: DemoRow[],
    text: string,
    filters: ColumnFilters,
    key: string | null,
    direction: 'asc' | 'desc',
    page: number,
    size: PageSizeValue,
  ): DemoRow[] {
    const searched = all.filter(row => matches(row, text))
    // Hidden columns are not rendered by the table, so their filters must not
    // narrow the demo rows either (the table counts only visible filters).
    const filtered = applyColumnFilters(searched, visibleColumns, filters)
    const sortColumn = key === null ? undefined : columns.find(column => column.key === key)
    const sorted = sortColumn
      ? [...filtered].sort((a, b) =>
          compareSortValues(sortValueOf(sortColumn, a), sortValueOf(sortColumn, b), direction),
        )
      : filtered
    const effectiveSize = resolvePageSize(size, sorted.length)
    return sorted.slice((page - 1) * effectiveSize, page * effectiveSize)
  }

  function visibleTotal(all: DemoRow[], text: string, filters: ColumnFilters): number {
    return applyColumnFilters(
      all.filter(row => matches(row, text)),
      visibleColumns,
      filters,
    ).length
  }

  function toggleSelection(set: Set<string>, id: string, checked: boolean): Set<string> {
    const next = new Set(set)
    if (checked) {
      next.add(id)
    } else {
      next.delete(id)
    }
    return next
  }

  function toggleAllSelected(set: Set<string>, ids: string[]): Set<string> {
    return set.size === ids.length && ids.length > 0 ? new Set<string>() : new Set(ids)
  }

  function toggleColumn(set: Set<string>, id: string, checked: boolean): Set<string> {
    const next = new Set(set)
    if (checked) {
      next.delete(id)
    } else {
      next.add(id)
    }
    return next
  }

  // Fresh empty set behind a helper: assigning `new Set()` inline makes the
  // snippet compiler emit a legacy `init()` call, which throws when the
  // playground mounts the snippet at the root.
  function clearedColumns(): Set<string> {
    return new Set<string>()
  }

  // The column min-widths total more than the stage, so the demo scrolls
  // horizontally out of the box — the condition the pinned columns hold against.
  // Filter options derive from the full demo rows so a multi-value panel keeps
  // every choice while the visible page narrows.
  const baseColumns: DataTableColumn<DemoRow>[] = [
    { key: 'id', header: 'ID', sortable: true, minWidth: '5rem', sticky: 'left', cell: cells.idCell },
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      searchable: true,
      filterable: true,
      minWidth: '10rem',
      cell: cells.nameCell,
    },
    {
      key: 'status',
      header: 'Status',
      searchable: true,
      filterable: true,
      filterMultiple: true,
      minWidth: '8rem',
      cell: cells.statusCell,
    },
    {
      key: 'owner',
      header: 'Owner',
      sortable: true,
      searchable: true,
      filterable: true,
      minWidth: '10rem',
      cell: cells.ownerCell,
    },
    {
      key: 'region',
      header: 'Region',
      searchable: true,
      filterable: true,
      filterMultiple: true,
      minWidth: '8rem',
      cell: cells.regionCell,
    },
    {
      key: 'due',
      header: 'Due',
      sortable: true,
      filterable: true,
      filterDateRange: true,
      minWidth: '11rem',
      cell: cells.dueCell,
    },
    {
      key: 'updated',
      header: 'Updated',
      sortable: true,
      filterable: true,
      filterDateTimeRange: true,
      minWidth: '13rem',
      cell: cells.updatedCell,
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      num: true,
      cellClass: 'text-right',
      sortValue: row => parseAmount(row.amount),
      filterable: true,
      filterRange: true,
      filterNumber: row => parseAmount(row.amount),
      minWidth: '7rem',
      cell: cells.amountCell,
    },
    {
      key: 'notes',
      header: 'Notes',
      filterable: true,
      filterOptions: [],
      minWidth: '18rem',
      sticky: 'right',
      cell: cells.notesCell,
    },
  ]
  const columns = $derived<DataTableColumn<DemoRow>[]>(
    baseColumns.map(column =>
      column.filterable && columnFilterHasOptions(column) && column.filterOptions === undefined
        ? { ...column, filterOptions: collectFilterOptions(pg.rows.value, column) }
        : column,
    ),
  )

  // Snippet-facing scope helpers. The generated Show-code source destructures
  // these from `scope`, so it reads as a clean prop list instead of inline glue
  // over the demo's local state; the live demo binds the same helpers, keeping
  // snippet and demo in lockstep.
  const visibleColumns = $derived(columns.filter(column => !hidden.has(column.key)))
  const chooserEntries = $derived(
    columns.map(column => ({
      key: column.key,
      header: column.header,
      checked: !hidden.has(column.key),
    })),
  )
  const pageRows = $derived(
    visibleRows(
      pg.rows.value,
      pg.query.value,
      pg.filters.value,
      pg.sortKey.value,
      pg.sortDirection.value,
      pg.page,
      demoPageSize,
    ),
  )
  const rowTotal = $derived(visibleTotal(pg.rows.value, pg.query.value, pg.filters.value))
  const allRowsSelected = $derived(pg.selected.size > 0 && pg.selected.size === pg.rows.value.length)
  const someRowsSelected = $derived(pg.selected.size > 0 && pg.selected.size < pg.rows.value.length)
  const demoResetWidths = $derived.by(() => {
    const value = applied(pg.resetWidthsText)
    if (value === undefined) return undefined
    const parsed = Number.parseInt(value, 10)
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0
  })

  function handleSearchInput() {
    pg.page = 1
  }
  function handleFilter(key: string, value: ColumnFilterValue) {
    pg.filters.value = updateDemoFilter(pg.filters.value, key, value)
    pg.page = 1
  }
  function handleToggleColumn(key: string, checked: boolean) {
    hidden = toggleColumn(hidden, key, checked)
  }
  function handleResetColumns() {
    hidden = clearedColumns()
  }
  function handlePageChange(page: number) {
    pg.page = page
  }
  function handlePageSizeChange(size: PageSizeValue) {
    pg.pageSizeText = size === 'all' ? 'all' : String(size)
    pg.page = 1
  }
  function handleToggleSelection(id: string, checked: boolean) {
    pg.selected = toggleSelection(pg.selected, id, checked)
  }
  function handleToggleAll() {
    pg.selected = toggleAllSelected(
      pg.selected,
      pg.rows.value.map(row => row.id),
    )
  }
  function setHidden(next: Set<string>) {
    hidden = next
  }

  return {
    get pg() {
      return pg
    },
    get hidden() {
      return hidden
    },
    get history() {
      return history
    },
    get demoPageSize() {
      return demoPageSize
    },
    get showSearch() {
      return showSearch
    },
    get showPagination() {
      return showPagination
    },
    get layout() {
      return layout
    },
    get selectable() {
      return selectable
    },
    get dense() {
      return dense
    },
    get resizable() {
      return resizable
    },
    get loading() {
      return loading
    },
    get bordered() {
      return bordered
    },
    get demoSize() {
      return demoSize
    },
    get demoVariant() {
      return demoVariant
    },
    get demoRatios() {
      return demoRatios
    },
    get stagePaneClass() {
      return stagePaneClass
    },
    get columns() {
      return columns
    },
    get visibleColumns() {
      return visibleColumns
    },
    get chooserEntries() {
      return chooserEntries
    },
    get pageRows() {
      return pageRows
    },
    get rowTotal() {
      return rowTotal
    },
    get allRowsSelected() {
      return allRowsSelected
    },
    get someRowsSelected() {
      return someRowsSelected
    },
    get demoResetWidths() {
      return demoResetWidths
    },
    trailingSuffix: TRAILING_SUFFIX,
    setHidden,
    visibleRows,
    visibleTotal,
    toggleSelection,
    toggleAllSelected,
    handleSearchInput,
    handleFilter,
    handleToggleColumn,
    handleResetColumns,
    handlePageChange,
    handlePageSizeChange,
    handleToggleSelection,
    handleToggleAll,
  }
}
