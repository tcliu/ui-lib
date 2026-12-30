<script module lang="ts">
  import { FONT_RATIO, type SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { iconOnlyBoxPx } from './Button.svelte'

  // Row class split: the structural base is fixed (icon reveal rides `group`,
  // layout and highlight sizing ride the rest), while the tunable slot carries
  // gaps, padding, rounding, and highlight. A custom `containerRowClass` or
  // `leafRowClass` replaces only its tunable default, so gap overrides never
  // fight a leftover utility and structural classes cannot be dropped. The
  // showcase page seeds its class rows from the tunable defaults.
  export const STRUCTURE_ROW_BASE_CLASS = 'group flex w-fit max-w-full items-center'
  // The fallbacks keep each class usable on its own at the `md` step; the
  // owning root's `--tree-*` vars replace them at another size.
  export const DEFAULT_CONTAINER_ROW_CLASS =
    'gap-[var(--tree-row-gap,0.5rem)] rounded-[var(--tree-row-radius,0.25rem)] py-[var(--tree-row-pad-y,0.25rem)] hover:bg-slate-800/40'
  export const DEFAULT_LEAF_ROW_CLASS =
    'gap-[var(--tree-leaf-gap,0.25rem)] rounded-[var(--tree-row-radius,0.25rem)] py-[var(--tree-row-pad-y,0.25rem)] hover:bg-slate-800/40'

  // Size scale, calibrated at the `md` default so the tree renders exactly as
  // before (14px text on a 19.25px line = `text-sm leading-snug`) and scales
  // continuously: the row text rides the dimension's font ratio with its line
  // box derived at 1.375 leading, and the caret and action buttons ride the
  // ratios that reproduce the `xs`/`sm` steps at `md` so the row stays
  // proportionate at every size.
  const LEADING_SNUG = 1.375
  export const STRUCTURE_RATIOS = {
    font: FONT_RATIO,
    caret: 0.75,
    action: 0.875,
    // The row's own chrome: the caret group's 2px gap, the action buttons' 6px
    // padding and 4px radius, the key→value 6px gap, the 1px inline-key radius,
    // the 6px inline-edit outline offset, and the depth indent (0.3rem shift +
    // 8px guide) at `md`.
    actionGap: 0.125,
    actionPad: 0.375,
    actionRadius: 0.25,
    valueGap: 0.375,
    keyRadius: 0.0625,
    outlineOffset: 0.375,
    indent: 0.3,
    indentPad: 0.5,
    // The built-in row classes: the container's 8px and the leaf's 4px gap,
    // their 4px radius and padding, and the 4px gutter step between them.
    rowGap: 0.5,
    leafGap: 0.25,
    rowPadY: 0.25,
    rowRadius: 0.25,
    gapStep: 0.25,
  }
  export type StructureRatios = typeof STRUCTURE_RATIOS
  export type StructureRatioOverrides = Partial<StructureRatios>

  // The mono text classes every tree surface shares; the `--tree-*` vars come
  // from `structureStyle` on the owning root.
  export const STRUCTURE_TEXT_CLASS = 'font-mono text-[length:var(--tree-font)] leading-[var(--tree-line)]'

  export function resolveStructureRatios(ratios?: StructureRatioOverrides) {
    const base = { ...STRUCTURE_RATIOS, ...ratios }
    return { ...base, line: base.font * LEADING_SNUG }
  }

  export function structureMetrics(size: SizeInput, ratios?: StructureRatioOverrides) {
    return dimensionMetrics(size, resolveStructureRatios(ratios))
  }

  export function structureStyle(size: SizeInput, ratios?: StructureRatioOverrides): string {
    const metrics = structureMetrics(size, ratios)
    // The leaf gutter stands in for the container's caret column: the caret
    // button's own box plus the gap difference above, so a leaf key starts at
    // the same x as a container label at the same level even when some props
    // are nested containers.
    const gutter = iconOnlyBoxPx(metrics.caret) + metrics.gapStep
    return `${sizeVarStyle('tree', metrics)};--tree-gutter:${gutter}px`
  }
</script>

<script lang="ts">
  import Self from './StructureNode.svelte'
  import Button from './Button.svelte'
  import Copyable from './Copyable.svelte'
  import StructureRowActions from './StructureRowActions.svelte'
  import FormDialog from './FormDialog.svelte'
  import LazyCodeEditor from './LazyCodeEditor.svelte'
  import Tooltip from './Tooltip.svelte'
  import CaretRightIcon from '#lib/icons/CaretRightIcon.svelte'
  import {
    type StructureEntry,
    childEntries,
    containerSummary,
    copyValue,
    inputText,
    isContainer,
    jsonPath,
    parseInputValue,
    valueClass,
    valueText,
  } from './structure-value'
  import { createInlineEdit } from './use-structure-inline-edit.svelte'
  import { createStructureObjectEditor } from './use-structure-object-editor.svelte'
  import type { StructureHistory } from './use-structure-history.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  const i18n = getI18nContext()

  interface Props {
    label: string
    value: object | unknown[]
    depth?: number
    path?: string[]
    onChange?: (path: string[], newValue: unknown) => void
    onRenameKey?: (parentPath: string[], oldKey: string, newKey: string) => void
    history?: StructureHistory
    editable?: boolean
    /** True when the parent container is an array: index labels cannot rename. */
    parentIsArray?: boolean
    /** Replaces the tunable container header row classes (gaps, padding, highlight). */
    containerRowClass?: string
    /** Replaces the tunable leaf row classes (gaps, padding, highlight). */
    leafRowClass?: string
    /** Control scale; the text and the row's inner controls follow it. */
    size?: SizeInput
    /** Partial override of the tree's size ratios. */
    ratios?: StructureRatioOverrides
  }

  let {
    label,
    value,
    depth = 0,
    path = [],
    onChange,
    onRenameKey,
    history,
    editable = true,
    parentIsArray = false,
    containerRowClass,
    leafRowClass,
    size = 'md',
    ratios,
  }: Props = $props()

  const treeMetrics = $derived(structureMetrics(size, ratios))
  const treeStyle = $derived(structureStyle(size, ratios))

  // One-shot openness from the static depth: a derived default keeps the
  // toggle override without reading a prop inside a `$state` initializer.
  let openOverride = $state<boolean | null>(null)
  const open = $derived(openOverride ?? depth === 0)

  const entries = $derived(childEntries(value))

  // Value edit, key rename, and own-label rename share one measured inline
  // field; the commit and keydown logic below interprets each field's text.
  const editValue = createInlineEdit<string>()
  const editName = createInlineEdit<string>()
  const editOwnName = createInlineEdit<boolean>()

  let measureEl = $state<HTMLSpanElement | null>(null)

  // Owned object-edit dialog lifecycle. The seed/draft are set on open and the
  // parsed document only commits on OK, so cancelling never touches live state.
  const objectEditor = createStructureObjectEditor({
    getValue: () => value,
    getPath: () => path,
    getOnChange: () => onChange,
  })

  // Each field is sized to its displayed text, so the field occupies exactly
  // that text's box and the rest of the row keeps its position; the field edits
  // the raw text (a string value's quotes are display-only).
  function startEditValue(entry: StructureEntry) {
    editValue.begin(entry.key, inputText(entry.value), measureText(valueText(entry.value)))
  }

  function startEditName(entry: StructureEntry) {
    editName.begin(entry.key, entry.key, measureText(entry.key))
  }

  function startEditOwnName() {
    editOwnName.begin(true, label, measureText(label))
  }

  function measureText(text: string): number {
    if (!measureEl) return 0
    // Sanctioned measurement (ARCHITECTURE.md, Sanctioned DOM access): the
    // inline edit needs the text's width synchronously, before the first
    // paint, so a declarative render + flush would show the field at width 0
    // for a frame. The span is invisible and cleared immediately.
    measureEl.textContent = text
    const width = measureEl.getBoundingClientRect().width
    // The span is visually hidden but still in the DOM text; clear it once
    // measured so it never leaks into textContent assertions or copying.
    measureEl.textContent = ''
    return width
  }

  function commitValue() {
    const key = editValue.key
    if (key === null || !onChange) {
      editValue.cancel()
      return
    }
    const entry = entries.find(e => e.key === key)
    if (!entry) {
      editValue.cancel()
      return
    }
    const next = parseInputValue(editValue.text)
    if (next === entry.value) {
      editValue.cancel()
      return
    }
    onChange([...path, key], next)
    editValue.cancel()
  }

  function commitName() {
    const key = editName.key
    if (key === null || !onRenameKey || Array.isArray(value)) {
      editName.cancel()
      return
    }
    const entry = entries.find(e => e.key === key)
    if (!entry) {
      editName.cancel()
      return
    }
    const next = editName.text.trim()
    if (!next || next === key) {
      editName.cancel()
      return
    }
    onRenameKey(path, key, next)
    editName.cancel()
  }

  function commitOwnName() {
    if (!onRenameKey) {
      editOwnName.cancel()
      return
    }
    const next = editOwnName.text.trim()
    if (next && next !== label) {
      onRenameKey(path.slice(0, -1), label, next)
    }
    editOwnName.cancel()
  }

  function handleValueKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitValue()
    } else if (event.key === 'Escape') {
      editValue.cancel()
    }
  }

  function handleNameKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitName()
    } else if (event.key === 'Escape') {
      editName.cancel()
    }
  }

  function handleOwnNameKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitOwnName()
    } else if (event.key === 'Escape') {
      editOwnName.cancel()
    }
  }

  function entryPath(entry: StructureEntry): string[] {
    return [...path, entry.key]
  }

  const nodeJsonPath = $derived(jsonPath(path))
</script>

<span
  bind:this={measureEl}
  class="invisible absolute font-mono text-[length:var(--tree-font)] leading-[var(--tree-line)] whitespace-pre"
  style={treeStyle}
  aria-hidden="true"></span>

<div class={STRUCTURE_TEXT_CLASS} style={treeStyle}>
  <div
    class={`${STRUCTURE_ROW_BASE_CLASS} ${containerRowClass || DEFAULT_CONTAINER_ROW_CLASS}`}
    data-structure-row={nodeJsonPath}>
    <Button
      size={treeMetrics.caret}
      variant="ghost"
      ariaLabel={open ? i18n.t('structure.collapse', { name: label }) : i18n.t('structure.expand', { name: label })}
      ariaExpanded={open}
      onClick={() => (openOverride = !open)}
      className="shrink-0">
      {#snippet icon()}
        <CaretRightIcon className="text-slate-400 transition-transform {open ? 'rotate-90' : ''}" />
      {/snippet}
    </Button>
    <span class={editOwnName.key ? 'min-w-0' : 'min-w-0 truncate'}>
      {#if label !== ''}
        {#if editOwnName.key && onRenameKey && editable}
          <input
            bind:this={editOwnName.input}
            bind:value={editOwnName.text}
            data-structure-key=""
            class="min-w-[2ch] rounded-[var(--tree-key-radius)] bg-slate-900 p-0 font-mono text-[length:var(--tree-font)] leading-[var(--tree-line)] text-slate-300 outline outline-1 outline-offset-[var(--tree-outline-offset,0.375rem)] outline-cyan-500"
            style={`width: ${editOwnName.width}px`}
            onblur={commitOwnName}
            onmousedown={e => {
              if (editOwnName.isEntryPress(e)) {
                e.preventDefault()
                editOwnName.caretToEnd()
              }
            }}
            ondblclick={e => {
              if (editOwnName.isEntryPress(e)) {
                e.preventDefault()
                editOwnName.caretToEnd()
              }
            }}
            onkeydown={handleOwnNameKeydown} />
        {:else if onRenameKey && editable && path.length > 0 && !parentIsArray}
          <button
            type="button"
            data-structure-key=""
            class="cursor-pointer rounded-[var(--tree-action-radius)] text-slate-300 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-500"
            ondblclick={e => {
              e.stopPropagation()
              startEditOwnName()
            }}
            onkeydown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                startEditOwnName()
              }
            }}>
            {label}<Tooltip {size}>{i18n.t('structure.renameHint')}</Tooltip>
          </button>
        {:else}
          <span class="text-slate-300" data-structure-key="">{label}</span>
        {/if}
        <span class="text-slate-600" data-structure-colon="">:</span>
      {/if}
      <span class="text-slate-400" data-structure-value="">{containerSummary(value)}</span>
    </span>
    <StructureRowActions
      {path}
      name={nodeJsonPath}
      copyText={copyValue(value)}
      actionSize={treeMetrics.action}
      {editable}
      {history}
      onEdit={onChange && editable ? () => objectEditor.openEditor() : undefined} />
  </div>

  {#if open}
    <div
      class={depth === 0
        ? 'ml-[var(--tree-indent)] pl-[var(--tree-indent-pad)]'
        : 'ml-[var(--tree-indent)] border-l border-slate-800 pl-[var(--tree-indent-pad)]'}>
      {#each entries as entry (entry.key)}
        {#if isContainer(entry.value)}
          <Self
            label={entry.key}
            value={entry.value as object | unknown[]}
            depth={depth + 1}
            path={entryPath(entry)}
            {onChange}
            {onRenameKey}
            {history}
            {editable}
            {containerRowClass}
            {leafRowClass}
            {size}
            {ratios}
            parentIsArray={Array.isArray(value)} />
        {:else if editValue.key === entry.key && onChange && editable}
          <div
            class={`${STRUCTURE_ROW_BASE_CLASS} ${leafRowClass || DEFAULT_LEAF_ROW_CLASS}`}
            data-structure-row={jsonPath(entryPath(entry))}>
            <span class="w-[var(--tree-gutter)] shrink-0"></span>
            <span class="shrink-0 text-slate-300" data-structure-key="">{entry.key}</span>
            <span class="shrink-0 text-slate-600" data-structure-colon="">:</span>
            <div class="flex-1">
              <input
                bind:this={editValue.input}
                bind:value={editValue.text}
                data-structure-value=""
                class="ml-[var(--tree-value-gap)] min-w-[2ch] shrink-0 rounded-[var(--tree-key-radius)] bg-slate-900 p-0 font-mono text-[length:var(--tree-font)] leading-[var(--tree-line)] outline outline-1 outline-offset-[var(--tree-outline-offset,0.375rem)] outline-cyan-500"
                style={`width: ${editValue.width}px`}
                onblur={commitValue}
                onmousedown={e => {
                  // The gesture that opened the field must not select and flash a
                  // selection before the caret is re-placed; a later double-click
                  // is left alone so it selects the text.
                  if (editValue.isEntryPress(e)) {
                    e.preventDefault()
                    editValue.caretToEnd()
                  }
                }}
                ondblclick={e => {
                  if (editValue.isEntryPress(e)) {
                    e.preventDefault()
                    editValue.caretToEnd()
                  }
                }}
                onkeydown={handleValueKeydown} />
            </div>
            <StructureRowActions
              path={entryPath(entry)}
              name={jsonPath(entryPath(entry))}
              copyText={copyValue(entry.value)}
              actionSize={treeMetrics.action}
              {editable}
              {history} />
          </div>
        {:else if editName.key === entry.key && onRenameKey && editable && !Array.isArray(value)}
          <div
            class={`${STRUCTURE_ROW_BASE_CLASS} ${leafRowClass || DEFAULT_LEAF_ROW_CLASS}`}
            data-structure-row={jsonPath(entryPath(entry))}>
            <span class="w-[var(--tree-gutter)] shrink-0"></span>
            <input
              bind:this={editName.input}
              bind:value={editName.text}
              data-structure-key=""
              class="min-w-[2ch] shrink-0 rounded-[var(--tree-key-radius)] bg-slate-900 p-0 font-mono text-[length:var(--tree-font)] leading-[var(--tree-line)] text-slate-300 outline outline-1 outline-offset-[var(--tree-outline-offset,0.375rem)] outline-cyan-500"
              style={`width: ${editName.width}px`}
              onblur={commitName}
              onmousedown={e => {
                if (editName.isEntryPress(e)) {
                  e.preventDefault()
                  editName.caretToEnd()
                }
              }}
              ondblclick={e => {
                if (editName.isEntryPress(e)) {
                  e.preventDefault()
                  editName.caretToEnd()
                }
              }}
              onkeydown={handleNameKeydown} />
            <span class="shrink-0 text-slate-600" data-structure-colon="">:</span>
            <span
              class={`ml-[var(--tree-value-gap)] ${valueClass(entry.value)}`}
              data-structure-value="">{valueText(entry.value)}</span>
            <StructureRowActions
              path={entryPath(entry)}
              name={jsonPath(entryPath(entry))}
              copyText={copyValue(entry.value)}
              actionSize={treeMetrics.action}
              {editable}
              {history} />
          </div>
        {:else}
          <div
            class={`${STRUCTURE_ROW_BASE_CLASS} ${leafRowClass || DEFAULT_LEAF_ROW_CLASS}`}
            data-structure-row={jsonPath(entryPath(entry))}>
            <span class="w-[var(--tree-gutter)] shrink-0"></span>
            {#if onRenameKey && editable && !Array.isArray(value)}
              <button
                type="button"
                data-structure-key=""
                class="shrink-0 cursor-pointer rounded-[var(--tree-action-radius)] text-slate-300 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-500"
                ondblclick={e => {
                  e.stopPropagation()
                  startEditName(entry)
                }}
                onkeydown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.stopPropagation()
                    startEditName(entry)
                  }
                }}>
                {entry.key}<Tooltip {size}>{i18n.t('structure.renameHint')}</Tooltip>
              </button>
            {:else}
              <span class="shrink-0 text-slate-300" data-structure-key="">{entry.key}</span>
            {/if}
            <span class="shrink-0 text-slate-600" data-structure-colon="">:</span>
            {#if onChange && editable}
              <!-- The hint rides the value button itself; keep the Tooltip flush
                against the value span (no whitespace between them) so it adds no
                space to the row's inline text. -->
              <button
                type="button"
                data-structure-value=""
                class="ml-[var(--tree-value-gap)] min-w-0 cursor-pointer truncate rounded-[var(--tree-action-radius)] bg-transparent text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-500"
                onclick={() => startEditValue(entry)}
                ondblclick={() => startEditValue(entry)}>
                <span class={valueClass(entry.value)}>{valueText(entry.value)}</span><Tooltip {size}>
                  {i18n.t('structure.editKey', { name: jsonPath(entryPath(entry)) })}
                </Tooltip>
              </button>
            {:else}
              <span class="ml-[var(--tree-value-gap)] min-w-0 truncate text-slate-400" data-structure-value="">
                <span class={valueClass(entry.value)}>{valueText(entry.value)}</span>
              </span>
            {/if}
            <StructureRowActions
              path={entryPath(entry)}
              name={jsonPath(entryPath(entry))}
              copyText={copyValue(entry.value)}
              actionSize={treeMetrics.action}
              {editable}
              {history}
              onEdit={onChange && editable ? () => startEditValue(entry) : undefined} />
          </div>
        {/if}
      {/each}
    </div>
  {/if}

  {#snippet objectActions()}
    <Button variant="outline" type="button" disabled={!objectEditor.valid} onClick={objectEditor.format}>
      {i18n.t('structure.format')}
    </Button>
  {/snippet}

  {#snippet objectTitle()}
    <Copyable text={nodeJsonPath} textClass="text-slate-100">
      <span>{nodeJsonPath}</span>
    </Copyable>
  {/snippet}

  {#if objectEditor.open}
    <FormDialog
      header={objectTitle}
      widthVariant="3xl"
      closeLabel={i18n.t('common.close')}
      saveLabel={i18n.t('common.ok')}
      resetLabel={i18n.t('common.reset')}
      discardTitle={i18n.t('common.discardTitle')}
      discardMessage={i18n.t('common.discardMessage')}
      discardLabel={i18n.t('common.discard')}
      confirmOnDismiss
      dirty={objectEditor.dirty}
      saveDisabled={!objectEditor.valid}
      onSave={objectEditor.save}
      onReset={objectEditor.reset}
      onClose={objectEditor.close}
      actions={objectActions}>
      <div class="flex min-h-0 flex-col gap-3">
        <LazyCodeEditor
          bind:content={objectEditor.draft}
          docType="json"
          editorAriaLabel={nodeJsonPath}
          containerClass="h-96 overflow-hidden rounded-md border border-slate-700 bg-slate-950"
          editorClass="h-full" />
        {#if !objectEditor.valid}
          <p role="alert" class="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {i18n.t('common.invalidJson')}
          </p>
        {/if}
      </div>
    </FormDialog>
  {/if}
</div>
