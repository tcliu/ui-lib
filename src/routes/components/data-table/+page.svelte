<script lang="ts">
  import DataTable, {
    TABLE_RATIOS,
    type DataTableColumn,
    type DataTableLayout,
    type TableRatioOverrides,
  } from '#lib/components/DataTable.svelte'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import ShowcaseStage from '#showcase/shell/ShowcaseStage.svelte'
  import {
    applyColumnFilters,
    collectFilterOptions,
    columnFilterHasOptions,
    type ColumnFilterValue,
    type ColumnFilters,
  } from '#lib/components/table-column-filters'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { resolvePageSize, type PageSizeValue } from '#lib/components/pagination-options.js'
  import {
    enumField,
    textField,
    boolField,
    sizeField,
    jsonField,
    snippetDialog,
  } from '#showcase/playground/snippet-field.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import {
    applied,
    appliedFlag,
    eye,
    eyeFlag,
    eyeResetToggle,
    eyeToggle,
    stage,
    staged,
  } from '#showcase/playground/staged.js'
  import {
    buildDataTableSnippet,
    DEFAULT_ROWS,
    parseChooserColumnsJson,
    parseAmount,
    parseFiltersJson,
    parseRowsJson,
    parseSearchKeysJson,
    parseSearchKeysValue,
    TABLE_STAGE_PANE,
    TABLE_STAGE_PANE_FILL,
    TABLE_STAGE_PANE_STICKY,
    updateDemoFilter,
    type DemoRow,
  } from './demo-snippet'
  import { type TriState } from '#showcase/playground/snippet-build.js'

  const i18n = getI18nContext()

  // Fresh copy behind a helper so the demo never mutates the shared default.
  function freshRows(): DemoRow[] {
    return DEFAULT_ROWS.map(row => ({ ...row }))
  }

  let hidden = $state(new Set<string>())

  // Customizer playground state. Every curated option starts at the
  // component default (the Value column shows it), so the cleared form
  // applies no overrides and Show-code omits the defaults. Clearing a Value
  // unsets it; Reset restores the defaults below.

  const INITIAL = {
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
  let pg = $state(structuredClone(INITIAL))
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
      const value = column.searchValue ? column.searchValue(row) : (row as Record<string, unknown>)[column.key]
      return String(value ?? '')
        .toLowerCase()
        .includes(needle)
    })
  }

  function sortValueOf(column: DataTableColumn<DemoRow>, row: DemoRow): unknown {
    return column.sortValue ? column.sortValue(row) : (row as Record<string, unknown>)[column.key]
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
    { key: 'id', header: 'ID', minWidth: '5rem', sticky: 'left', cell: idCell },
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      searchable: true,
      filterable: true,
      minWidth: '10rem',
      cell: nameCell,
    },
    {
      key: 'status',
      header: 'Status',
      searchable: true,
      filterable: true,
      filterMultiple: true,
      minWidth: '8rem',
      cell: statusCell,
    },
    {
      key: 'owner',
      header: 'Owner',
      sortable: true,
      searchable: true,
      filterable: true,
      minWidth: '10rem',
      cell: ownerCell,
    },
    {
      key: 'region',
      header: 'Region',
      searchable: true,
      filterable: true,
      filterMultiple: true,
      minWidth: '8rem',
      cell: regionCell,
    },
    {
      key: 'due',
      header: 'Due',
      sortable: true,
      filterable: true,
      filterDateRange: true,
      minWidth: '11rem',
      cell: dueCell,
    },
    {
      key: 'updated',
      header: 'Updated',
      sortable: true,
      filterable: true,
      filterDateTimeRange: true,
      minWidth: '13rem',
      cell: updatedCell,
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
      cell: amountCell,
    },
    { key: 'notes', header: 'Notes', minWidth: '18rem', sticky: 'right', cell: notesCell },
  ]
  const columns = $derived<DataTableColumn<DemoRow>[]>(
    baseColumns.map(column =>
      column.filterable && columnFilterHasOptions(column)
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

  const code = $derived.by(() =>
    buildDataTableSnippet({
      rows: pg.rows,
      showSearch: pg.showSearch,
      showPagination: pg.showPagination,
      layout: pg.layout,
      selectable: pg.selectable,
      dense: pg.dense,
      resizable: pg.resizable,
      loading: pg.loading,
      bordered: pg.bordered,
      placeholder: pg.placeholder,
      emptyMessage: pg.emptyMessage,
      trailing: TRAILING_SUFFIX,
      searchAriaLabel: pg.searchAriaLabel,
      searchKeys: pg.searchKeys,
      chooserLabel: pg.chooserLabel,
      chooserResetLabel: pg.chooserResetLabel,
      filters: pg.filters,
      selectAllAriaLabel: pg.selectAllAriaLabel,
      selectionCountPosition: pg.selectionCountPosition,
      allSelected: pg.allSelected,
      someSelected: pg.someSelected,
      containerClassName: pg.containerClassName,
      tableClassName: pg.tableClassName,
      storageKey: pg.storageKey,
      storagePrefix: pg.storagePrefix,
      variant: pg.variant,
      resetWidthsSignal: pg.resetWidthsText,
      size: pg.size,
      ratios: pg.ratios,
    }),
  )

  // Each editable row declares its Value editor and its snippet write-back
  // shape once; the sync table below derives from the same declarations.
  // Snippet edits surface in the Value column, and `syncSeed` holds the
  // regenerated seed back so the editor keeps the user's text. Interaction
  // state (search text, page, total, page size) rides scope, so those rows
  // have an editor but no sync entry.
  const fields: SyncableFieldConfig[] = $derived([
    boolField({
      name: 'allSelected',
      defaultValue: '—',
      note: 'Header checkbox checked state. Interaction override; unset follows the selection.',
      ...eyeFlag(pg.allSelected),
    }),
    {
      name: 'batchActions',
      type: 'Snippet<[T[], () => void]>?',
      defaultValue: '—',
      note: 'Batch actions in the toolbar row; receives the selected rows and a clear-selection callback.',
    },
    boolField({
      name: 'bordered',
      defaultValue: 'true',
      note: 'Card chrome (border, rounding, backdrop) on the viewer container.',
      ...eyeFlag(pg.bordered),
    }),
    // Eye-free by design: the entries derive from the live hidden-column set
    // (interaction state outside the curated form), so there is no staged
    // eye to apply — the dialog edits the checked set directly.
    jsonField({
      name: 'chooserColumns',
      historyScope: 'hidden',
      type: 'ChooserColumn[]?',
      note: 'Column selector entries; checked writes the hidden-column set.',
      value: JSON.stringify(chooserEntries, null, 2),
      onChange: (draft: string) => {
        const parsed = parseChooserColumnsJson(draft, columns)
        if (parsed) hidden = new Set(parsed.filter(entry => !entry.checked).map(entry => entry.key))
      },
      dialog: snippetDialog(
        (draft: string) => parseChooserColumnsJson(draft, columns),
        'Invalid chooser JSON. Use an array of { key, header, checked } over the demo columns.',
      ),
    }),
    textField({
      name: 'chooserLabel',
      type: 'string?',
      defaultValue: "'Choose columns'",
      note: 'Accessible name for the column selector.',
      editorDefaultValue: 'Choose columns',
      clearable: true,
      placeholder: 'Choose columns',
      ...eye(pg.chooserLabel),
    }),
    textField({
      name: 'chooserResetLabel',
      type: 'string?',
      defaultValue: "'Reset columns'",
      note: 'Accessible name for the reset button.',
      editorDefaultValue: 'Reset columns',
      clearable: true,
      placeholder: 'Reset columns',
      ...eye(pg.chooserResetLabel),
    }),
    {
      name: 'columns',
      type: 'DataTableColumn<T>[]',
      defaultValue: '—',
      note: "Column defs with optional cell renderers; `sticky: 'left' | 'right'` pins a column to that edge while the table scrolls horizontally, and `filterable` adds a header filter (`filterMultiple` uses a TagInput multi-select, `filterRange` a NumberRange, `filterDateRange` a DateRange, and `filterDateTimeRange` that range with time).",
    },
    textField({
      name: 'containerClassName',
      type: 'string?',
      defaultValue: "''",
      note: 'Extra classes for the outer container; built-in scroll/border chrome when unset.',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.containerClassName),
    }),
    boolField({
      name: 'dense',
      defaultValue: 'false',
      note: 'Compact padding for panel tables.',
      ...eyeFlag(pg.dense),
    }),
    textField({
      name: 'emptyMessage',
      type: 'string?',
      defaultValue: "'No rows'",
      note: 'Shown when rows is empty.',
      editorDefaultValue: 'No rows',
      clearable: true,
      placeholder: 'No rows',
      ...eye(pg.emptyMessage),
    }),
    jsonField({
      name: 'filters',
      type: 'Record<string, string | string[] | { min?: number; max?: number } | { from?: string; to?: string }>?',
      note: 'Bindable per-column filter values: text for single-value columns, string arrays for filterMultiple columns, inclusive numeric bounds for filterRange columns, and inclusive ISO date or date-time bounds for filterDateRange/filterDateTimeRange columns. The eye applies the map.',
      value: JSON.stringify(pg.filters.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseFiltersJson(draft)
        if (parsed) {
          stage(pg.filters, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseFiltersJson(draft) != null,
        invalidMessage:
          'Invalid filters JSON. Use text for single columns, string arrays for filterMultiple columns, { min, max } numeric bounds for filterRange columns, ISO date { from, to } bounds for filterDateRange columns, and ISO date-time { from, to } bounds for filterDateTimeRange columns.',
        title: 'Edit filters',
      },
      toggle: eyeResetToggle(pg.filters, () => (pg.filters.value = {})),
    }),
    enumField({
      name: 'layout',
      type: "'flow' | 'sticky' | 'fill'",
      defaultValue: "'flow'",
      note: 'Layout mode: flow (natural height), sticky (pinned footer in the enclosing scrollport), or fill (bounded parent with fixed header and body-only scroll).',
      options: [
        { value: 'flow', label: 'flow' },
        { value: 'sticky', label: 'sticky' },
        { value: 'fill', label: 'fill' },
      ],
      ...eye(pg.layout),
      onChange: value =>
        stage(pg.layout, value === 'sticky' || value === 'fill' ? value : 'flow'),
      placeholder: 'flow',
      clearLabel: 'Clear layout',
    }),
    boolField({
      name: 'loading',
      defaultValue: 'false',
      note: 'Shows the spinner when there are no rows yet.',
      ...eyeFlag(pg.loading),
    }),
    {
      name: 'model',
      type: 'TableModel<T>?',
      defaultValue: '—',
      note: 'Managed mode: a createTableModel controller supplies the filter, sort, page slice, selection, and footer; the model-backed props (rows, rowId, searchValue, sortKey, sortDirection, pagination, selectedIds, allSelected, someSelected) are then ignored.',
    },
    {
      name: 'pagination',
      type: 'DataTablePagination?',
      defaultValue: '—',
      note: 'Footer config: total/pageSize/currentPage plus onPageChange gate the footer; onPageSizeChange adds the page-size selector; pageSizeOptions customizes its choices (including "all" for an All choice); labels overrides the aria labels; trailing is a snippet pinned to the row’s right edge.',
    },
    componentRatiosField({
      base: TABLE_RATIOS,
      type: 'TableRatioOverrides?',
      note: 'Table cell, dense, header, toolbar, and pagination ratios.',
      value: pg.ratios,
    }),
    {
      name: 'resetWidthsSignal',
      historyScope: 'resetWidthsText',
      type: 'number?',
      defaultValue: '0',
      editorDefaultValue: '0',
      note: 'Rising signal: each new value drops managed and persisted widths.',
      editor: 'number',
      clearable: true,
      ...eye(pg.resetWidthsText),
      onChange: value => stage(pg.resetWidthsText, value),
      toggle: eyeToggle(pg.resetWidthsText),
      placeholder: '0',
      sync: { kind: 'number' },
    },
    boolField({
      name: 'resizable',
      defaultValue: 'false',
      note: 'Draggable column resize handles.',
      ...eyeFlag(pg.resizable),
    }),
    jsonField({
      name: 'rows',
      type: 'DemoRow[]',
      note: 'Demo rows as JSON; the caller filters, sorts, and slices the current page. The eye resets to the default rows.',
      value: JSON.stringify(pg.rows.value, null, 2),
      onChange: (draft: string) => {
        const parsed = parseRowsJson(draft)
        if (parsed) {
          stage(pg.rows, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseRowsJson(draft) != null,
        invalidMessage: 'Invalid rows JSON. Use an array of demo-row objects with nine string fields.',
        title: 'Edit rows',
      },
      toggle: eyeResetToggle(pg.rows, () => (pg.rows.value = freshRows())),
    }),
    textField({
      name: 'searchAriaLabel',
      type: 'string?',
      defaultValue: "'Search'",
      note: 'Accessible name for the search field.',
      editorDefaultValue: 'Search',
      clearable: true,
      placeholder: 'Search',
      ...eye(pg.searchAriaLabel),
    }),
    jsonField({
      name: 'searchKeys',
      type: 'string[]?',
      note: 'Bindable searchable column keys; derived from searchable columns when unset. The eye applies the list.',
      value: JSON.stringify(pg.searchKeys.value ?? ['name', 'status', 'owner', 'region'], null, 2),
      onChange: (draft: string) => {
        const parsed = parseSearchKeysJson(draft)
        if (parsed) {
          stage(pg.searchKeys, parsed)
        }
      },
      dialog: {
        valid: (draft: string) => parseSearchKeysJson(draft) != null,
        invalidMessage: 'Invalid search-keys JSON. Use an array of strings.',
        title: 'Edit searchKeys',
      },
      toggle: eyeToggle(pg.searchKeys),
      sync: {
        kind: 'scriptJson',
        parseJson: parseSearchKeysValue,
        setJson: value => (pg.searchKeys.value = value as string[]),
      },
    }),
    textField({
      name: 'searchPlaceholder',
      historyScope: 'placeholder',
      type: 'string?',
      defaultValue: "'Search...'",
      note: 'Search placeholder.',
      editorDefaultValue: 'Search...',
      clearable: true,
      placeholder: 'Search...',
      ...eye(pg.placeholder),
    }),
    {
      name: 'searchValue',
      historyScope: 'query',
      type: 'string?',
      defaultValue: "''",
      editorDefaultValue: '',
      note: 'Bindable search text; filtering stays with the caller. The eye resets it to the default.',
      editor: 'text',
      clearable: true,
      ...eye(pg.query),
      onChange: value => stage(pg.query, value),
      toggle: eyeResetToggle(pg.query, () => (pg.query.value = '')),
    },
    boolField({
      name: 'selectable',
      defaultValue: 'false',
      note: 'Renders the checkbox column.',
      ...eyeFlag(pg.selectable),
    }),
    textField({
      name: 'selectAllAriaLabel',
      type: 'string?',
      defaultValue: "'Select all'",
      note: 'Accessible name for the header checkbox.',
      editorDefaultValue: 'Select all',
      clearable: true,
      placeholder: 'Select all',
      ...eye(pg.selectAllAriaLabel),
    }),
    { name: 'selectedIds', type: 'Set<string>?', defaultValue: '—', note: 'Selected row ids; managed by the caller.' },
    {
      name: 'selectionActions',
      type: 'false | { fileName?, rows? }',
      defaultValue: 'managed: on',
      note: 'Built-in Export/Clear pair: JSON of the selected rows with an optional export mapper. On by default in managed mode; opt-in in controlled mode, where Clear needs onClearSelection.',
    },
    enumField({
      name: 'selectionCountPosition',
      type: "'start' | 'end'",
      defaultValue: "'end'",
      note: 'Where the selected-count summary sits in the toolbar row.',
      options: ['start', 'end'].map(value => ({ value, label: value })),
      placeholder: 'end',
      clearLabel: 'Clear position',
      ...eye(pg.selectionCountPosition),
    }),
    boolField({
      name: 'showPagination',
      defaultValue: 'pagination configured',
      note: 'Renders the pagination footer. Unset, the footer renders only when `pagination` supplies its data and onPageChange.',
      ...eyeFlag(pg.showPagination),
    }),
    boolField({
      name: 'showSearch',
      defaultValue: 'true',
      note: 'Renders the search field.',
      ...eyeFlag(pg.showSearch),
    }),
    sizeField({
      note: 'Cell text, padding, selection count, and the table’s own column floors scale with the search, chooser, selection, and pagination chrome; numbers are icon-scale pixels.',
      ...eye(pg.size),
    }),
    boolField({
      name: 'someSelected',
      defaultValue: '—',
      note: 'Header checkbox indeterminate state. Interaction override; unset follows the selection.',
      ...eyeFlag(pg.someSelected),
    }),
    {
      name: 'sortDirection',
      type: "'asc' | 'desc'",
      defaultValue: "'asc'",
      note: 'Bindable sort direction; the eye resets it to the default; clearing restores the default.',
      editor: 'enum',
      options: [
        { value: 'asc', label: 'asc' },
        { value: 'desc', label: 'desc' },
      ],
      ...eye(pg.sortDirection),
      onChange: value => stage(pg.sortDirection, value === 'desc' ? 'desc' : 'asc'),
      placeholder: 'asc',
      clearLabel: 'Clear sort direction',
      toggle: eyeResetToggle(pg.sortDirection, () => (pg.sortDirection.value = 'asc')),
    },
    {
      name: 'sortKey',
      type: 'string?',
      defaultValue: 'null',
      note: 'Bindable active sort column. The eye resets it to the default.',
      editor: 'text',
      clearable: true,
      ...eye(pg.sortKey),
      value: pg.sortKey.value ?? '',
      onChange: value => stage(pg.sortKey, value === '' ? null : value),
      toggle: eyeResetToggle(pg.sortKey, () => (pg.sortKey.value = null)),
    },
    textField({
      name: 'storageKey',
      type: 'string?',
      defaultValue: '—',
      note: 'Persists resized widths under this key.',
      clearable: true,
      ...eye(pg.storageKey),
    }),
    textField({
      name: 'storagePrefix',
      type: 'string?',
      defaultValue: '—',
      note: 'App-owned localStorage prefix for the persisted widths; the package prefix stays the read fallback.',
      clearable: true,
      ...eye(pg.storagePrefix),
    }),
    textField({
      name: 'tableClassName',
      type: 'string?',
      defaultValue: "'min-w-0'",
      note: 'Extra classes for the table element; raise the minimum width when columns need a horizontal scroll floor.',
      editorDefaultValue: 'min-w-0',
      clearable: true,
      placeholder: 'min-w-0',
      ...eye(pg.tableClassName),
    }),
    {
      name: 'toolbar',
      type: 'Snippet<[T[], () => void]>?',
      defaultValue: '—',
      note: 'Leading toolbar content in the batch row (operational buttons); receives the selected rows and a clear-selection callback.',
    },
    {
      name: 'toolbarEnd',
      type: 'Snippet<[T[], () => void]>?',
      defaultValue: '—',
      note: 'Trailing toolbar content, after the built-in selection actions (typically Refresh).',
    },
    enumField({
      name: 'variant',
      type: "'data' | 'docs'",
      defaultValue: "'data'",
      note: 'Presentation: the paged viewer, or the static docs table with a plain wrapper, non-sticky header, and no row hover.',
      options: ['data', 'docs'].map(value => ({ value, label: value })),
      placeholder: 'data',
      clearLabel: 'Clear variant',
      ...eye(pg.variant),
    }),
    {
      name: 'onClearSelection',
      type: '() => void',
      defaultValue: '—',
      note: 'Controlled-mode handler for the built-in Clear action; managed mode clears through the model.',
    },
    {
      name: 'onFilter',
      type: '(key: string, value: string | string[] | { min?: number; max?: number } | { from?: string; to?: string }) => void',
      defaultValue: '—',
      note: 'Column-filter handler; a filterMultiple column passes its selected values as a string array, a filterRange column passes inclusive numeric bounds `{ min?, max? }`, a filterDateRange column passes inclusive ISO date bounds `{ from?, to? }`, and a filterDateTimeRange column passes inclusive ISO date-time bounds `{ from?, to? }`. Supplying it makes the table a presenter (it never filters locally), so a remote caller refilters its query.',
    },
    {
      name: 'onResetColumns',
      type: '() => void',
      defaultValue: '—',
      note: 'Reset handler; the caller also bumps resetWidthsSignal to drop resized widths.',
    },
    {
      name: 'onSearchInput',
      type: '(event: Event) => void',
      defaultValue: '—',
      note: 'Search input handler.',
    },
    {
      name: 'onSearchKeydown',
      type: '(event: KeyboardEvent) => void',
      defaultValue: '—',
      note: 'Search keydown handler.',
    },
    {
      name: 'onSort',
      type: '(key, direction) => void',
      defaultValue: '—',
      note: 'Sort handler; or bind sortKey/sortDirection.',
    },
    { name: 'onToggleAll', type: '() => void', defaultValue: '—', note: 'Select-all handler for the header checkbox.' },
    { name: 'onToggleColumn', type: '(key, checked) => void', defaultValue: '—', note: 'Column visibility handler.' },
    {
      name: 'onToggleSelection',
      type: '(id: string, checked: boolean) => void',
      defaultValue: '—',
      note: 'Row-selection handler; pair with selectedIds.',
    },
    {
      name: 'resizeAriaLabel',
      type: '(column) => string',
      defaultValue: '—',
      note: 'Accessible name for the resize handles.',
    },
    { name: 'rowId', type: '(row: T) => string', defaultValue: '—', note: 'Stable key per row.' },
    {
      name: 'rowSelectAriaLabel',
      type: '(row: T) => string',
      defaultValue: '—',
      note: 'Accessible name for each selectable row checkbox.',
    },
    {
      name: 'sortAriaLabel',
      type: '(column, direction) => string',
      defaultValue: '—',
      note: 'Accessible name for the sort buttons.',
    },
  ])

  // The seed covers every curated option; only interaction state (search text,
  // page, sort, selection, hidden columns) rides scope, so refresh the live
  // preview on those without touching the editor text.
</script>

{#snippet nameCell(row: DemoRow)}
  <strong class="font-medium text-slate-100">{row.name}</strong>
{/snippet}

{#snippet statusCell(row: DemoRow)}
  <span class="text-slate-300">{row.status}</span>
{/snippet}

{#snippet idCell(row: DemoRow)}
  <span class="font-mono text-slate-400">{row.id}</span>
{/snippet}

{#snippet ownerCell(row: DemoRow)}
  <span class="text-slate-300">{row.owner}</span>
{/snippet}

{#snippet regionCell(row: DemoRow)}
  <span class="text-slate-300">{row.region}</span>
{/snippet}

{#snippet dueCell(row: DemoRow)}
  <span class="text-slate-300">{row.due}</span>
{/snippet}

{#snippet updatedCell(row: DemoRow)}
  <span class="text-slate-300">{row.updated}</span>
{/snippet}

{#snippet amountCell(row: DemoRow)}
  <span class="font-mono text-slate-300 tabular-nums">{row.amount}</span>
{/snippet}

{#snippet notesCell(row: DemoRow)}
  <span class="text-slate-400">{row.notes}</span>
{/snippet}

{#snippet tableTrailing()}
  <span class="text-xs text-slate-400">{rowTotal} {TRAILING_SUFFIX}</span>
{/snippet}

<ShowcasePage
  {fields}
  title="DataTable"
  {code}
  {history}
  forceTabs
  scope={{
    hidden,
    pgQuery: pg.query.value,
    pgFilters: pg.filters.value,
    pgPage: pg.page,
    demoPageSize,
    pgSortKey: pg.sortKey.value,
    pgSortDirection: pg.sortDirection.value,
    pgShowSearch: pg.showSearch.value,
    pgShowPagination: pg.showPagination.value,
    pgSelectable: pg.selectable.value,
    pgDense: pg.dense.value,
    pgResizable: pg.resizable.value,
    pgPlaceholder: pg.placeholder.value,
    pgEmptyMessage: pg.emptyMessage.value,
    pgSelected: pg.selected,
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
    columnFilterHasOptions,
  }}
  sync={{ tag: 'DataTable' }}
  scopeRefresh={() => [
    pg.query.value,
    pg.filters.value,
    pg.page,
    pg.sortKey.value,
    pg.sortDirection.value,
    pg.selected,
    hidden,
    demoPageSize,
  ]}>
  <ShowcaseStage fill paneClass={stagePaneClass}>
    <DataTable
      rows={pageRows}
      columns={visibleColumns}
      rowId={row => row.id}
      searchAriaLabel={applied(pg.searchAriaLabel) || undefined}
      bind:searchValue={pg.query.value}
      searchKeys={applied(pg.searchKeys) ?? undefined}
      onSearchInput={handleSearchInput}
      {showSearch}
      searchPlaceholder={applied(pg.placeholder) || undefined}
      emptyMessage={applied(pg.emptyMessage) || undefined}
      {showPagination}
      {layout}
      chooserColumns={chooserEntries}
      chooserLabel={applied(pg.chooserLabel) || undefined}
      chooserResetLabel={applied(pg.chooserResetLabel) || undefined}
      onToggleColumn={handleToggleColumn}
      onResetColumns={handleResetColumns}
      bind:filters={
        () => (pg.filters.on ? pg.filters.value : undefined),
        value => {
          if (pg.filters.on) pg.filters.value = value
        }
      }
      onFilter={pg.filters.on ? handleFilter : undefined}
      bind:sortKey={pg.sortKey.value}
      bind:sortDirection={pg.sortDirection.value}
      pagination={{
        total: rowTotal,
        pageSize: demoPageSize,
        currentPage: pg.page,
        onPageChange: handlePageChange,
        onPageSizeChange: handlePageSizeChange,
        trailing: tableTrailing,
      }}
      {selectable}
      selectedIds={selectable ? pg.selected : undefined}
      onToggleSelection={selectable ? handleToggleSelection : undefined}
      onToggleAll={selectable ? handleToggleAll : undefined}
      allSelected={selectable
        ? pg.allSelected.on
          ? pg.allSelected.value === ''
            ? allRowsSelected
            : pg.allSelected.value === 'yes'
          : undefined
        : undefined}
      someSelected={selectable
        ? pg.someSelected.on
          ? pg.someSelected.value === ''
            ? someRowsSelected
            : pg.someSelected.value === 'yes'
          : undefined
        : undefined}
      selectAllAriaLabel={selectable ? applied(pg.selectAllAriaLabel) || undefined : undefined}
      selectionCountPosition={applied(pg.selectionCountPosition) === 'start' ? 'start' : undefined}
      rowSelectAriaLabel={selectable ? row => `Select ${row.name}` : undefined}
      {dense}
      {bordered}
      {resizable}
      resizeAriaLabel={resizable ? column => `Resize ${column.header}` : undefined}
      containerClassName={applied(pg.containerClassName) || undefined}
      tableClassName={applied(pg.tableClassName) || undefined}
      storageKey={applied(pg.storageKey) || undefined}
      storagePrefix={applied(pg.storagePrefix) || undefined}
      variant={demoVariant}
      size={demoSize}
      ratios={demoRatios}
      resetWidthsSignal={demoResetWidths}
      {loading} />
  </ShowcaseStage>
</ShowcasePage>
