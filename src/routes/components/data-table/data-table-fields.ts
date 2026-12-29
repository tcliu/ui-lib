import { TABLE_RATIOS } from '#lib/components/DataTable.svelte'
import type { DataTableColumn } from '#lib/components/DataTable.svelte'
import { componentRatiosField } from '#showcase/playground/text-input-ratios.js'
import {
  boolField,
  enumField,
  jsonField,
  sizeField,
  snippetDialog,
  textField,
} from '#showcase/playground/snippet-field.js'
import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
import { eye, eyeFlag, eyeResetToggle, eyeToggle, stage } from '#showcase/playground/staged.js'
import {
  parseChooserColumnsJson,
  parseFiltersJson,
  parseRowsJson,
  parseSearchKeysJson,
  parseSearchKeysValue,
  type DemoRow,
} from './demo-snippet'
import { freshRows, type DataTablePlaygroundState } from './use-data-table-playground.svelte'

export interface DataTableFieldsContext {
  pg: DataTablePlaygroundState
  columns: DataTableColumn<DemoRow>[]
  chooserEntries: { key: string; header: string; checked: boolean }[]
  setHidden: (hidden: Set<string>) => void
}

// Each editable row declares its Value editor and its snippet write-back
// shape once; the sync table below derives from the same declarations.
// Snippet edits surface in the Value column, and `syncSeed` holds the
// regenerated seed back so the editor keeps the user's text. Interaction
// state (search text, page, total, page size) rides scope, so those rows
// have an editor but no sync entry.
export function buildDataTableFields({
  pg,
  columns,
  chooserEntries,
  setHidden,
}: DataTableFieldsContext): SyncableFieldConfig[] {
  return [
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
        if (parsed) setHidden(new Set(parsed.filter(entry => !entry.checked).map(entry => entry.key)))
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
  ]
}
