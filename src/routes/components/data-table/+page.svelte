<script lang="ts">
  import DataTable from '#lib/components/DataTable.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import ShowcaseStage from '#showcase/shell/ShowcaseStage.svelte'
  import { columnFilterHasOptions } from '#lib/components/table-column-filters'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { applied } from '#showcase/playground/staged.js'
  import { buildDataTableSnippet, type DemoRow } from './demo-snippet'
  import { buildDataTableFields } from './data-table-fields'
  import { useDataTablePlayground } from './use-data-table-playground.svelte'

  const i18n = getI18nContext()

  const playground = useDataTablePlayground({
    idCell,
    nameCell,
    statusCell,
    ownerCell,
    regionCell,
    dueCell,
    updatedCell,
    amountCell,
    notesCell,
  })
  const {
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
  } = playground
  const TRAILING_SUFFIX = playground.trailingSuffix

  const code = $derived.by(() =>
    buildDataTableSnippet({
      rows: playground.pg.rows,
      showSearch: playground.pg.showSearch,
      showPagination: playground.pg.showPagination,
      layout: playground.pg.layout,
      selectable: playground.pg.selectable,
      dense: playground.pg.dense,
      resizable: playground.pg.resizable,
      loading: playground.pg.loading,
      bordered: playground.pg.bordered,
      placeholder: playground.pg.placeholder,
      emptyMessage: playground.pg.emptyMessage,
      trailing: TRAILING_SUFFIX,
      searchAriaLabel: playground.pg.searchAriaLabel,
      searchKeys: playground.pg.searchKeys,
      chooserLabel: playground.pg.chooserLabel,
      chooserResetLabel: playground.pg.chooserResetLabel,
      filters: playground.pg.filters,
      selectAllAriaLabel: playground.pg.selectAllAriaLabel,
      selectionCountPosition: playground.pg.selectionCountPosition,
      allSelected: playground.pg.allSelected,
      someSelected: playground.pg.someSelected,
      containerClassName: playground.pg.containerClassName,
      tableClassName: playground.pg.tableClassName,
      storageKey: playground.pg.storageKey,
      storagePrefix: playground.pg.storagePrefix,
      variant: playground.pg.variant,
      resetWidthsSignal: playground.pg.resetWidthsText,
      size: playground.pg.size,
      ratios: playground.pg.ratios,
    }),
  )

  const fields: SyncableFieldConfig[] = $derived.by(() =>
    buildDataTableFields({
      pg: playground.pg,
      columns: playground.columns,
      chooserEntries: playground.chooserEntries,
      setHidden: playground.setHidden,
    }),
  )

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
  <span class="text-xs text-slate-400">{playground.rowTotal} {TRAILING_SUFFIX}</span>
{/snippet}

<ShowcasePage
  {fields}
  title="DataTable"
  {code}
  history={playground.history}
  forceTabs
  scope={{
    hidden: playground.hidden,
    pgQuery: playground.pg.query.value,
    pgFilters: playground.pg.filters.value,
    pgPage: playground.pg.page,
    demoPageSize: playground.demoPageSize,
    pgSortKey: playground.pg.sortKey.value,
    pgSortDirection: playground.pg.sortDirection.value,
    pgShowSearch: playground.pg.showSearch.value,
    pgShowPagination: playground.pg.showPagination.value,
    pgSelectable: playground.pg.selectable.value,
    pgDense: playground.pg.dense.value,
    pgResizable: playground.pg.resizable.value,
    pgPlaceholder: playground.pg.placeholder.value,
    pgEmptyMessage: playground.pg.emptyMessage.value,
    pgSelected: playground.pg.selected,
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
    playground.pg.query.value,
    playground.pg.filters.value,
    playground.pg.page,
    playground.pg.sortKey.value,
    playground.pg.sortDirection.value,
    playground.pg.selected,
    playground.hidden,
    playground.demoPageSize,
  ]}>
  <ShowcaseStage fill paneClass={playground.stagePaneClass}>
    <DataTable
      rows={playground.pageRows}
      columns={playground.visibleColumns}
      rowId={row => row.id}
      searchAriaLabel={applied(playground.pg.searchAriaLabel) || undefined}
      bind:searchValue={playground.pg.query.value}
      searchKeys={applied(playground.pg.searchKeys) ?? undefined}
      onSearchInput={handleSearchInput}
      showSearch={playground.showSearch}
      searchPlaceholder={applied(playground.pg.placeholder) || undefined}
      emptyMessage={applied(playground.pg.emptyMessage) || undefined}
      showPagination={playground.showPagination}
      layout={playground.layout}
      chooserColumns={playground.chooserEntries}
      chooserLabel={applied(playground.pg.chooserLabel) || undefined}
      chooserResetLabel={applied(playground.pg.chooserResetLabel) || undefined}
      onToggleColumn={handleToggleColumn}
      onResetColumns={handleResetColumns}
      bind:filters={
        () => (playground.pg.filters.on ? playground.pg.filters.value : undefined),
        value => {
          if (playground.pg.filters.on && value) playground.pg.filters.value = value
        }
      }
      onFilter={playground.pg.filters.on ? handleFilter : undefined}
      bind:sortKey={playground.pg.sortKey.value}
      bind:sortDirection={playground.pg.sortDirection.value}
      pagination={{
        total: playground.rowTotal,
        pageSize: playground.demoPageSize,
        currentPage: playground.pg.page,
        onPageChange: handlePageChange,
        onPageSizeChange: handlePageSizeChange,
        trailing: tableTrailing,
      }}
      selectable={playground.selectable}
      selectedIds={playground.selectable ? playground.pg.selected : undefined}
      onToggleSelection={playground.selectable ? handleToggleSelection : undefined}
      onToggleAll={playground.selectable ? handleToggleAll : undefined}
      allSelected={playground.selectable
        ? playground.pg.allSelected.on
          ? playground.pg.allSelected.value === ''
            ? playground.allRowsSelected
            : playground.pg.allSelected.value === 'yes'
          : undefined
        : undefined}
      someSelected={playground.selectable
        ? playground.pg.someSelected.on
          ? playground.pg.someSelected.value === ''
            ? playground.someRowsSelected
            : playground.pg.someSelected.value === 'yes'
          : undefined
        : undefined}
      selectAllAriaLabel={playground.selectable
        ? applied(playground.pg.selectAllAriaLabel) || undefined
        : undefined}
      selectionCountPosition={applied(playground.pg.selectionCountPosition) === 'start'
        ? 'start'
        : undefined}
      rowSelectAriaLabel={playground.selectable ? row => `Select ${row.name}` : undefined}
      dense={playground.dense}
      bordered={playground.bordered}
      resizable={playground.resizable}
      resizeAriaLabel={playground.resizable ? column => `Resize ${column.header}` : undefined}
      containerClassName={applied(playground.pg.containerClassName) || undefined}
      tableClassName={applied(playground.pg.tableClassName) || undefined}
      storageKey={applied(playground.pg.storageKey) || undefined}
      storagePrefix={applied(playground.pg.storagePrefix) || undefined}
      variant={playground.demoVariant}
      size={playground.demoSize}
      ratios={playground.demoRatios}
      resetWidthsSignal={playground.demoResetWidths}
      loading={playground.loading} />
  </ShowcaseStage>
</ShowcasePage>
