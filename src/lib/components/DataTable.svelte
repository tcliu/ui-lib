<script module lang="ts">
  // Cell and chrome metrics for the regular table, calibrated at `md`: 14px
  // cells, 12/8px padding, 12px meta text, a 40px selector column, the header
  // and toolbar gaps, and the 6px resize rail. The cell line box follows the
  // font at 10/7 leading, so a font override carries the row height instead of
  // leaving a fixed line behind.
  export const TABLE_RATIOS = {
    font: 0.875,
    padX: 0.75,
    padY: 0.5,
    metaFont: 0.75,
    selectCol: 2.5,
    minCol: 3.75,
    shellGap: 0.5,
    toolbarMinH: 2,
    toolbarGap: 0.375,
    filterGap: 0.5,
    emptyPadY: 2.5,
    headerGap: 0.5,
    headerControlGap: 0.25,
    headerPadX: 0.25,
    sortGap: 0.25,
    sortRadius: 0.25,
    resizeW: 0.375,
  }
  export type TableRatios = typeof TABLE_RATIOS
  export type TableRatioOverrides = Partial<TableRatios>
  export type DataTableLayout = 'flow' | 'sticky' | 'fill'
  const TABLE_LEADING = 10 / 7
  export function resolveTableRatios(ratios?: TableRatioOverrides) {
    const base = { ...TABLE_RATIOS, ...ratios }
    // The pager band tracks the shell gap so the seam stays one spacing step.
    return { ...base, pagerGap: base.shellGap, line: base.font * TABLE_LEADING }
  }
</script>

<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import Checkbox from './Checkbox.svelte'
  import ColumnChooser, { type ChooserColumn } from './ColumnChooser.svelte'
  import Pagination from './Pagination.svelte'
  import type { PaginationLabels } from './pagination-labels'
  import { resolvePageSize, type PageSizeOption, type PageSizeValue } from './pagination-options'
  import SearchInput from './SearchInput.svelte'
  import Spinner from './Spinner.svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import CaretDownIcon from '#lib/icons/CaretDownIcon.svelte'
  import CaretUpIcon from '#lib/icons/CaretUpIcon.svelte'
  import Button from './Button.svelte'
  import ColumnFilter from './ColumnFilter.svelte'
  import ClearButton from './ClearButton.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import ExportIcon from '#lib/icons/ExportIcon.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'
  import { createTableColumns } from './use-table-columns.svelte'
  import { createTableStickyColumns } from './use-table-sticky-columns.svelte'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { createTableScrollSync } from './use-table-scroll-sync.svelte'
  import type { TableModel } from './use-table-model.svelte'
  import {
    applyColumnFilters,
    collectFilterOptions,
    columnFilterHasOptions,
    columnFilterMode,
    defaultColumnFilter,
    isColumnFilterActive,
    type ColumnFilterValue,
    type ColumnFilters,
  } from './table-column-filters'
  import { resolveColumnWidths } from '#lib/components/column-helpers.js'
  import Tooltip from './Tooltip.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'

  export type SortDirection = 'asc' | 'desc'

  export interface DataTableColumn<T> {
    key: string
    header: string
    widthClass?: string
    minWidthClass?: string
    // Marks a numeric column: right-aligns the header (via the existing
    // `thead th.num` table style) alongside right-aligned numeric cells.
    // Suppressed when `headerAlign` is set, so an explicit alignment wins.
    num?: boolean
    // Header tooltip, rendered with the positioned Tooltip component.
    headerTip?: string
    // Header text alignment; cells keep their own alignment. Rendered as an
    // inline style (runtime values must not rely on generated utilities, and
    // an inline style wins over global element rules). Unset by default so
    // existing callers are unchanged. For a sortable center header the label
    // itself is centered and the two-arrow control is pinned to the header's
    // right edge, so the (usually invisible) arrows never pull the label off
    // center and hovering reveals them without shifting it. The label row
    // keeps only a small symmetric gutter; sized columns keep headroom so a
    // long label shows an ellipsis before sliding under the arrows.
    headerAlign?: 'left' | 'center' | 'right'
    // When widthClass / minWidthClass is omitted, they are derived from these:
    // a number is pixels, a string ending in '%' is a percentage (rebased so
    // percentage columns sum to 100%), any other string must be a valid CSS
    // length (e.g. '20rem'); malformed values are ignored and reported.
    width?: string | number
    minWidth?: string | number
    // Pins the column to an edge while the table scrolls horizontally: `left`
    // or `right`. Pinned columns keep their column order and stack against that
    // edge; the selectable checkbox column pins with the left run. Multiple
    // pinned columns measure their cumulative widths.
    sticky?: 'left' | 'right'
    cellClass?: string
    cell?: Snippet<[T]>
    sortable?: boolean
    searchable?: boolean
    // Value the column is sorted by; defaults to `row[key]`. Read by the
    // managed controller (`createTableModel`), so a computed cell sorts by its
    // underlying value instead of its rendered markup.
    sortValue?: (row: T) => unknown
    // Value the search filter matches; defaults to `row[key]`. Read by the
    // managed controller, so a column whose key is not a row property (an
    // actions column, a formatted cell) can still be searchable.
    searchValue?: (row: T) => string
    // Makes the column's header carry a filter trigger. Its
    // text matches `searchValue` (else `row[key]`), case-insensitively.
    filterable?: boolean
    // Multi-value filter: the panel lists the column's values as TagInput tags
    // and matches a row when its cell equals any selected value (OR). The
    // filter value is then a `string[]` instead of free text.
    filterMultiple?: boolean
    // Numeric-range filter: the panel hosts a `NumberRange` (min/max fields and
    // dual-thumb slider) whose value is a `{ min?, max? }` object matched
    // inclusively against the column's numeric value. Wins over
    // `filterMultiple` when both are set.
    filterRange?: boolean
    // Numeric value compared by a `filterRange` filter; defaults to parsing the
    // cell text (`searchValue` when set, else the row property) as a number.
    filterNumber?: (row: T) => number | null | undefined
    // Slider domain bounds and step for a `filterRange` panel; omitted bounds
    // use NumberRange's adaptive open window (step defaults to 1).
    filterMin?: number
    filterMax?: number
    filterStep?: number
    // Date-range filter: the panel hosts a `DateRange` pair whose value
    // is a `{ from?, to? }` object of ISO `YYYY-MM-DD` days matched inclusively
    // against the column's date value. Wins over `filterRange` and
    // `filterMultiple` when set.
    filterDateRange?: boolean
    // ISO `YYYY-MM-DD` day compared by a `filterDateRange` filter; defaults to
    // the cell text (`searchValue` when set, else the row property).
    filterDate?: (row: T) => string | null | undefined
    // Date-time-range filter: the panel hosts a `DateRange` pair with
    // `time`, whose value is a `{ from?, to? }` object of ISO
    // `YYYY-MM-DDTHH:mm:ss` instants matched inclusively against the column's
    // date-time value. Wins over `filterDateRange`, `filterRange`, and
    // `filterMultiple` when set.
    filterDateTimeRange?: boolean
    // Date-time compared by a `filterDateTimeRange` filter; defaults to the
    // cell text (`searchValue` when set, else the row property), normalized to
    // ISO `YYYY-MM-DDTHH:mm:ss` (date-only reads as midnight, a space separator
    // is accepted).
    filterDateTime?: (row: T) => string | null | undefined
    // Suggestions offered by the column's filter field (or tag suggestions in
    // multi-value mode). A `{ value, label }` option displays its label while
    // matching the row by its canonical value. Absent derives them from the
    // rows the table holds (distinct non-empty values, sorted, capped).
    filterOptions?: SelectOption[]
  }

  // The built-in Export/Clear pair in the batch toolbar. `fileName` names the
  // downloaded JSON; `rows` shapes the exported payload (the selected rows
  // themselves by default).
  export interface DataTableSelectionActions<T> {
    fileName?: string
    rows?: (rows: T[]) => unknown
  }

  // Pagination footer configuration: the data plus the callbacks the footer
  // needs. `total`/`pageSize`/`currentPage`/`onPageChange` together gate the
  // footer; `onPageSizeChange` adds the page-size selector; `labels` and
  // `trailing` pass straight through to Pagination.
  export interface DataTablePagination {
    total?: number
    pageSize?: PageSizeValue
    currentPage?: number
    onPageChange?: (page: number) => void
    onPageSizeChange?: (size: PageSizeValue) => void
    // Page-size choices offered by the footer's dropdown; defaults to [10, 20, 50, 100, 'all'].
    // `'all'` adds an "All" choice showing every row on one page.
    pageSizeOptions?: PageSizeOption[]
    labels?: PaginationLabels
    trailing?: Snippet
  }

  interface Props<T> {
    // The current page's rows. Omitted in managed mode, where the model supplies
    // the page slice.
    rows?: T[]
    // Stable key per row. Omitted in managed mode, where the model owns it.
    rowId?: (row: T) => string
    columns: DataTableColumn<T>[]
    // Managed mode: a `createTableModel` controller owns the search filter, the
    // sort order, the page slice, and the selection set, and `DataTable` reads
    // them from it. The model-backed props below (`rows`, `rowId`,
    // `searchValue`, `sortKey`, `sortDirection`, `pagination`, `selectedIds`,
    // `allSelected`, `someSelected`) are then ignored.
    model?: TableModel<T>
    loading?: boolean
    emptyMessage?: string
    searchValue?: string
    searchAriaLabel?: string
    searchPlaceholder?: string
    showSearch?: boolean
    // Derived by DataTable from `columns[].searchable` and written back through
    // the binding: read it (`bind:searchKeys`) rather than pass it — any value
    // supplied is recomputed and overwritten whenever the columns change.
    searchKeys?: string[]
    onSearchInput?: (event: Event) => void
    onSearchKeydown?: (event: KeyboardEvent) => void
    // Column selector + reset icons rendered in the toolbar after the search
    // box. The chooser is omitted entirely when `chooserColumns` is undefined.
    chooserColumns?: ChooserColumn[]
    chooserLabel?: string
    chooserResetLabel?: string
    onToggleColumn?: (key: string, checked: boolean) => void
    onResetColumns?: () => void
    selectable?: boolean
    selectedIds?: Set<string>
    onToggleSelection?: (id: string, checked: boolean) => void
    onToggleAll?: () => void
    allSelected?: boolean
    someSelected?: boolean
    selectAllAriaLabel?: string
    rowSelectAriaLabel?: (row: T) => string
    // Batch toolbar row, rendered above the search box when any of its content
    // is supplied. Each snippet receives the selected rows and a
    // clear-selection callback.
    toolbar?: Snippet<[T[], () => void]>
    batchActions?: Snippet<[T[], () => void]>
    toolbarEnd?: Snippet<[T[], () => void]>
    // Where the "N selected" summary sits in the toolbar row.
    selectionCountPosition?: 'start' | 'end'
    // The built-in Export/Clear pair. On by default in managed mode (JSON of the
    // selected rows); in controlled mode it renders only when this is set, and
    // clearing then needs `onClearSelection`. `false` hides it in either mode.
    selectionActions?: false | DataTableSelectionActions<T>
    // Controlled-mode clear handler for the built-in selection actions.
    onClearSelection?: () => void
    // Pagination footer configuration. The footer renders only when the
    // object supplies `total`, `pageSize`, `currentPage`, and `onPageChange`;
    // `onPageSizeChange` is optional (without it the footer hides the
    // page-size selector). Omitted entirely for the pagination-free
    // (docs-table) mode.
    pagination?: DataTablePagination
    containerClassName?: string
    tableClassName?: string
    // Layout mode: `flow` (default) keeps the table at natural height in the
    // page flow; `sticky` pins the pagination footer to the enclosing
    // scrollport bottom with shell-gap bands; `fill` fills a bounded flex parent
    // with a fixed header band, body-only scroll, and the footer after the body
    // (or at the available bottom when rows overflow).
    layout?: DataTableLayout
    // Renders the pagination footer. Set false for short summary tables that
    // always fit one page (the dashboard breakdowns). Unset, the footer renders
    // when `pagination` supplies its data and `onPageChange`; in managed mode it
    // shows while another page exists, or while `pageSize` is `'all'` with rows
    // present (so the selector can return to a numeric size). Omitting it is the
    // pagination-free (docs-table) mode. `onPageSizeChange` is optional.
    showPagination?: boolean
    // Compact header/cell padding for summary tables embedded in a panel.
    // Applied inline so it wins over the viewer table rules.
    dense?: boolean
    // Card chrome (border, rounding, translucent backdrop) on the viewer and
    // split containers. Set false for borderless embedding (e.g. FieldTable's
    // docs tables, which sit directly on the page canvas).
    bordered?: boolean
    // Presentation variant. `data` (default) is the paged viewer with its
    // scroll container, sticky header, and row hover. `docs` is the static
    // documentation table: plain overflow wrapper, non-sticky header, no hover.
    variant?: 'data' | 'docs'
    // Per-column filters: every `filterable` column's header carries a funnel
    // trigger, opening a portalled panel with one of the four filter surfaces —
    // free-text AutoComplete (the column's values as suggestions), multi-value
    // TagInput, numeric NumberRange, or a DateRange pair (with `time` for
    // date-time bounds). Each surface's own clear resets its column; the
    // toolbar ClearButton resets every active filter through the same path.
    // `filters` holds the values keyed by column and is bindable, so a caller
    // can pre-seed or reset it.
    //
    // Ownership: a `model` owns the filter state and filters its own rows;
    // otherwise `filters` is the bindable source and `onFilter` emits each
    // change. With `onFilter` the table is a presenter (server-side filtering);
    // without it the table filters the rows it renders itself when it owns the
    // full set (no `pagination`). With `pagination` and no `onFilter` the
    // trigger is a presenter too — the caller filters upstream, like the search
    // box.
    filters?: ColumnFilters
    onFilter?: (key: string, value: ColumnFilterValue) => void
    sortKey?: string | null
    sortDirection?: SortDirection
    onSort?: (key: string, direction: SortDirection) => void
    sortAriaLabel?: (column: DataTableColumn<T>, direction: SortDirection) => string
    resizeAriaLabel?: (column: DataTableColumn<T>) => string
    // Adds draggable (and arrow-key) resize handles to each data column header.
    // Off by default; the selectable checkbox column stays fixed.
    resizable?: boolean
    // When set, resized column widths are persisted to localStorage under this
    // key and restored on mount.
    storageKey?: string
    // An app-owned localStorage prefix for the persisted widths. Writes target
    // it and reads fall back to the package prefix, so an app that migrated
    // from its own key keeps its saved layouts.
    storagePrefix?: string
    // Rising signal from the column chooser's reset action: each new value
    // drops managed widths (and their persisted copy) so the table falls
    // back to the percentage layout.
    resetWidthsSignal?: number
    size?: SizeInput
    // Partial override of the table's size ratios; omitted keys keep defaults.
    ratios?: TableRatioOverrides
  }

  let {
    rows,
    rowId,
    columns,
    model,
    loading = false,
    emptyMessage,
    searchValue = $bindable(''),
    searchAriaLabel,
    searchPlaceholder,
    showSearch = true,
    searchKeys = $bindable([] as string[]),
    onSearchInput,
    onSearchKeydown,
    chooserColumns,
    chooserLabel,
    chooserResetLabel,
    onToggleColumn,
    onResetColumns,
    selectable = false,
    selectedIds,
    onToggleSelection,
    onToggleAll,
    allSelected = false,
    someSelected = false,
    selectAllAriaLabel,
    rowSelectAriaLabel,
    toolbar,
    batchActions,
    toolbarEnd,
    selectionCountPosition = 'end',
    selectionActions,
    onClearSelection,
    pagination,
    containerClassName,
    tableClassName = 'min-w-0',
    layout = 'flow' as DataTableLayout,
    showPagination,
    filters = $bindable({}),
    onFilter,
    dense = false,
    bordered = true,
    variant = 'data',
    sortKey = $bindable(null as string | null),
    sortDirection = $bindable('asc' as SortDirection),
    onSort,
    sortAriaLabel,
    resizeAriaLabel,
    resizable = false,
    storageKey,
    storagePrefix,
    resetWidthsSignal = 0,
    size = 'md',
    ratios,
  }: Props<T> = $props()

  const i18n = getI18nContext()
  const tableId = $props.id()

  const resolvedEmptyMessage = $derived(emptyMessage ?? i18n.t('table.noRows'))
  const resolvedSearchPlaceholder = $derived(searchPlaceholder ?? i18n.t('search.placeholder'))
  const resolvedSearchAriaLabel = $derived(searchAriaLabel ?? i18n.t('search.label'))
  const resolvedChooserLabel = $derived(chooserLabel ?? i18n.t('table.chooseColumns'))
  const resolvedChooserResetLabel = $derived(chooserResetLabel ?? i18n.t('table.resetColumns'))
  const resolvedSelectAllAriaLabel = $derived(selectAllAriaLabel ?? i18n.t('table.selectAll'))
  const resolvedClearFiltersLabel = $derived(i18n.t('table.clearFilters'))
  const resolvedLoadingLabel = $derived(i18n.t('table.loading'))

  // Cell/header text and the table's own floors ride the shared size axis.
  // `md` reproduces the original `text-sm` cells: a 14px font on a 20px line
  // with 12/8px padding, a 12px selection count, and the 40px selection column
  // plus 60px column floor. `dense` is its own ratio set, not a multiplier of
  // the base: its 8/4px padding was never a uniform share of 12/8px.
  const TABLE_DENSE_RATIOS = { font: 0.75, padX: 0.5, padY: 0.25 }
  const resolvedRatios = $derived(resolveTableRatios(ratios))
  const resolvedDenseRatios = $derived({
    ...TABLE_DENSE_RATIOS,
    ...(ratios?.font !== undefined ? { font: ratios.font } : {}),
    ...(ratios?.padX !== undefined ? { padX: ratios.padX } : {}),
    ...(ratios?.padY !== undefined ? { padY: ratios.padY } : {}),
  })
  const tableMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const denseMetrics = $derived(dimensionMetrics(size, resolvedDenseRatios))
  const tableStyle = $derived(sizeVarStyle('table', tableMetrics))
  // Dense keeps the base line box (its cell class still inherits the table's
  // line) and overrides only padding and font, exactly like the literals it
  // replaces.
  const denseCellStyle = $derived(
    `padding: ${denseMetrics.padY}px ${denseMetrics.padX}px; font-size: ${denseMetrics.font}px`,
  )

  // --- Managed mode -------------------------------------------------------
  //
  // With a `model`, every controlled input below is read from the controller:
  // the page slice, the row key, the search term, the sort state, the selection,
  // and the footer. Without one, the component stays the controlled presenter it
  // has always been.

  const displayRows = $derived(model ? model.pageRows : (rows ?? []))
  // The table narrows its own rows only when it owns the full set: no model, no
  // remote callback, and no pagination (a page slice cannot produce correct
  // counts). Otherwise the row stays a presenter, like the search box.
  const localFiltering = $derived(!model && !onFilter && pagination == null)
  const activeRows = $derived(localFiltering ? applyColumnFilters(displayRows, columns, filters) : displayRows)
  // The positional fallback keys rows by their pre-filter position, so locally
  // filtering rows never shifts a selected id onto a different visible row.
  const fallbackRowId = $derived.by(() => {
    const indices = new Map<T, string>()
    displayRows.forEach((row, index) => {
      if (!indices.has(row)) indices.set(row, String(index))
    })
    return (row: T) => indices.get(row) ?? String(displayRows.indexOf(row))
  })
  const activeRowId = $derived(model?.rowId ?? rowId ?? fallbackRowId)
  const activeSortKey = $derived(model ? model.sortKey : sortKey)
  const activeSortDirection = $derived(model ? model.sortDirection : sortDirection)
  const activeSelectedIds = $derived(model ? model.selectedIds : selectedIds)
  const activeAllSelected = $derived(model ? model.allSelected : allSelected)
  const activeSomeSelected = $derived(model ? model.someSelected : someSelected)
  const activePagination = $derived(model ? model.pagination : pagination)

  // Column filters: the model owns them in managed mode; a controlled table
  // keeps them in the bindable `filters` prop. Any `filterable` column turns the
  // header triggers and toolbar clear on.
  const activeFilters = $derived(model ? model.filters : filters)
  const activeFilterCount = $derived(
    model
      ? model.activeFilterCount
      : columns.filter(column => column.filterable && isColumnFilterActive(filters[column.key])).length,
  )
  const hasColumnFilters = $derived(columns.some(column => column.filterable))
  // Suggestions read the unfiltered rows, so a panel never loses options as the
  // table narrows. A caller's `filterOptions` wins per column.
  const filterOptionSets = $derived.by(() => {
    const source = model ? model.allRows : (rows ?? [])
    const sets: Record<string, SelectOption[]> = {}
    for (const column of columns) {
      if (!column.filterable) {
        continue
      }
      sets[column.key] = columnFilterHasOptions(column)
        ? (column.filterOptions ?? collectFilterOptions(source, column))
        : []
    }
    return sets
  })

  // Pagination is configured when the object supplies its data and the
  // page-change handler, so omitting any of them renders no footer. An explicit
  // `showPagination` still wins, and `onPageSizeChange` stays optional: without
  // it the footer renders but hides the page-size selector. In managed mode the
  // footer follows the model's "another page exists, or `'all'` with rows"
  // rule by default.
  const resolvedPagination = $derived.by(() => {
    if (
      activePagination?.total != null &&
      activePagination.pageSize != null &&
      activePagination.currentPage != null &&
      activePagination.onPageChange
    ) {
      return {
        total: activePagination.total,
        pageSize: activePagination.pageSize,
        currentPage: activePagination.currentPage,
        onPageChange: activePagination.onPageChange,
        onPageSizeChange: activePagination.onPageSizeChange,
        pageSizeOptions: activePagination.pageSizeOptions,
        labels: activePagination.labels,
        trailing: activePagination.trailing,
      }
    }
    return null
  })
  const showFooter = $derived(
    (showPagination ?? (model ? model.hasMorePages : resolvedPagination != null)) && resolvedPagination != null,
  )

  // A refetch over already-loaded rows keeps them in the DOM; the overlay tells
  // the user the page is stale rather than replacing the table with a spinner.
  const showBusyOverlay = $derived(loading && activeRows.length > 0)

  // A remote total can shrink below the page the caller is on (a deleted last
  // row, a narrower filter). Report the clamp back once per out-of-range value
  // instead of rendering a page with no active cell.
  let lastClampedPage: number | null = null
  $effect(() => {
    if (model || !resolvedPagination) {
      return
    }
    const pageSize = resolvePageSize(resolvedPagination.pageSize, resolvedPagination.total)
    const totalPages = Math.max(1, Math.ceil(resolvedPagination.total / pageSize))
    if (resolvedPagination.currentPage <= totalPages) {
      lastClampedPage = null
      return
    }
    if (lastClampedPage === resolvedPagination.currentPage) {
      return
    }
    lastClampedPage = resolvedPagination.currentPage
    resolvedPagination.onPageChange(totalPages)
  })

  // --- Batch toolbar ------------------------------------------------------

  // Enabled by default in managed mode, where the table owns the selection and
  // can therefore act on it; opt-in in controlled mode, where a clear needs the
  // caller's handler.
  const resolvedSelectionActions = $derived(
    selectionActions === false ? null : (selectionActions ?? (model ? {} : null)),
  )
  const selectedRows = $derived(
    model ? model.selectedRows : activeRows.filter(row => activeSelectedIds?.has(activeRowId(row))),
  )
  const selectionCount = $derived(activeSelectedIds?.size ?? 0)
  const showToolbarRow = $derived(Boolean(toolbar || batchActions || toolbarEnd || resolvedSelectionActions))

  function clearSelection(): void {
    if (model) {
      model.clearSelection()
      return
    }
    onClearSelection?.()
  }

  function toggleSelection(id: string, checked: boolean): void {
    if (model) {
      model.toggleSelection(id, checked)
      return
    }
    onToggleSelection?.(id, checked)
  }

  function toggleAll(): void {
    if (model) {
      model.toggleAll()
      return
    }
    onToggleAll?.()
  }

  function exportSelection(): void {
    if (selectedRows.length === 0) {
      return
    }
    const payload = resolvedSelectionActions?.rows ? resolvedSelectionActions.rows(selectedRows) : selectedRows
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = resolvedSelectionActions?.fileName ?? 'selection.json'
    link.click()
    // Defer revocation so browsers have finished starting the download.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const isDocs = $derived(variant === 'docs')
  // Card chrome shared by the viewer containers; dropped when bordered is false.
  const viewerChromeClass = 'rounded-xl border border-slate-800 bg-slate-950/50'
  // The viewer's own scrollport is the size container, so a column can measure
  // itself against the table's real available width in container units: its
  // content box already excludes the card border and a classic scrollbar, and
  // it stays put when position columns widen the table. A container on an
  // ancestor instead would be wider than the scrollport by that chrome and
  // force a permanent few pixels of horizontal overflow.
  // Sticky layout pins its footer to the enclosing scrollport, so its wrapper
  // keeps natural height (horizontal overflow may still scroll); only flow caps
  // the table height with an internal scrollport.
  const resolvedContainerClass = $derived(
    containerClassName ??
      (isDocs
        ? 'overflow-x-auto'
        : layout === 'sticky'
          ? `@container overflow-x-auto contain-layout ${bordered ? viewerChromeClass : ''}`
          : layout === 'fill'
            ? `@container min-h-0 overflow-auto contain-layout ${bordered ? viewerChromeClass : ''}`
            : `@container max-h-[min(70vh,44rem)] overflow-auto contain-layout ${bordered ? viewerChromeClass : ''}`),
  )
  // Docs chrome mirrors the documentation table: collapsed borders, plain
  // non-sticky header, no row hover. The trailing cell pad is dropped on the
  // last column, like the old docs table. The data viewer keeps its own chrome.
  const tableChromeClass = $derived(
    isDocs
      ? 'border-collapse text-left [&_th:last-child]:pr-0 [&_td:last-child]:pr-0'
      : `border-separate border-spacing-0${layout === 'flow' ? ' [&_tr:last-child_td]:border-b-0' : ''}`,
  )
  const headerCellBase = $derived(
    isDocs
      ? 'border-b border-slate-700 py-[var(--table-pad-y)] pr-[var(--table-pad-x)] font-medium'
      : 'sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 px-[var(--table-pad-x)] py-[var(--table-pad-y)] backdrop-blur',
  )
  const bodyCellBase = $derived(
    isDocs
      ? 'border-b border-slate-800 py-[var(--table-pad-y)] pr-[var(--table-pad-x)] align-top'
      : 'border-b border-slate-800/50 px-[var(--table-pad-x)] py-[var(--table-pad-y)]',
  )
  const bodyRowClass = $derived(isDocs ? '' : 'hover:bg-slate-900/40')

  const columnCount = $derived(columns.length + (selectable ? 1 : 0))

  const isFill = $derived(layout === 'fill')
  // Fill's footer sits outside the table scrollport, so it stays transparent
  // and shows the enclosing dialog/page surface; only sticky pins over rows and
  // needs its opaque backdrop.
  const footerClass = $derived(
    layout === 'flow'
      ? 'shrink-0'
      : `sticky bottom-0 z-10 shrink-0 pt-[var(--table-pager-gap)] pb-[var(--table-pager-gap)]${layout === 'sticky' ? ' bg-slate-950' : ''}`,
  )
  // Split header/body mode: the docs variant's fill table keeps its header in a
  // fixed band outside the scrollport (FieldTable's body-only scrollport). The
  // data variant keeps the single-table sticky-header rendering for fill just
  // like flow/sticky, so its auto-layout column widths match those layouts
  // instead of dividing fixed colgroup columns independently.
  const splitHeader = $derived(isFill && isDocs)

  // The frame sizes to its rows and lets the bounded flex parent shrink it when
  // rows overflow, so a short table keeps its pagination directly below while a
  // long one scrolls its body and pins the footer to the available bottom.
  const splitFrameClass = $derived(
    bordered
      ? 'flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50 contain-layout'
      : 'flex min-h-0 flex-col overflow-hidden contain-layout',
  )

  let headerWrapper = $state<HTMLElement | null>(null)

  // Mirror the body wrapper's scroll into the header band, forward header wheel
  // events, and match the header scrollport's width to the body's visible
  // content width so a vertical scrollbar never shifts right-pinned columns.
  // The getters return null while the split-header layout is off, so the
  // effects stay inert until it turns on (and re-run when it changes).
  const scrollSync = createTableScrollSync({
    getBody: () => (splitHeader ? tableContainer : null),
    getHeader: () => (splitHeader ? headerWrapper : null),
    matchHeaderWidth: true,
  })

  const resolvedColumns = $derived.by(() => {
    const widths = resolveColumnWidths(columns)
    // A managed table can sort every data column out of the box (the console
    // convention); a controlled one stays opt-in, and `sortable: false` always
    // wins.
    return widths.map(column => ({
      ...column,
      sortable: column.sortable ?? (model ? column.key !== 'actions' && column.header !== '' : false),
    }))
  })

  $effect(() => {
    const keys = columns.map(c => c.key)
    if (new Set(keys).size !== keys.length) {
      console.error('DataTable: duplicate column keys detected — each column key must be unique.', keys)
    }
  })

  $effect(() => {
    const footer = footerEl
    const scrollport = tableContainer
    if (layout !== 'sticky' || !footer || !scrollport) {
      stickyClip = ''
      return
    }
    const controller = new AbortController()
    const sync = () => {
      const overlap = scrollport.getBoundingClientRect().bottom - footer.getBoundingClientRect().top
      if (overlap <= 0.5) {
        stickyClip = ''
        return
      }
      const radius = getComputedStyle(scrollport).borderBottomLeftRadius || '0px'
      stickyClip = `inset(0 0 ${overlap}px 0 round ${radius})`
    }
    const observer = new ResizeObserver(sync)
    observer.observe(footer)
    observer.observe(scrollport)
    window.addEventListener('scroll', sync, { capture: true, passive: true, signal: controller.signal })
    window.addEventListener('resize', sync, { signal: controller.signal })
    sync()
    return () => {
      controller.abort()
      observer.disconnect()
    }
  })



  $effect(() => {
    const keys = columns.filter(c => c.searchable).map(c => c.key)
    if (keys.join(',') !== searchKeys.join(',')) {
      searchKeys = keys
    }
  })

  // --- Column resize (opt-in via `resizable`) ---
  //
  // Each data column header hosts a splitter. Dragging the splitter between
  // columns i and i+1 re-partitions those two adjacent columns within a fixed
  // combined total; the splitter after the last column moves the table's right
  // edge. The width engine (managed widths, persistence, and the shared resize
  // composable) lives in `use-table-columns`; the component keeps the DOM refs.

  let tableContainer = $state<HTMLElement | null>(null)
  let footerEl = $state<HTMLElement | null>(null)
  // In sticky layout a long table continues behind the pinned pagination band.
  // Clip the scrollport to the band's top edge so its own rounded bottom border
  // stays visible without drawing a second border on the footer.
  let stickyClip = $state('')
  let headerEls = $state<(HTMLElement | null)[]>([])

  /** Scroll the body scrollport (used by scroll-chevron controls above the table). */
  export function scrollBodyTo(options: ScrollToOptions): void {
    tableContainer?.scrollTo(options)
  }

  const tableColumns = createTableColumns({
    getColumns: () => columns,
    getResizable: () => resizable,
    getSelectable: () => selectable,
    getStorageKey: () => storageKey,
    getStoragePrefix: () => storagePrefix,
    getResetSignal: () => resetWidthsSignal,
    getContainer: () => tableContainer,
    getColumnCellWidth: (i: number) => headerEls[i]?.offsetWidth ?? tableMetrics.minCol,
    getColumnFloors: () => ({ min: tableMetrics.minCol, select: tableMetrics.selectCol }),
    // bind:this grows headerEls but never shrinks it; drop stale tail refs so a
    // shrinking column list can't serve a detached header's width.
    pruneHeaderRefs: count => {
      if (headerEls.length > count) headerEls = headerEls.slice(0, count)
    },
  })

  function columnMinWidth(i: number): number {
    const mw = resolvedColumns[i]?.minWidth
    return typeof mw === 'number' && Number.isFinite(mw) && mw >= 0 ? mw : tableMetrics.minCol
  }

  function columnResizeValue(i: number): number {
    const min = columnMinWidth(i)
    const managed = tableColumns.columnWidths[i]
    if (managed !== undefined) return Math.max(min, Math.round(managed))
    const declared = columns[i]?.width
    if (typeof declared === 'number' && Number.isFinite(declared)) return Math.max(min, Math.round(declared))
    if (typeof declared === 'string') {
      const px = /^(\d+(?:\.\d+)?)px$/.exec(declared.trim())
      if (px) return Math.max(min, Math.round(Number(px[1])))
    }
    const measured = headerEls[i]?.offsetWidth ?? 0
    return measured > 0 ? Math.max(min, measured) : min
  }

  // Adjacent splitters re-partition a fixed combined width, so the right edge
  // is bounded; the trailing splitter moves the table's right edge without a max.
  function columnResizeMax(i: number): number | undefined {
    if (i >= resolvedColumns.length - 1) return undefined
    return Math.max(
      columnMinWidth(i),
      columnResizeValue(i),
      columnResizeValue(i) + columnResizeValue(i + 1) - columnMinWidth(i + 1),
    )
  }

  // --- Sticky columns (opt-in per column) ----------------------------------
  //
  // A column marks its edge with `sticky: 'left' | 'right'`. Sticky cells stack
  // in column order against their edge, and the selection checkbox column pins
  // with the left run. A sticky cell's `left`/`right` offset must be a pixel
  // value, so measure the rendered header cells (fluid percentage widths or
  // managed pixel widths) and re-measure whenever the scrollport or a pinned
  // cell resizes.
  const stickySides = $derived(columns.map(column => column.sticky))
  const hasLeftPinned = $derived(stickySides.includes('left'))
  const hasPinned = $derived(stickySides.some(side => side !== undefined))
  let selectHeaderEl = $state<HTMLElement | null>(null)
  const stickyColumns = createTableStickyColumns({
    getSides: () => stickySides,
    getContainer: () => tableContainer,
    getSelectable: () => selectable,
    getSelectHeader: () => selectHeaderEl,
    getHeaderCells: () => headerEls,
    getManagedWidth: index => tableColumns.columnWidths[index],
    getMinColumnWidth: () => tableMetrics.minCol,
    getSelectColumnWidth: () => tableMetrics.selectCol,
  })

  // The pinned selection column always sits at the left edge, so its offset is
  // a static `left-0`; only the data columns need a measured offset. The
  // selection header already carries the sticky, z-index, and opaque chrome of
  // a data header, so it only needs the horizontal offset either way. The data
  // header base is already sticky and opaque; the docs variant adds those
  // pieces itself because its header is otherwise static.
  const selectionHeaderStickyClass = $derived(hasLeftPinned ? 'left-0 z-20' : '')
  // Pinned body cells keep an opaque base under the hover tint: a translucent
  // `bg` alone would let the columns scrolling underneath show through the
  // pinned cell (its own background is the only thing covering them). The docs
  // table collapses borders, which browsers do not paint on a sticky cell, so
  // its pinned cells draw the row rule as an inset shadow instead.
  const pinnedBodyChrome = $derived(
    isDocs
      ? 'sticky z-[1] bg-slate-950 shadow-[inset_0_-1px_0_var(--color-slate-800)]'
      : 'sticky z-[1] bg-slate-950 group-hover:bg-linear-to-b group-hover:from-slate-900/40 group-hover:to-slate-900/40',
  )
  const selectionBodyStickyClass = $derived(hasLeftPinned ? `left-0 ${pinnedBodyChrome}` : '')

  function stickyCellStyle(index: number): string {
    return stickyColumns.cellStyle(index)
  }

  const headerWrapperStyle = $derived(
    [
      stickyColumns.scrollPadding,
      scrollSync.headerWidth != null ? `width: ${scrollSync.headerWidth}px` : '',
    ]
      .filter(Boolean)
      .join('; '),
  )

  // Pinned headers paint above the non-pinned sticky band: every data header
  // is already sticky for the vertical band, so without a higher z-index the
  // later DOM column would slide over a pinned one while scrolling sideways.
  function stickyHeaderCellClass(index: number): string {
    if (!stickySides[index]) return ''
    return isDocs ? 'sticky z-20 bg-slate-950 shadow-[inset_0_-1px_0_var(--color-slate-700)]' : 'z-20'
  }

  function stickyBodyCellClass(index: number): string {
    return stickySides[index] ? pinnedBodyChrome : ''
  }

  // Both split tables share one column template so their columns stay
  // aligned: managed pixel widths once resized, otherwise the declared
  // widths (fixed layout governs both tables in split mode).
  const splitTableClass = $derived(tableColumns.managedWidths ? 'min-w-full' : `w-full ${tableClassName}`)
  const splitTableStyle = $derived(
    tableColumns.managedWidths
      ? `table-layout:fixed;min-width:100%;width:${tableColumns.totalWidth}px;`
      : 'table-layout:fixed;',
  )

  function handleSortClick(column: DataTableColumn<T>, direction: SortDirection) {
    if (!column.sortable) {
      return
    }
    if (model) {
      model.setSort(column.key, direction)
    } else {
      sortKey = column.key
      sortDirection = direction
    }
    onSort?.(column.key, direction)
  }

  // One column's filter value. In managed mode the model owns the state and the
  // page reset; otherwise the bindable `filters` prop is the source and the
  // caller hears every change through `onFilter`.
  function setColumnFilter(key: string, value: ColumnFilterValue): void {
    if (model) {
      model.setFilter(key, value)
      return
    }
    filters = { ...filters, [key]: value }
    onFilter?.(key, value)
  }

  function clearColumnFilters(): void {
    if (model) {
      model.clearFilters()
      return
    }
    const cleared = Object.keys(filters)
    filters = {}
    for (const key of cleared) {
      const column = columns.find(candidate => candidate.key === key)
      onFilter?.(key, column ? defaultColumnFilter(column) : '')
    }
  }
</script>

<svelte:window
  onmouseup={tableColumns.resize.handleResizeMouseUp}
  onmousemove={tableColumns.resize.handleResizeMouseMove} />

<div
  class="flex w-full min-w-0 flex-col {layout === 'flow'
    ? 'gap-[var(--table-shell-gap)]'
    : ''} {isFill ? 'min-h-0 flex-1' : ''} {showBusyOverlay ? 'relative' : ''}"
  style={tableStyle}
  aria-busy={loading || undefined}>
  <div class="flex min-h-0 min-w-0 flex-col gap-[var(--table-shell-gap)]">
  {#if showToolbarRow}
    <div class="flex min-h-[var(--table-toolbar-min-h)] shrink-0 flex-wrap items-center gap-[var(--table-toolbar-gap)]">
      {#if toolbar}
        {@render toolbar(selectedRows, clearSelection)}
      {/if}
      {#if selectionCountPosition === 'start'}
        <span class="text-[length:var(--table-meta-font)] text-slate-400">
          {i18n.t('table.selected', { count: selectionCount })}
        </span>
      {/if}
      {#if batchActions}
        {@render batchActions(selectedRows, clearSelection)}
      {/if}
      {#if resolvedSelectionActions}
        <Button
          variant="secondary"
          ariaLabel={i18n.t('table.exportSelected')}
          disabled={selectionCount === 0}
          onClick={exportSelection}>
          {#snippet icon()}<ExportIcon />{/snippet}
          {i18n.t('table.export')}
        </Button>
        {#if model || onClearSelection}
          <Button
            variant="secondary"
            ariaLabel={i18n.t('table.clearSelection')}
            disabled={selectionCount === 0}
            onClick={clearSelection}>
            {#snippet icon()}<CloseIcon />{/snippet}
            {i18n.t('table.clearSelection')}
          </Button>
        {/if}
      {/if}
      {#if toolbarEnd}
        {@render toolbarEnd(selectedRows, clearSelection)}
      {/if}
      {#if selectionCountPosition === 'end'}
        <span class="ml-auto text-[length:var(--table-meta-font)] text-slate-400">
          {i18n.t('table.selected', { count: selectionCount })}
        </span>
      {/if}
    </div>
  {/if}

  {#if showSearch || chooserColumns}
    <div class="flex flex-wrap items-center gap-[var(--table-filter-gap)] {isFill ? 'shrink-0' : ''}">
      {#if showSearch}
        {#if model}
          <SearchInput
            bind:value={model.searchValue}
            {size}
            oninput={onSearchInput}
            onkeydown={onSearchKeydown}
            ariaLabel={resolvedSearchAriaLabel}
            placeholder={resolvedSearchPlaceholder}
            fullWidth
            wrapperClass="flex-1" />
        {:else}
          <SearchInput
            bind:value={searchValue}
            {size}
            oninput={onSearchInput}
            onkeydown={onSearchKeydown}
            ariaLabel={resolvedSearchAriaLabel}
            placeholder={resolvedSearchPlaceholder}
            fullWidth
            wrapperClass="flex-1" />
        {/if}
      {/if}
      {#if showSearch && hasColumnFilters}
        <ClearButton
          {size}
          ariaLabel={resolvedClearFiltersLabel}
          disabled={activeFilterCount === 0}
          onClick={clearColumnFilters} />
      {/if}
      {#if chooserColumns}
        <ColumnChooser
          triggerLabel={resolvedChooserLabel}
          resetAriaLabel={resolvedChooserResetLabel}
          columns={chooserColumns}
          {size}
          onToggle={(key, checked) => onToggleColumn?.(key, checked)}
          onReset={() => onResetColumns?.()} />
      {/if}
    </div>
  {/if}

  {#snippet tableColgroup()}
    {#if tableColumns.managedWidths}
      <colgroup>
        {#if selectable}
          <col style="width:{tableMetrics.selectCol}px;" />
        {/if}
        {#each Array.from({ length: columns.length }) as _, i}
          <col style="width:{tableColumns.columnWidths[i]}px;" />
        {/each}
      </colgroup>
    {:else if splitHeader}
      <colgroup>
        {#if selectable}
          <col style="width:{tableMetrics.selectCol}px;" />
        {/if}
        {#each resolvedColumns as column (column.key)}
          <col style={column.widthStyle} />
        {/each}
      </colgroup>
    {/if}
  {/snippet}

  {#snippet tableBody()}
    {#if loading && activeRows.length === 0}
      <tr>
        <td colspan={columnCount} class="px-[var(--table-pad-x)] py-[var(--table-empty-pad-y)]">
          <div class="flex justify-center">
            <Spinner {size} />
          </div>
        </td>
      </tr>
    {:else if activeRows.length === 0}
      <tr>
        <td
          colspan={columnCount}
          class="px-[var(--table-pad-x)] py-[var(--table-empty-pad-y)] text-center text-[length:var(--table-font)] text-slate-400">
          {resolvedEmptyMessage}
        </td>
      </tr>
    {:else}
      {#each activeRows as row (activeRowId(row))}
        <tr class={hasPinned ? `group ${bodyRowClass}` : bodyRowClass}>
          {#if selectable}
            <td
              headers={splitHeader ? `${tableId}-select-col` : undefined}
              class="{bodyCellBase} {selectionBodyStickyClass}">
              <Checkbox
                checked={activeSelectedIds?.has(activeRowId(row)) ?? false}
                {size}
                ariaLabel={rowSelectAriaLabel?.(row) ?? i18n.t('table.selectRow')}
                onChange={checked => toggleSelection(activeRowId(row), checked)} />
            </td>
          {/if}
          {#each resolvedColumns as column, i (column.key)}
            <td
              headers={splitHeader ? `${tableId}-col-${i}` : undefined}
              class="{bodyCellBase} {stickyBodyCellClass(i)} {tableColumns.managedWidths
                ? ''
                : column.minWidthClass} {column.cellClass}"
              style={[
                stickyCellStyle(i),
                tableColumns.managedWidths ? '' : column.minWidthStyle,
                dense ? denseCellStyle : '',
              ]
                .filter(Boolean)
                .join('; ')}>
              {@render column.cell?.(row)}
            </td>
          {/each}
        </tr>
      {/each}
    {/if}
  {/snippet}

  {#snippet headerRow()}
    <tr class="text-left font-medium text-slate-400">
      {#if selectable}
        <th
          bind:this={selectHeaderEl}
          id={splitHeader ? `${tableId}-select-col` : undefined}
          scope="col"
          class="{headerCellBase} w-[var(--table-select-col)] {selectionHeaderStickyClass}">
          <Checkbox
            checked={activeAllSelected}
            indeterminate={activeSomeSelected && !activeAllSelected}
            {size}
            ariaLabel={resolvedSelectAllAriaLabel}
            disabled={activeRows.length === 0}
            onChange={() => toggleAll()} />
        </th>
      {/if}
      {#each resolvedColumns as column, i (column.key)}
        {const isActive = $derived(activeSortKey === column.key)}
        {const isAsc = $derived(isActive && activeSortDirection === 'asc')}
        {const isDesc = $derived(isActive && activeSortDirection === 'desc')}
        {const headerAlignStyle = $derived(column.headerAlign === 'center'
            ? 'text-align: center'
            : column.headerAlign === 'right'
              ? 'text-align: right'
              : column.headerAlign === 'left'
                ? 'text-align: left'
                : '')}
        {const centerHeader = $derived(column.headerAlign === 'center')}
        {const filterMode = $derived(columnFilterMode(column))}
        <th
          bind:this={headerEls[i]}
          id={splitHeader ? `${tableId}-col-${i}` : undefined}
          scope="col"
          class="{headerCellBase} {stickyHeaderCellClass(i)} {column.num ? 'num' : ''} {tableColumns.managedWidths
            ? ''
            : column.widthClass} {tableColumns.managedWidths ? '' : column.minWidthClass}"
          style={[
            stickyCellStyle(i),
            headerAlignStyle,
            tableColumns.managedWidths ? '' : column.widthStyle,
            tableColumns.managedWidths ? '' : column.minWidthStyle,
            dense ? denseCellStyle : '',
          ]
            .filter(Boolean)
            .join('; ')}
          data-col-index={i}
          aria-sort={isActive ? (isAsc ? 'ascending' : 'descending') : undefined}>
          {#if column.headerTip}
            <Tooltip {size}>{column.headerTip}</Tooltip>
          {/if}
          {#if column.sortable || column.filterable}
            <span
              class="flex w-full items-center gap-[var(--table-header-gap)] text-left {column.num
                ? 'justify-end'
                : ''} {centerHeader ? 'relative justify-center px-[var(--table-header-pad-x)]' : ''}">
              <span
                class={centerHeader
                  ? 'min-w-0 overflow-hidden break-words text-ellipsis'
                  : 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap'}>
                {column.header}
              </span>
              <!-- Controls sit right beside the label (a numeric header keeps
                   them at its right edge with the label); a centered header
                   pins the cluster to its right edge so the label stays
                   centered. -->
              <span
                class="flex shrink-0 items-center gap-[var(--table-header-control-gap)] {centerHeader
                  ? 'absolute top-1/2 right-0 -translate-y-1/2'
                  : ''}">
                {#if column.sortable}
                  <span class="relative z-10 flex flex-col gap-[var(--table-sort-gap)] text-slate-400">
                    <button
                      type="button"
                      class="flex rounded-[var(--table-sort-radius)] leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 {isAsc
                        ? 'text-cyan-400'
                        : 'hover:text-cyan-300 focus-visible:text-cyan-300'}"
                      aria-label={sortAriaLabel?.(column, 'asc') ?? i18n.t('table.sortAsc', { column: column.header })}
                      onclick={() => handleSortClick(column, 'asc')}>
                      <!-- The caret is cropped tight to the triangle, so `size` is the
                           width it renders at (0.8125 × 10) rather than a square box. -->
                      <CaretUpIcon size={10} />
                    </button>
                    <button
                      type="button"
                      class="flex rounded-[var(--table-sort-radius)] leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 {isDesc
                        ? 'text-cyan-400'
                        : 'hover:text-cyan-300 focus-visible:text-cyan-300'}"
                      aria-label={sortAriaLabel?.(column, 'desc') ??
                        i18n.t('table.sortDesc', { column: column.header })}
                      onclick={() => handleSortClick(column, 'desc')}>
                      <CaretDownIcon size={10} />
                    </button>
                  </span>
                {/if}
                {#if column.filterable}
                  <ColumnFilter
                    column={column.header}
                    value={activeFilters[column.key] ?? defaultColumnFilter(column)}
                    options={filterOptionSets[column.key] ?? []}
                    multiple={filterMode === 'multiple'}
                    range={filterMode === 'number'}
                    dateRange={filterMode === 'date'}
                    dateTimeRange={filterMode === 'datetime'}
                    rangeMin={column.filterMin}
                    rangeMax={column.filterMax}
                    rangeStep={column.filterStep}
                    {size}
                    onInput={value => setColumnFilter(column.key, value)}
                    onValuesChange={values => setColumnFilter(column.key, values)}
                    onRangeChange={value => setColumnFilter(column.key, value)}
                    onDateRangeChange={value => setColumnFilter(column.key, value)}
                    onDateTimeRangeChange={value => setColumnFilter(column.key, value)}
                    onClear={() => setColumnFilter(column.key, defaultColumnFilter(column))} />
                {/if}
              </span>
            </span>
          {:else}
            {column.header}
          {/if}
          {#if resizable}
            <!-- Focusable `role="separator"` is an ARIA widget with a value;
                 the two noninteractive suppressions are the documented
                 resize-handle false positives. -->
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={resizeAriaLabel?.(column) ?? i18n.t('table.resizeColumn', { column: column.header })}
              aria-valuenow={columnResizeValue(i)}
              aria-valuemin={columnMinWidth(i)}
              aria-valuemax={columnResizeMax(i)}
              tabindex="0"
              class="absolute top-0 right-0 z-10 h-full w-[var(--table-resize-w)] cursor-col-resize border-0 bg-transparent p-0 outline-none hover:bg-cyan-500/40 focus-visible:bg-cyan-500/40 {i <
              columns.length - 1
                ? 'translate-x-1/2'
                : ''}"
              onmousedown={event => tableColumns.resize.startColumnResize(event, i)}
              onkeydown={event => tableColumns.resize.handleResizeKeydown(event, i)}></div>
          {/if}
        </th>
      {/each}
    </tr>
  {/snippet}

  {#if splitHeader}
    <div class={splitFrameClass}>
      <div class="flex-none overflow-hidden {isDocs ? '' : 'bg-slate-900/95'}">
        <div
          data-table-header
          class="overflow-hidden {isDocs ? '' : 'bg-slate-900/95'}"
          style={headerWrapperStyle}
          bind:this={headerWrapper}>
          <table
            class="{tableChromeClass} text-[length:var(--table-font)] leading-[var(--table-line)] {splitTableClass}"
            style={splitTableStyle}>
            {@render tableColgroup()}
            <thead>
              {@render headerRow()}
            </thead>
          </table>
        </div>
      </div>
      <div
        tabindex="-1"
        data-table-scroll
        class="@container min-h-0 flex-1 overflow-auto outline-none"
        style={stickyColumns.scrollPadding + (stickyClip ? `;clip-path:${stickyClip}` : '')}
        bind:this={tableContainer}>
        <table
          class="{tableChromeClass} text-[length:var(--table-font)] leading-[var(--table-line)] {splitTableClass}"
          style={splitTableStyle}>
          {@render tableColgroup()}
          <tbody>
            {@render tableBody()}
          </tbody>
        </table>
      </div>
    </div>
  {:else}
    <div
      tabindex="-1"
      data-table-scroll
      class={`${resolvedContainerClass} outline-none`}
      style={stickyColumns.scrollPadding + (stickyClip ? `;clip-path:${stickyClip}` : '')}
      bind:this={tableContainer}>
      <table
        class="{tableChromeClass} text-[length:var(--table-font)] leading-[var(--table-line)] {tableColumns.managedWidths
          ? 'min-w-full'
          : `w-full ${tableClassName}`}"
        style={tableColumns.managedWidths
          ? `table-layout:fixed;min-width:100%;width:${tableColumns.totalWidth}px;`
          : ''}>
        {@render tableColgroup()}
        <thead>
          {@render headerRow()}
        </thead>
        <tbody>
          {@render tableBody()}
        </tbody>
      </table>
    </div>
  {/if}
  </div>

  {#if showBusyOverlay}
    <div class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/40">
      <span class="sr-only" role="status">{resolvedLoadingLabel}</span>
      <Spinner {size} />
    </div>
  {/if}

  {#if showFooter && resolvedPagination}
    <!-- `&& resolvedPagination` narrows the derived object for the footer below. -->
    <div
      bind:this={footerEl}
      data-table-pagination={layout}
      class={footerClass}>
      <Pagination
        total={resolvedPagination.total}
        pageSize={resolvedPagination.pageSize}
        currentPage={resolvedPagination.currentPage}
        {size}
        onPageChange={resolvedPagination.onPageChange}
        onPageSizeChange={resolvedPagination.onPageSizeChange}
        pageSizeOptions={resolvedPagination.pageSizeOptions}
        labels={resolvedPagination.labels}
        trailing={resolvedPagination.trailing} />
    </div>
  {/if}
</div>
