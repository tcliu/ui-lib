<script module lang="ts">
  // The toolbar's own layout rides the same axis as its buttons: the 12px
  // outer gap, the 4px button-group gap, and the 12px selection count at `md`.
  export const TOOLBAR_RATIOS = { outerGap: 0.75, groupGap: 0.25, countFont: 0.75 }
  export type GridToolbarRatios = typeof TOOLBAR_RATIOS
  export type GridToolbarRatioOverrides = Partial<GridToolbarRatios>
</script>

<script lang="ts">
  import Button from './Button.svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import type { createGridModel, HistoryState } from './use-grid-model.svelte'
  import type { createGridSelection } from './use-grid-selection.svelte'
  import TableIcon from '#lib/icons/TableIcon.svelte'
  import DeleteIcon from '#lib/icons/DeleteIcon.svelte'
  import TrimIcon from '#lib/icons/TrimIcon.svelte'
  import UndoIcon from '#lib/icons/UndoIcon.svelte'
  import RedoIcon from '#lib/icons/RedoIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  const i18n = getI18nContext()

  interface Props {
    size?: SizeInput
    // Partial override of the toolbar's layout ratios; omitted keys keep defaults.
    ratios?: GridToolbarRatioOverrides
    model: ReturnType<typeof createGridModel>
    sel: ReturnType<typeof createGridSelection>
    showHeaders: boolean
    onToggleHeaders: () => void
    editable: boolean
    hideHeaderToggle: boolean
    maxColumns?: number
    historyState: HistoryState
    onTrim: () => void
    onUndo: () => void
    onRedo: () => void
  }

  let {
    size = 'md',
    ratios,
    model,
    sel,
    showHeaders,
    onToggleHeaders,
    editable,
    hideHeaderToggle,
    maxColumns,
    historyState,
    onTrim,
    onUndo,
    onRedo,
  }: Props = $props()

  const resolvedRatios = $derived({ ...TOOLBAR_RATIOS, ...ratios })
  const toolbarMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const toolbarStyle = $derived(sizeVarStyle('gtb', toolbarMetrics))

  function mutationDisabled(disabled = false): boolean {
    return !editable || disabled
  }
</script>

<div class="flex flex-none flex-wrap items-center justify-between gap-[var(--gtb-outer-gap)]" style={toolbarStyle}>
  <div class="flex flex-wrap items-center gap-[var(--gtb-group-gap)]">
    {#if !hideHeaderToggle}
      <Button
        {size}
        ariaLabel={i18n.t('grid.toggleHeader')}
        tooltip={i18n.t('grid.toggleHeader')}
        ariaPressed={showHeaders}
        onClick={onToggleHeaders}
        disabled={!editable}>
        {#snippet icon()}
          <TableIcon />
        {/snippet}
      </Button>
    {/if}
    <Button
      {size}
      ariaLabel={i18n.t('grid.insertRowAbove')}
      tooltip={i18n.t('grid.insertRowAbove')}
      onClick={() => sel.insertRowAt(sel.actionRow, false)}
      disabled={mutationDisabled(sel.rowInsertDisabled)}>
      {#snippet icon()}
        <TableIcon variant="insertRowAbove" />
      {/snippet}
    </Button>
    <Button
      {size}
      ariaLabel={i18n.t('grid.insertRowBelow')}
      tooltip={i18n.t('grid.insertRowBelow')}
      onClick={() => (sel.noSelection ? sel.addRow() : sel.insertRowAt(sel.actionRow, true))}
      disabled={!editable}>
      {#snippet icon()}
        <TableIcon variant="insertRowBelow" />
      {/snippet}
    </Button>
    {#if maxColumns == null}
      <Button
        {size}
        ariaLabel={i18n.t('grid.insertColumnBefore')}
        tooltip={i18n.t('grid.insertColumnBefore')}
        onClick={() => sel.insertColumnAt(sel.actionCol, true)}
        disabled={mutationDisabled(sel.colInsertDisabled)}>
        {#snippet icon()}
          <TableIcon variant="insertColumnBefore" />
        {/snippet}
      </Button>
      <Button
        {size}
        ariaLabel={i18n.t('grid.insertColumnAfter')}
        tooltip={i18n.t('grid.insertColumnAfter')}
        onClick={() => (sel.noSelection ? sel.addColumn() : sel.insertColumnAt(sel.actionCol + 1, true))}
        disabled={!editable}>
        {#snippet icon()}
          <TableIcon variant="insertColumnAfter" />
        {/snippet}
      </Button>
    {/if}
    <Button
      {size}
      ariaLabel={i18n.t('grid.deleteRows')}
      tooltip={i18n.t('grid.deleteRows')}
      onClick={() => sel.deleteSelectedRows()}
      disabled={mutationDisabled(sel.selectedRows.size === 0)}>
      {#snippet icon()}
        <DeleteIcon variant="rows" />
      {/snippet}
    </Button>
    {#if maxColumns == null}
      <Button
        {size}
        ariaLabel={i18n.t('grid.deleteColumns')}
        tooltip={i18n.t('grid.deleteColumns')}
        onClick={() => sel.deleteSelectedColumns()}
        disabled={mutationDisabled(sel.selectedCols.size === 0)}>
        {#snippet icon()}
          <DeleteIcon variant="columns" />
        {/snippet}
      </Button>
    {/if}
    <Button
      {size}
      ariaLabel={i18n.t('grid.trimTrailing')}
      tooltip={i18n.t('grid.trimTrailing')}
      onClick={onTrim}
      disabled={mutationDisabled(!model.needsTrim)}>
      {#snippet icon()}
        <TrimIcon />
      {/snippet}
    </Button>
    <Button
      {size}
      ariaLabel={i18n.t('grid.undo')}
      tooltip={i18n.t('grid.undo')}
      onClick={onUndo}
      disabled={mutationDisabled(!historyState.canUndo)}>
      {#snippet icon()}
        <UndoIcon />
      {/snippet}
    </Button>
    <Button
      {size}
      ariaLabel={i18n.t('grid.redo')}
      tooltip={i18n.t('grid.redo')}
      onClick={onRedo}
      disabled={mutationDisabled(!historyState.canRedo)}>
      {#snippet icon()}
        <RedoIcon />
      {/snippet}
    </Button>
  </div>
  <span class="text-[length:var(--gtb-count-font)] text-slate-400"
    >{i18n.t('grid.rowColCount', { rows: model.rowCount, columns: model.columnCount })}</span>
</div>
