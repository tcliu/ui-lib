// Show-code source for the DataTable demo section. Pure string building over the
// playground form state: the section regenerates the editor text from this, so
// the editor always shows the markup behind the demo above. Scope-driven lines
// stay symbolic; the curated form options are baked in as literals.
// Single-quoted lines throughout: backticks and ${} inside them stay literal,
// so no escaping.

import {
  boolAttrLine,
  enumAttrLine,
  escapeText,
  sizeAttrLine,
  textAttrLine,
  type TriState,
} from '#showcase/playground/snippet-build.js'
import { stageStaticCloseLines, stageStaticOpenLines, STAGE_ROW_FILL } from '#showcase/shell/resizable-stage.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { TableRatioOverrides } from '#lib/components/DataTable.svelte'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import {
  canonicalDate,
  canonicalDateTime,
  isColumnFilterActive,
  type ColumnFilterMode,
  type ColumnFilterValue,
  type ColumnFilters,
  type DateRangeFilter,
  type NumberRangeFilter,
} from '#lib/components/table-column-filters'

// Validate unknown data into a search-key list (every entry a string).
// Returns null for anything else, so the dialog and parse-back apply only
// well-shaped lists.
export function parseSearchKeysValue(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(entry => typeof entry === 'string')) {
    return null
  }
  return [...value]
}

// Parse a search-keys editor draft (a JSON array of strings). Returns null
// for anything else, so the dialog can block OK and explain instead of
// applying half-shaped data.
export function parseSearchKeysJson(text: string): string[] | null {
  try {
    return parseSearchKeysValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Validate unknown data into chooser entries against the demo's canonical
// columns: the same key set with canonical headers, in any order, with any
// checked combination. Headers derive from the column defs, so a draft with
// renamed headers or unknown keys returns null and the dialog blocks OK
// instead of applying a shape the demo cannot reproduce exactly.
export function parseChooserColumnsValue(
  value: unknown,
  canonical: { key: string; header: string }[],
): { key: string; header: string; checked: boolean }[] | null {
  if (!Array.isArray(value) || value.length !== canonical.length) {
    return null
  }
  const headersByKey = new Map(canonical.map(column => [column.key, column.header]))
  const seen = new Set<string>()
  const out: { key: string; header: string; checked: boolean }[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return null
    }
    const { key, header, checked } = entry as { key?: unknown; header?: unknown; checked?: unknown }
    if (typeof key !== 'string' || typeof header !== 'string' || typeof checked !== 'boolean') {
      return null
    }
    if (headersByKey.get(key) !== header || seen.has(key)) {
      return null
    }
    seen.add(key)
    out.push({ key, header, checked })
  }
  return out
}

// Parse a chooser-columns editor draft (a JSON array of
// `{ key, header, checked }` objects over the canonical columns). Returns null
// for anything else, so the dialog can block OK and explain instead of
// applying half-shaped data.
export function parseChooserColumnsJson(
  text: string,
  canonical: { key: string; header: string }[],
): { key: string; header: string; checked: boolean }[] | null {
  try {
    return parseChooserColumnsValue(JSON.parse(text), canonical)
  } catch {
    return null
  }
}

// Stage pane classes: the default and fill stages take the full bounded tabbed
// Demo pane (DataTable always requests tabs), so the table root fills it and
// the body shrinks below its cap until the pagination footer fits; `fill` is
// bounded by the table's own flex root. `sticky` uses a block pane so its
// natural-height table lets the Demo pane scroll and the footer visibly pins;
// the shared footer, scrollport, and layout spacing stay the component's.
export const TABLE_STAGE_PANE = 'h-full w-full flex flex-col [&>div]:flex-auto [&>div]:min-h-0'
export const TABLE_STAGE_PANE_FILL = 'h-full w-full flex flex-col'
export const TABLE_STAGE_PANE_STICKY = 'h-full w-full'

export interface DemoRow {
  id: string
  name: string
  status: string
  owner: string
  region: string
  due: string
  updated: string
  amount: string
  notes: string
}

// One distinct demo name per row, so the table exercises four pages of unique
// records at the default page size.
const DEMO_NAMES = [
  'Catalog',
  'Editor',
  'Viewer',
  'Sync',
  'Archive',
  'Portal',
  'Ledger',
  'Billing',
  'Invoicing',
  'Payments',
  'Receipts',
  'Refunds',
  'Disputes',
  'Settlements',
  'Clearing',
  'Treasury',
  'Custody',
  'Collateral',
  'Margin',
  'Exposure',
  'Limits',
  'Compliance',
  'Audit',
  'Reporting',
  'Analytics',
  'Dashboard',
  'Insights',
  'Forecast',
  'Budget',
  'Planning',
  'Procurement',
  'Inventory',
  'Warehouse',
  'Shipping',
  'Tracking',
  'Routing',
  'Dispatch',
  'Fulfillment',
  'Orders',
  'Checkout',
  'Pricing',
  'Discounts',
  'Subscriptions',
  'Renewals',
  'Trials',
  'Onboarding',
  'Identity',
  'Access',
  'Roles',
  'Permissions',
  'Sessions',
  'Notifications',
  'Messaging',
  'Inbox',
  'Threads',
  'Comments',
  'Reactions',
  'Publishing',
  'Drafts',
  'Reviews',
  'Approvals',
  'Workflows',
  'Automations',
  'Integrations',
  'Webhooks',
  'Connectors',
  'Imports',
  'Exports',
  'Backups',
  'Recovery',
  'Monitoring',
  'Alerts',
  'Incidents',
  'Support',
  'Knowledge',
]

// Distinct owners, regions, and notes so the wider demo table shows varied
// content per column; indexed modulo their length, so rows stay deterministic.
const DEMO_OWNERS = [
  'Avery Chen',
  'Jordan Ellis',
  'Priya Nair',
  'Mateo Silva',
  'Hannah Weber',
  'Noah Okafor',
  'Sofia Rossi',
  'Liam Park',
]
const DEMO_REGIONS = ['EMEA', 'AMER', 'APAC', 'LATAM']
const DEMO_NOTES = [
  'Quarterly reconciliation pending',
  'Awaiting vendor confirmation',
  'Migrated from the legacy ledger',
  'Reviewed by compliance',
  'Renewal window opens next month',
  'Invoice batch ready to send',
]

// Parse a currency-formatted amount cell ("$1,234.56") to a finite number for
// the Amount column's numeric range filter; anything unparseable reads as null.
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[^0-9.-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') {
    return null
  }
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

// Default demo rows shared by the page and the snippet so the static demo and
// the Show-code source start from the same data.
export const DEFAULT_ROWS: DemoRow[] = DEMO_NAMES.map((name, index) => {
  const n = index + 1
  const month = String((index % 12) + 1).padStart(2, '0')
  const day = String((index % 28) + 1).padStart(2, '0')
  const hour = String(index % 24).padStart(2, '0')
  const minute = String((index * 7) % 60).padStart(2, '0')
  return {
    id: `p${n}`,
    name,
    status: n % 3 === 0 ? 'Draft' : 'Active',
    owner: DEMO_OWNERS[index % DEMO_OWNERS.length],
    region: DEMO_REGIONS[index % DEMO_REGIONS.length],
    due: `2026-${month}-${day}`,
    updated: `2026-${month}-${day}T${hour}:${minute}:00`,
    amount: `$${((n * 1234.56) % 100000).toFixed(2)}`,
    notes: DEMO_NOTES[index % DEMO_NOTES.length],
  }
})

// Validate unknown data into a demo-row list (every entry exactly the shape the
// snippet builder emits: nine string properties). Returns null for anything
// else, so the dialog and commit apply only well-shaped lists that round-trip
// exactly.
export function parseRowsValue(value: unknown): DemoRow[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const out: DemoRow[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return null
    }
    const record = entry as Record<string, unknown>
    const keys = Object.keys(record)
    if (
      keys.length !== 9 ||
      typeof record.id !== 'string' ||
      typeof record.name !== 'string' ||
      typeof record.status !== 'string' ||
      typeof record.owner !== 'string' ||
      typeof record.region !== 'string' ||
      typeof record.due !== 'string' ||
      typeof record.updated !== 'string' ||
      typeof record.amount !== 'string' ||
      typeof record.notes !== 'string'
    ) {
      return null
    }
    out.push({
      id: record.id,
      name: record.name,
      status: record.status,
      owner: record.owner,
      region: record.region,
      due: record.due,
      updated: record.updated,
      amount: record.amount,
      notes: record.notes,
    })
  }
  return out
}

// Parse a rows editor draft (a JSON array of demo-row objects). Returns null
// for anything else, so the dialog can block OK and explain instead of applying
// half-shaped data.
export function parseRowsJson(text: string): DemoRow[] | null {
  try {
    return parseRowsValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Filter modes of the demo's filterable columns, shared with the parser so a
// draft cannot apply a shape the demo's columns cannot reproduce.
export const DEMO_FILTER_MODES: Record<string, ColumnFilterMode> = {
  name: 'text',
  status: 'multiple',
  owner: 'text',
  region: 'multiple',
  due: 'date',
  updated: 'datetime',
  amount: 'number',
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseNumberRangeFilter(entry: Record<string, unknown>): NumberRangeFilter | null {
  if (!Object.keys(entry).every(key => key === 'min' || key === 'max')) {
    return null
  }
  const out: NumberRangeFilter = {}
  for (const key of ['min', 'max'] as const) {
    const bound = entry[key]
    if (bound === undefined) {
      continue
    }
    if (typeof bound !== 'number' || !Number.isFinite(bound)) {
      return null
    }
    out[key] = bound
  }
  return out
}

function parseDateRangeFilter(
  entry: Record<string, unknown>,
  mode: 'date' | 'datetime',
): DateRangeFilter | null {
  if (!Object.keys(entry).every(key => key === 'from' || key === 'to')) {
    return null
  }
  const out: DateRangeFilter = {}
  for (const key of ['from', 'to'] as const) {
    const bound = entry[key]
    if (bound === undefined) {
      continue
    }
    if (typeof bound !== 'string') {
      return null
    }
    const canonical = mode === 'date' ? canonicalDate(bound) : canonicalDateTime(bound)
    if (canonical !== bound) {
      return null
    }
    out[key] = bound
  }
  return out
}

function parseFilterValue(entry: unknown, mode: ColumnFilterMode): ColumnFilterValue | null {
  switch (mode) {
    case 'text':
      return typeof entry === 'string' ? entry : null
    case 'multiple':
      return Array.isArray(entry) && entry.every(item => typeof item === 'string')
        ? [...entry]
        : null
    case 'number':
      return isPlainRecord(entry) ? parseNumberRangeFilter(entry) : null
    case 'date':
    case 'datetime':
      return isPlainRecord(entry) ? parseDateRangeFilter(entry, mode) : null
  }
}

// Parse a column-filter map against the demo's filter modes: text for single
// columns, string arrays for multi-value columns, finite `{ min?, max? }`
// bounds for numeric ranges, strict ISO days for date ranges, and strict ISO
// date-time instants for date-time ranges. Anything else returns null so the
// dialog can refuse it.
export function parseFiltersValue(value: unknown): ColumnFilters | null {
  if (!isPlainRecord(value)) {
    return null
  }
  const out: ColumnFilters = {}
  for (const [key, entry] of Object.entries(value)) {
    if (!Object.hasOwn(DEMO_FILTER_MODES, key)) {
      return null
    }
    const parsed = parseFilterValue(entry, DEMO_FILTER_MODES[key])
    if (parsed === null) {
      return null
    }
    out[key] = parsed
  }
  return out
}

export function parseFiltersJson(text: string): ColumnFilters | null {
  try {
    return parseFiltersValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Merge one column filter emission into the demo map, dropping the key when
// its value is blank (the cleared default) so clearing a filter never leaves a
// blank entry behind in the caller's filter state.
export function updateDemoFilter(
  filters: ColumnFilters,
  key: string,
  value: ColumnFilterValue,
): ColumnFilters {
  const next = { ...filters }
  if (isColumnFilterActive(value)) {
    next[key] = value
  } else {
    delete next[key]
  }
  return next
}

export interface DataTableSnippetState {
  rows: Staged<DemoRow[]>
  showSearch: Staged<TriState>
  showPagination: Staged<TriState>
  layout: Staged<string>
  selectable: Staged<TriState>
  dense: Staged<TriState>
  resizable: Staged<TriState>
  loading: Staged<TriState>
  bordered: Staged<TriState>
  placeholder: Staged<string>
  emptyMessage: Staged<string>
  trailing: string
  searchAriaLabel: Staged<string>
  // Eye toggle for the optional search-keys list: off omits the prop and its
  // seed (the committed list stays in the dialog).
  searchKeys: Staged<string[] | null>
  chooserLabel: Staged<string>
  chooserResetLabel: Staged<string>
  filters: Staged<ColumnFilters>
  selectAllAriaLabel: Staged<string>
  selectionCountPosition: Staged<string>
  allSelected: Staged<TriState>
  someSelected: Staged<TriState>
  containerClassName: Staged<string>
  tableClassName: Staged<string>
  storageKey: Staged<string>
  storagePrefix: Staged<string>
  variant: Staged<string>
  resetWidthsSignal: Staged<string>
  size: Staged<string>
  ratios?: Staged<TableRatioOverrides>
}

// Element text for the trailing span below.

// A leading `<script>` block ends at the first `</script` sequence, so escape
// `<` in an embedded JSON literal; JSON's own escapes already cover quotes,
// backslashes, and newlines.
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003C')
}

export function buildDataTableSnippet({
  rows,
  showSearch,
  showPagination,
  layout,
  selectable,
  dense,
  resizable,
  loading,
  bordered,
  placeholder,
  emptyMessage,
  trailing,
  searchAriaLabel,
  searchKeys,
  chooserLabel,
  chooserResetLabel,
  filters,
  selectAllAriaLabel,
  selectionCountPosition,
  allSelected,
  someSelected,
  containerClassName,
  tableClassName,
  storageKey,
  storagePrefix,
  variant,
  resetWidthsSignal,
  size,
  ratios,
}: DataTableSnippetState): string {
  const paneClass =
    layout.on && layout.value === 'fill'
      ? TABLE_STAGE_PANE_FILL
      : layout.on && layout.value === 'sticky'
        ? TABLE_STAGE_PANE_STICKY
        : TABLE_STAGE_PANE
  // A rising widths-reset signal: emitted only while a positive integer, so
  // the cleared form applies no overrides.
  const resetSignal = Number.parseInt(resetWidthsSignal.value, 10)
  const lines = [
    '<script>',
    '  const rows = [',
    // JSON.stringify keeps a row round-trippable: a user-edited value with an
    // apostrophe, a backslash, or a newline can never break the script.
    ...rows.value.map(row => `    ${scriptJson(row)},`),
    '  ]',
    '  function parseAmount(text) {',
    "    const cleaned = text.replace(/[^0-9.-]/g, '')",
    "    if (cleaned === '' || cleaned === '-' || cleaned === '.') return null",
    '    const value = Number(cleaned)',
    '    return Number.isFinite(value) ? value : null',
    '  }',
    '  function collectFilterOptions(rows, column) {',
    '    const seen = new Set()',
    '    for (const row of rows) {',
    '      const value = column.searchValue ? column.searchValue(row) : row[column.key]',
    "      const text = value === null || value === undefined ? '' : String(value)",
    "      if (text !== '') seen.add(text)",
    '    }',
    '    return [...seen]',
    '      .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))',
    '      .slice(0, 50)',
    '  }',
    '  const baseColumns = [',
    "    { key: 'id', header: 'ID', sortable: true, minWidth: '5rem', sticky: 'left', cell: idCell },",
    "    { key: 'name', header: 'Name', sortable: true, searchable: true, filterable: true, minWidth: '10rem', cell: nameCell },",
    "    { key: 'status', header: 'Status', searchable: true, filterable: true, filterMultiple: true, minWidth: '8rem', cell: statusCell },",
    "    { key: 'owner', header: 'Owner', sortable: true, searchable: true, filterable: true, minWidth: '10rem', cell: ownerCell },",
    "    { key: 'region', header: 'Region', searchable: true, filterable: true, filterMultiple: true, minWidth: '8rem', cell: regionCell },",
    "    { key: 'due', header: 'Due', sortable: true, filterable: true, filterDateRange: true, minWidth: '11rem', cell: dueCell },",
    "    { key: 'updated', header: 'Updated', sortable: true, filterable: true, filterDateTimeRange: true, minWidth: '13rem', cell: updatedCell },",
    "    { key: 'amount', header: 'Amount', sortable: true, num: true, minWidth: '7rem', cellClass: 'text-right', cell: amountCell, sortValue: row => parseAmount(row.amount), filterable: true, filterRange: true, filterNumber: row => parseAmount(row.amount) },",
    "    { key: 'notes', header: 'Notes', filterable: true, filterOptions: [], minWidth: '18rem', sticky: 'right', cell: notesCell },",
    '  ]',
    '  const columns = baseColumns.map(column =>',
    '    column.filterable && columnFilterHasOptions(column) && column.filterOptions === undefined',
    '      ? { ...column, filterOptions: collectFilterOptions(rows, column) }',
    '      : column,',
    '  )',
    ...(searchKeys.value && searchKeys.on ? [`  let searchKeys = $state(${scriptJson(searchKeys.value)});`] : []),
    '</script>',
    '{#snippet nameCell(row)}',
    '  <strong class="font-medium text-slate-100">{row.name}</strong>',
    '{/snippet}',
    '{#snippet statusCell(row)}',
    '  <span class="text-slate-300">{row.status}</span>',
    '{/snippet}',
    '{#snippet idCell(row)}',
    '  <span class="font-mono text-slate-400">{row.id}</span>',
    '{/snippet}',
    '{#snippet ownerCell(row)}',
    '  <span class="text-slate-300">{row.owner}</span>',
    '{/snippet}',
    '{#snippet regionCell(row)}',
    '  <span class="text-slate-300">{row.region}</span>',
    '{/snippet}',
    '{#snippet dueCell(row)}',
    '  <span class="text-slate-300">{row.due}</span>',
    '{/snippet}',
    '{#snippet updatedCell(row)}',
    '  <span class="text-slate-300">{row.updated}</span>',
    '{/snippet}',
    '{#snippet amountCell(row)}',
    '  <span class="font-mono text-slate-300 tabular-nums">{row.amount}</span>',
    '{/snippet}',
    '{#snippet notesCell(row)}',
    '  <span class="text-slate-400">{row.notes}</span>',
    '{/snippet}',
    ...(trailing
      ? [
          '{#snippet tableTrailing()}',
          `  <span class="text-xs text-slate-400">{visibleTotal(rows, pgQuery, pgFilters)} ${escapeText(trailing)}</span>`,
          '{/snippet}',
        ]
      : []),
    ...stageStaticOpenLines('', paneClass, STAGE_ROW_FILL),
    '    <DataTable',
    '      rows={visibleRows(rows, pgQuery, pgFilters, pgSortKey, pgSortDirection, pgPage, demoPageSize)}',
    '      columns={columns.filter(column => !hidden.has(column.key))}',
    '      rowId={row => row.id}',
    ...(showSearch.on && showSearch.value === 'no'
      ? []
      : [
          ...textAttrLine('searchAriaLabel', searchAriaLabel, '      '),
          '      bind:searchValue={pgQuery}',
          ...(searchKeys.value && searchKeys.on ? ['      searchKeys={searchKeys}'] : []),
          '      onSearchInput={handleSearchInput}',
        ]),
    ...boolAttrLine('showSearch', showSearch, 'yes', '      '),
    ...textAttrLine('searchPlaceholder', placeholder, '      '),
    ...textAttrLine('emptyMessage', emptyMessage, '      '),
    ...boolAttrLine('showPagination', showPagination, '', '      '),
    ...enumAttrLine('layout', layout, 'flow', '      '),
    '      chooserColumns={columns.map(column => ({ key: column.key, header: column.header, checked: !hidden.has(column.key) }))}',
    ...textAttrLine('chooserLabel', chooserLabel, '      '),
    ...textAttrLine('chooserResetLabel', chooserResetLabel, '      '),
    '      onToggleColumn={handleToggleColumn}',
    '      onResetColumns={handleResetColumns}',
    ...(filters.on ? ['      bind:filters={pgFilters}', '      onFilter={handleFilter}'] : []),
    '      bind:sortKey={pgSortKey}',
    '      bind:sortDirection={pgSortDirection}',
    '      pagination={{',
    '        total: visibleTotal(rows, pgQuery, pgFilters),',
    '        pageSize: demoPageSize,',
    '        currentPage: pgPage,',
    '        onPageChange: handlePageChange,',
    '        onPageSizeChange: handlePageSizeChange,',
    ...(trailing ? ['        trailing: tableTrailing,'] : []),
    '      }}',
    ...boolAttrLine('selectable', selectable, 'no', '      '),
    ...(selectable.on && selectable.value === 'yes'
      ? [
          '      selectedIds={pgSelected}',
          '      onToggleSelection={(id, checked) => (pgSelected = toggleSelection(pgSelected, id, checked))}',
          '      onToggleAll={() => (pgSelected = toggleAllSelected(pgSelected, rows.map(row => row.id)))}',
          ...(allSelected.on
            ? allSelected.value === ''
              ? ['      allSelected={pgSelected.size > 0 && pgSelected.size === rows.length}']
              : boolAttrLine('allSelected', allSelected, '', '      ')
            : []),
          ...(someSelected.on
            ? someSelected.value === ''
              ? ['      someSelected={pgSelected.size > 0 && pgSelected.size < rows.length}']
              : boolAttrLine('someSelected', someSelected, '', '      ')
            : []),
          ...textAttrLine('selectAllAriaLabel', selectAllAriaLabel, '      '),
          '      rowSelectAriaLabel={row => `Select ${row.name}`}',
        ]
      : []),
    ...enumAttrLine('selectionCountPosition', selectionCountPosition, 'end', '      '),
    ...boolAttrLine('dense', dense, 'no', '      '),
    ...boolAttrLine('bordered', bordered, 'yes', '      '),
    ...boolAttrLine('resizable', resizable, 'no', '      '),
    ...(resizable.on && resizable.value === 'yes'
      ? ['      resizeAriaLabel={column => `Resize ${column.header}`}']
      : []),
    ...boolAttrLine('loading', loading, 'no', '      '),
    ...textAttrLine('containerClassName', containerClassName, '      '),
    ...textAttrLine('tableClassName', tableClassName, '      '),
    ...textAttrLine('storageKey', storageKey, '      '),
    ...textAttrLine('storagePrefix', storagePrefix, '      '),
    // The variant row prefills its `data` default; the builder omits it.
    ...enumAttrLine('variant', variant, 'data', '      '),
    // The size row prefills its component default in the Value column; the
    // builder omits the default so Show-code stays minimal.
    ...sizeAttrLine(size, '      '),
    ...(ratios ? ratiosAttrLine(ratios, '      ') : []),
    ...(resetWidthsSignal.on && Number.isInteger(resetSignal) && resetSignal > 0
      ? [`      resetWidthsSignal={${resetSignal}}`]
      : []),
    '    />',
    ...stageStaticCloseLines(''),
  ]
  return lines.join('\n')
}
