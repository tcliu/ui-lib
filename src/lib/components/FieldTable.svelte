<script module lang="ts">
  // The props table's own row geometry. Its editors are the shared field
  // controls, so their line box, padding, trailer gap, and clear box come from
  // the field family defaults instead of being duplicated as table knobs; the
  // cell padding is forwarded to the inner DataTable so the layout and its
  // overlays stay in step.
  export const FIELD_TABLE_RATIOS = {
    cellPadX: 0.75,
    cellPadY: 0.5,
    gap: 0.5,
  }
  export type FieldTableRatios = typeof FIELD_TABLE_RATIOS
  export type FieldTableRatioOverrides = Partial<FieldTableRatios>
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import BaseDialog from './BaseDialog.svelte'
  import Buttons from './Buttons.svelte'
  import Button, { iconOnlyBoxPx } from './Button.svelte'
  import Checkbox from './Checkbox.svelte'
  import DataTable, { type DataTableColumn } from './DataTable.svelte'
  import LazyCodeEditor from './LazyCodeEditor.svelte'
  import NumberInput from './NumberInput.svelte'
  import SelectDropdown from './SelectDropdown.svelte'
  import TextArea from './TextArea.svelte'
  import TextInput from './TextInput.svelte'
  import { INPUT_CHROME, INPUT_METRIC_CLASS, INPUT_RATIOS } from './input-chrome'
  import { TEXT_INPUT_RATIOS } from './text-input-metrics'
  import { SELECT_RATIOS } from './select-dropdown-styles'
  import { dimensionMetrics } from './size-metrics'
  import type { SizeInput } from '#lib/size-scale.js'
  import EditIcon from '#lib/icons/EditIcon.svelte'
  import EyeIcon from '#lib/icons/EyeIcon.svelte'
  import EyeSlashIcon from '#lib/icons/EyeSlashIcon.svelte'
  import RedoIcon from '#lib/icons/RedoIcon.svelte'
  import ResetIcon from '#lib/icons/ResetIcon.svelte'
  import UndoIcon from '#lib/icons/UndoIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'

  export type FieldEditor = 'text' | 'textarea' | 'number' | 'enum' | 'size' | 'boolean' | 'options-json' | 'snippet'

  export interface FieldOption {
    value: string
    label: string
  }

  // Optional refinements for a dialog-backed Value cell. The seed comes from the
  // row's `value` and the commit from its `onChange`, so most rows need no
  // `dialog` object at all.
  export interface FieldDialog {
    // Overrides the default validity check (JSON-parse for a json docType).
    valid?: (draft: string) => boolean
    invalidMessage?: string
    // CodeEditor language; implied by the editor kind — 'json' for options-json
    // rows, 'html' for snippet rows — so it is set only to override that.
    docType?: string
    title?: string
    widthVariant?: import('svelte').ComponentProps<typeof BaseDialog>['widthVariant']
    heightClass?: string
  }

  // Standard fallback for `size` editors: pages only pass `options` to narrow
  // the list, so an option-less size row still offers the named steps.
  const SIZE_OPTIONS: FieldOption[] = [
    { value: 'xs', label: 'xs' },
    { value: 'sm', label: 'sm' },
    { value: 'md', label: 'md' },
    { value: 'lg', label: 'lg' },
    { value: 'xl', label: 'xl' },
  ]

  // Dialog-backed rows (snippet or options-json) and primitive rows with
  // toggle config: the eye toggle gates whether the value is applied at the
  // call site. A row without it renders no eye.
  export interface FieldToggle {
    enabled: boolean
    onToggle: (enabled: boolean) => void
    // Optional raw flag setter for write-back paths that restore eye state
    // without the user-facing toggle side effects (e.g. a resetToggle reset).
    setEnabled?: (enabled: boolean) => void
  }

  // Per-prop history controls a row can expose: undo and redo walk that prop's
  // own edits and reset restores its initial value, each as an undoable step.
  export interface FieldHistoryControls {
    readonly canUndo: boolean
    readonly canRedo: boolean
    readonly canReset: boolean
    undo(): void
    redo(): void
    reset(): void
  }

  export interface FieldConfig {
    name: string
    type: string
    defaultValue: string
    note: string
    editor?: FieldEditor
    options?: FieldOption[]
    placeholder?: string
    allowCustomValue?: boolean
    // NumberInput step for number editors (defaults to 1 when omitted).
    step?: number
    clearLabel?: string
    // Shows the Value editor's clear cross (text/number editors only): set it
    // whenever the row has a Value editor — clearing commits the row's literal
    // default (unset when it has none) and Reset restores the prefilled
    // default.
    clearable?: boolean
    // Baseline the editor's clear affordance compares against, and the value
    // an absent snippet attribute or a clear restores: a row's literal default
    // (the `placeholder` stands in when this is omitted, so the Default cell
    // still shows `defaultValue` verbatim). A quoted literal passes its inner
    // text here (defaultValue "'hi'" pairs with editorDefaultValue "hi") while
    // a marker default (—, locale, built-in) omits it and stays unset.
    editorDefaultValue?: string
    value?: string
    onChange?: (value: string) => void
    // Marks the row as a dialog-backed Value cell (its `value` seeds the editor
    // and its `onChange` commits); `dialog` only carries refinements.
    dialog?: FieldDialog
    // The apply/unapply eye toggle: beside the edit icon on dialog-backed
    // rows (snippet or options-json), trailing the input on primitive rows.
    toggle?: FieldToggle
    // Per-prop history scope id for reset/undo/redo; defaults to `name` when
    // omitted. Set it when the row's state lives under another key (e.g. a
    // children row backed by a `label` pair) or the page maps scope paths.
    historyScope?: string
  }

  // Column labels; each key falls back to its English default, so a partial
  // object overrides only the columns it names.
  export interface FieldTableHeaders {
    prop?: string
    type?: string
    default?: string
    value?: string
    note?: string
  }

  interface Props {
    fields: FieldConfig[]
    // Per-row Value cell override. Wins over the built-in editor mapping.
    value?: Snippet<[FieldConfig]>
    // Per-row history controller resolver; when present each editable row
    // appends Undo/Redo/Reset controls inside its Value cell.
    rowHistory?: (field: FieldConfig) => FieldHistoryControls | undefined
    headers?: FieldTableHeaders
    size?: SizeInput
    // Partial override of the props table's size ratios.
    ratios?: FieldTableRatioOverrides
  }

  let { fields, value, rowHistory, headers, size = 'md', ratios }: Props = $props()

  const i18n = getI18nContext()

  // The props table's row geometry follows the DataTable metrics it renders
  // into: the cell's 12/8px padding and the row's 8px gap at `md`. Reading them
  // here keeps the absolute area editor's insets in step with the cells.
  const resolvedRatios = $derived({ ...FIELD_TABLE_RATIOS, ...ratios })
  const fieldMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  // Minimum inline editor width (the select trigger floor): when the Value
  // cell cannot fit the editor and the history group side by side, the history
  // group wraps beneath the editor instead of overlapping it or the Note
  // column.
  const editorMinWidth = $derived(dimensionMetrics(size, { min: SELECT_RATIOS.minW }).min)
  // Shared field metrics used by the table's own overlays/spacers: they follow
  // the actual TextInput/TextArea/NumberInput defaults because the editors are
  // not forwarded table ratios.
  const inputMetrics = $derived(
    dimensionMetrics(size, {
      line: INPUT_RATIOS.line,
      padY: INPUT_RATIOS.padY,
      trailerGap: TEXT_INPUT_RATIOS.trailerGap,
      clearBox: TEXT_INPUT_RATIOS.clearBox,
    }),
  )

  // Header labels: each falls back to its English default when unset.
  const labels = $derived({
    prop: headers?.prop ?? i18n.t('showcase.prop'),
    type: headers?.type ?? i18n.t('showcase.type'),
    default: headers?.default ?? i18n.t('showcase.default'),
    value: headers?.value ?? i18n.t('showcase.value'),
    note: headers?.note ?? i18n.t('showcase.note'),
  })

  const hasValueColumn = $derived(value != null || fields.some(field => field.editor != null))

  function historyControls(field: FieldConfig): FieldHistoryControls | undefined {
    return field.editor != null ? rowHistory?.(field) : undefined
  }

  // Width of the appended Undo/Redo/Reset group, so the absolute area editor
  // and the Value cell's right inset reserve its space.
  function historyGroupWidth(field: FieldConfig): number {
    return historyControls(field) ? 3 * iconOnlyBoxPx(size) + 2 * fieldMetrics.gap : 0
  }

  function editorLabel(field: FieldConfig): string {
    const current = field.value ?? ''
    if (current === '') {
      // No meta-hint fallback: blank when the row has no placeholder.
      return field.placeholder ?? ''
    }
    return field.options?.find(option => option.value === current)?.label ?? current
  }

  // The row's literal default: `editorDefaultValue`, else the Value cell's
  // placeholder, else empty (a marker default like — / locale / built-in has
  // none). It backs the editors' clear baseline, the value clearing restores,
  // and the value an absent snippet attribute restores (`syncFieldsOf` reads
  // the same two sources).
  function literalDefault(field: FieldConfig): string {
    return field.editorDefaultValue ?? field.placeholder ?? ''
  }

  // Clearing a Value restores the row default (unsets when the row has no
  // literal default) and unapplies the eye, so the demo and the seed both
  // fall back to the default while the committed default stays visible.
  function clearValue(field: FieldConfig): void {
    field.onChange?.(literalDefault(field))
    field.toggle?.onToggle(false)
  }

  // Long text values edit through a textarea so they stay readable: a `text`
  // row whose value reaches 30 chars renders the area editor instead.
  function isLongText(field: FieldConfig): boolean {
    return (field.value ?? '').length >= 30
  }

  // Area editors stretch to fill the cell before the inline history buttons;
  // every other editor keeps its natural width so the buttons follow inline
  // when the cell has room and wrap beneath it when it does not.
  function usesAreaEditor(field: FieldConfig): boolean {
    return field.editor === 'textarea' || (field.editor === 'text' && isLongText(field))
  }

  // Natural height of the two-row area editor at the current size. An
  // absolutely-filled area cell keeps an in-flow spacer at this floor, so a
  // row whose area is its tallest content never collapses beneath it.
  function areaFloor(): number {
    return inputMetrics.line * 2 + inputMetrics.padY * 2 + 2
  }

  // Right inset the absolute area clears in a row with a toggle and/or row
  // history: the cell's right padding (12), the rendered box of the ghost
  // icon-only eye, and the appended history buttons, each separated by the
  // row gap. The box is derived from `Button` (the icon slot floored at the
  // text row height) so a row-height retune carries the inset with it instead
  // of leaving the area over a glyph.
  function areaRightInset(field: FieldConfig): number {
    let inset = fieldMetrics.cellPadX
    if (field.toggle) inset += fieldMetrics.gap + iconOnlyBoxPx(size)
    if (historyControls(field)) inset += fieldMetrics.gap + historyGroupWidth(field)
    return inset
  }

  // Shift applied to a number row's eye while its outside clear slot is empty:
  // TextInput's trailer gap plus the reserved clear box, read from the shared
  // ratio set so a retune of the field carries the pull with it. NumberInput
  // always shows its steppers in this table, so `auto` placement renders the
  // clear outside beside them.
  function numberEyePull(): number {
    return inputMetrics.trailerGap + inputMetrics.clearBox
  }

  // The slot is empty while the row's clear hides: clearable with the value
  // at the row default (TextInput's own showClear baseline; these rows are
  // never disabled or read-only).
  function numberSlotEmpty(field: FieldConfig): boolean {
    return (field.clearable ?? false) && (field.value ?? '') === literalDefault(field)
  }

  // The area editor fills its Value cell: absolute against the relative cell
  // (see the value column's `cellClass`), so it stretches with tall rows
  // instead of leaving a gap beneath it. Width rides a `max-width` calc —
  // an over-constrained `left` + `right` + `w-full` would drop the inset —
  // and `resize-none` replaces the default `resize-y`: dragging a
  // cell-filling area would desync it from the row.
  const AREA_FILL_CLASS =
    `absolute bottom-[var(--ftb-cell-pad-y)] left-0 top-[var(--ftb-cell-pad-y)] max-w-[calc(100%-var(--area-right))] ` +
    `${INPUT_CHROME} resize-none ${INPUT_METRIC_CLASS}`

  // Column shares of the table width. Both split tables (fixed header band
  // and scrolling body) render the same colgroup, so identical shares keep
  // their columns aligned regardless of content. Shares sum to 100 in both
  // forms: with a Value column, the Prop, Type, and Default shares leave room
  // for their header filter triggers and Value reserves 28% for its widest
  // inline control; without a Value column the four remaining columns rebalance
  // to fill the width. The appended Undo/Redo/Reset group wraps beneath the
  // editor when a narrow fixed-layout cell cannot fit it, so controls never
  // paint over the Note column and the shares stay balanced at the table's
  // 40rem floor.
  const columnShares: Record<string, string> = $derived(
    hasValueColumn
      ? { name: '14%', type: '16%', default: '14%', value: '28%', note: '28%' }
      : { name: '19%', type: '22%', default: '19%', value: '28%', note: '40%' },
  )

  const columns: DataTableColumn<FieldConfig>[] = $derived.by(() => {
    const list: DataTableColumn<FieldConfig>[] = [
      {
        key: 'name',
        header: labels.prop,
        cell: nameCell,
        width: columnShares.name,
        filterable: true,
        searchValue: field => field.name,
      },
      {
        key: 'type',
        header: labels.type,
        cell: typeCell,
        width: columnShares.type,
        filterable: true,
        searchValue: field => field.type,
      },
      {
        key: 'default',
        header: labels.default,
        cell: defaultCell,
        width: columnShares.default,
        filterable: true,
        // The row carries the default under `defaultValue`, not the column key.
        searchValue: field => field.defaultValue,
      },
    ]
    if (hasValueColumn) {
      // `relative` anchors the absolute area editors, so they stretch with
      // tall rows. Dropdown panels and tooltips portal to `document.body`,
      // so the positioning context never retargets them.
      list.push({
        key: 'value',
        header: labels.value,
        cell: valueCell,
        width: columnShares.value,
        cellClass: 'relative',
      })
    }
    list.push({ key: 'note', header: labels.note, cell: noteCell, width: columnShares.note })
    return list
  })

  // Owned dialog lifecycle. One dialog is open at a time; `draft` is seeded on
  // open and only committed on OK, so cancelling never touches live state.
  let dialogField = $state<FieldConfig | null>(null)
  let draft = $state('')

  function resolveContent(field: FieldConfig): string {
    return field.value ?? ''
  }

  function openDialog(field: FieldConfig) {
    draft = resolveContent(field)
    dialogField = field
  }

  function closeDialog() {
    dialogField = null
  }

  function saveDialog() {
    const field = dialogField
    if (!field) return
    // A commit that changed the text re-applies the row's eye; this is the one
    // place that knows a commit happened, so the rule does not depend on a
    // page's `onChange` (or on its sync write-back). An unchanged commit leaves
    // the eye alone: the button icon row commits a fixed glyph and keeps the
    // eye as the row's only control.
    const changed = dialogDirty
    field.onChange?.(draft)
    if (changed) field.toggle?.onToggle(true)
    dialogField = null
  }

  const dialogContent = $derived(dialogField ? resolveContent(dialogField) : '')
  const dialogDirty = $derived(draft !== dialogContent)
  const dialogTitle = $derived(dialogField?.dialog?.title ?? i18n.t('table.edit', { name: dialogField?.name ?? '' }))
  const dialogWidthVariant = $derived(dialogField?.dialog?.widthVariant ?? '3xl')
  const dialogDocType = $derived(
    dialogField?.dialog?.docType ?? (dialogField?.editor === 'options-json' ? 'json' : 'html'),
  )
  const dialogHeightClass = $derived(dialogField?.dialog?.heightClass ?? 'h-96')
  const dialogValid = $derived.by(() => {
    if (!dialogField) return true
    if (dialogField.dialog?.valid) return dialogField.dialog.valid(draft)
    if (dialogDocType === 'json') {
      try {
        JSON.parse(draft)
        return true
      } catch {
        return false
      }
    }
    return true
  })
  const dialogInvalidMessage = $derived(
    dialogField?.dialog?.invalidMessage ?? (dialogDocType === 'json' ? i18n.t('common.invalidJson') : ''),
  )
</script>

{#snippet editIcon()}
  <EditIcon />
{/snippet}

{#snippet eyeIcon()}
  <EyeIcon />
{/snippet}

{#snippet eyeSlashIcon()}
  <EyeSlashIcon />
{/snippet}

{#snippet undoIcon()}
  <UndoIcon />
{/snippet}

{#snippet redoIcon()}
  <RedoIcon />
{/snippet}

{#snippet resetIcon()}
  <ResetIcon />
{/snippet}

{#snippet textEditor(field: FieldConfig)}
  <TextInput
    value={field.value ?? ''}
    {size}
    ariaLabel={i18n.t('table.columnValue', { name: field.name })}
    placeholder={field.placeholder}
    clearable={field.clearable ?? false}
    clearLabel={field.clearLabel ?? i18n.t('table.clear', { name: field.name })}
    defaultValue={literalDefault(field)}
    onClear={() => clearValue(field)}
    oninput={event => field.onChange?.((event.target as HTMLInputElement).value)} />
{/snippet}

{#snippet textAreaEditor(field: FieldConfig)}
  <!-- Absolute against the relative Value cell: the area stretches with tall
    rows. The in-flow spacer holds the two-row floor (and the row width
    beside the eye), so short rows keep today's height and the eye never
    spills into the next column. -->
  <div
    class="flex items-start gap-[var(--ftb-gap)]"
    style={`--ftb-cell-pad-y:${fieldMetrics.cellPadY}px;--ftb-gap:${fieldMetrics.gap}px;--area-right:${areaRightInset(field)}px`}>
    <div aria-hidden="true" class="min-w-0 flex-1" style="min-height:{areaFloor()}px"></div>
    <TextArea
      value={field.value ?? ''}
      {size}
      ariaLabel={i18n.t('table.columnValue', { name: field.name })}
      placeholder={field.placeholder}
      rows={2}
      inputClass={AREA_FILL_CLASS}
      oninput={event => field.onChange?.((event.target as HTMLTextAreaElement).value)} />
    {@render applyEye(field)}
  </div>
{/snippet}

{#snippet numberEditor(field: FieldConfig)}
  <NumberInput
    value={field.value ?? ''}
    {size}
    ariaLabel={i18n.t('table.columnValue', { name: field.name })}
    placeholder={field.placeholder}
    step={field.step}
    clearable={field.clearable ?? false}
    clearLabel={field.clearLabel ?? i18n.t('table.clear', { name: field.name })}
    defaultValue={literalDefault(field)}
    onClear={() => clearValue(field)}
    oninput={event => field.onChange?.((event.target as HTMLInputElement).value)} />
{/snippet}

{#snippet enumEditor(field: FieldConfig)}
  <SelectDropdown
    buttonLabel={editorLabel(field)}
    activeValue={field.value ?? ''}
    defaultValue={literalDefault(field)}
    {size}
    ariaLabel={i18n.t('table.columnValue', { name: field.name })}
    options={field.options ?? (field.editor === 'size' ? SIZE_OPTIONS : [])}
    filterable={field.editor === 'size' ? true : undefined}
    allowCustomValue={field.editor === 'size' && field.allowCustomValue ? true : undefined}
    onSelect={next => field.onChange?.(next)}
    clearable
    clearLabel={field.clearLabel ?? i18n.t('table.clear', { name: field.name })}
    onClear={() => clearValue(field)} />
{/snippet}

{#snippet checkboxEditor(field: FieldConfig)}
  <Checkbox
    checked={field.value === 'yes'}
    {size}
    ariaLabel={i18n.t('table.columnValue', { name: field.name })}
    onChange={checked => field.onChange?.(checked ? 'yes' : 'no')} />
{/snippet}

{#snippet applyEye(field: FieldConfig)}
  {#if field.toggle}
    {@const toggleLabel = field.toggle.enabled
      ? i18n.t('table.unapply', { name: field.name })
      : i18n.t('table.apply', { name: field.name })}
    <Button
      variant="ghost"
      {size}
      icon={field.toggle.enabled ? eyeIcon : eyeSlashIcon}
      ariaLabel={toggleLabel}
      tooltip={toggleLabel}
      onClick={() => field.toggle?.onToggle(!field.toggle.enabled)} />
  {/if}
{/snippet}

{#snippet nameCell(field: FieldConfig)}
  <span class="font-mono break-words text-cyan-300">{field.name}</span>
{/snippet}

{#snippet typeCell(field: FieldConfig)}
  <span class="font-mono break-words text-slate-300">{field.type}</span>
{/snippet}

{#snippet defaultCell(field: FieldConfig)}
  <span class="font-mono break-words text-slate-400">{field.defaultValue}</span>
{/snippet}

{#snippet noteCell(field: FieldConfig)}
  <span class="text-slate-400">{field.note}</span>
{/snippet}

{#snippet historyActions(field: FieldConfig)}
  {@const row = historyControls(field)}
  {#if row}
    <div class="flex shrink-0 items-center" style={`gap:${fieldMetrics.gap}px`}>
      <Button
        variant="ghost"
        {size}
        icon={undoIcon}
        ariaLabel={i18n.t('table.undo', { name: field.name })}
        tooltip={i18n.t('table.undo', { name: field.name })}
        disabled={!row.canUndo}
        onClick={() => row.undo()} />
      <Button
        variant="ghost"
        {size}
        icon={redoIcon}
        ariaLabel={i18n.t('table.redo', { name: field.name })}
        tooltip={i18n.t('table.redo', { name: field.name })}
        disabled={!row.canRedo}
        onClick={() => row.redo()} />
      <Button
        variant="ghost"
        {size}
        icon={resetIcon}
        ariaLabel={i18n.t('table.reset', { name: field.name })}
        tooltip={i18n.t('table.reset', { name: field.name })}
        disabled={!row.canReset}
        onClick={() => row.reset()} />
    </div>
  {/if}
{/snippet}

{#snippet valueEditor(field: FieldConfig)}
  {#if value}
    {@render value(field)}
  {:else if field.editor === 'text' || field.editor === 'textarea'}
    {#if field.editor === 'textarea' || isLongText(field)}
      {@render textAreaEditor(field)}
    {:else if field.toggle}
      <div class="flex flex-wrap items-center" style={`gap:${fieldMetrics.gap}px`}>
        {@render textEditor(field)}
        {@render applyEye(field)}
      </div>
    {:else}
      {@render textEditor(field)}
    {/if}
  {:else if field.editor === 'number'}
    {#if field.toggle}
      <!-- The number editor keeps its own compact default width, so the eye
        follows it instead of hanging at the cell edge. Its outside clear slot
        is reserved inside the field even while empty, keeping the input the
        same width whether the cross shows or not; while the slot is empty the
        eye shifts over it with a `transform` — paint-only, so the layout (and
        the input width) never moves. -->
      <div class="flex flex-wrap items-center" style={`gap:${fieldMetrics.gap}px`}>
        {@render numberEditor(field)}
        <span style={numberSlotEmpty(field) ? `transform:translateX(-${numberEyePull()}px)` : undefined}>
          {@render applyEye(field)}
        </span>
      </div>
    {:else}
      {@render numberEditor(field)}
    {/if}
  {:else if field.editor === 'enum' || field.editor === 'size'}
    {#if field.toggle}
      <!-- A select trigger carries its own `min-width`, so this row wraps the
        eye under the select when a narrow cell (a phone, or a visible clear
        cross) leaves no room, instead of painting it over the Note column. -->
      <div class="flex flex-wrap items-center" style={`gap:${fieldMetrics.gap}px`}>
        {@render enumEditor(field)}
        {@render applyEye(field)}
      </div>
    {:else}
      {@render enumEditor(field)}
    {/if}
  {:else if field.editor === 'boolean'}
    {#if field.toggle}
      <div class="flex flex-wrap items-center" style={`gap:${fieldMetrics.gap}px`}>
        {@render checkboxEditor(field)}
        {@render applyEye(field)}
      </div>
    {:else}
      {@render checkboxEditor(field)}
    {/if}
  {:else if field.editor === 'options-json' || field.editor === 'snippet'}
    <div class="flex flex-wrap items-center" style={`gap:${fieldMetrics.gap}px`}>
      <Button
        variant="ghost"
        {size}
        icon={editIcon}
        ariaLabel={i18n.t('table.edit', { name: field.name })}
        tooltip={i18n.t('table.edit', { name: field.name })}
        onClick={() => openDialog(field)} />
      {@render applyEye(field)}
    </div>
  {:else}
    <span class="text-slate-500">—</span>
  {/if}
{/snippet}

{#snippet valueCell(field: FieldConfig)}
  <!-- Non-area editors let the history group wrap beneath the editor when a
    narrow cell cannot fit both; the area editor keeps the history inline
    because its absolute textarea reserves their width through `--area-right`. -->
  <div
    class={`flex min-w-0 ${usesAreaEditor(field) ? 'items-start' : 'flex-wrap items-center'}`}
    style={`--ftb-editor-min:${editorMinWidth}px;gap:${fieldMetrics.gap}px`}>
    <div class={usesAreaEditor(field) ? 'min-w-0 flex-1' : 'flex-1 min-w-[var(--ftb-editor-min)]'}>
      {@render valueEditor(field)}
    </div>
    {@render historyActions(field)}
  </div>
{/snippet}

<!-- Split header and body: the fixed band never scrolls while the body wrapper
  below takes the leftover height, so the vertical scrollbar spans body rows
  only. Both tables share the column shares above, keeping them aligned. -->
<DataTable
  variant="docs"
  rows={fields}
  rowId={field => field.name}
  {columns}
  showSearch={false}
  tableClassName="min-w-[40rem]"
  bordered={false}
  {size}
  ratios={{ padX: resolvedRatios.cellPadX, padY: resolvedRatios.cellPadY }}
  layout="fill" />

{#if dialogField}
  <!-- An action dialog, not a form dialog: the editor's primary applies the
       content, and confirming the unchanged content is still the intended
       action (it commits the seeded canonical value). So the primary stays
       enabled while the content is valid, and dismissing the editor mutates
       nothing. -->
  <BaseDialog
    title={dialogTitle}
    widthVariant={dialogWidthVariant}
    closeLabel={i18n.t('common.close')}
    onCancel={closeDialog}>
    <div class="flex min-h-0 flex-1 flex-col gap-4">
      <div tabindex="-1" class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <LazyCodeEditor
          bind:content={draft}
          docType={dialogDocType}
          editorAriaLabel={i18n.t('table.columnEditor', { name: dialogField.name })}
          containerClass={`${dialogHeightClass} overflow-hidden rounded-md border border-slate-700 bg-slate-950`}
          editorClass="h-full" />
        {#if !dialogValid && dialogInvalidMessage}
          <p role="alert" class="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {dialogInvalidMessage}
          </p>
        {/if}
      </div>
      <div class="flex-none">
        <Buttons align="right">
          <Button variant="primary" accent="cyan" onClick={saveDialog} disabled={!dialogValid}>
            {i18n.t('common.ok')}
          </Button>
          <Button variant="outline" onClick={() => (draft = dialogContent)} disabled={!dialogDirty}>
            {i18n.t('common.reset')}
          </Button>
        </Buttons>
      </div>
    </div>
  </BaseDialog>
{/if}
