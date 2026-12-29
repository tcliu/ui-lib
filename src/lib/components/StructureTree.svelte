<script lang="ts">
  import { untrack } from 'svelte'
  import StructureNode, {
    STRUCTURE_TEXT_CLASS,
    structureStyle,
    type StructureRatioOverrides,
  } from './StructureNode.svelte'
  import {
    containerSummary,
    isContainer,
    readAtPath,
    renameKeyAtPath,
    setAtPath,
    valueClass,
    valueText,
  } from './structure-value'
  import {
    changedNodePaths,
    createStructureHistory,
    structuralNodePaths,
    structureChanged,
  } from './use-structure-history.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  const i18n = getI18nContext()

  interface Props {
    value: unknown
    onChange?: (path: string[], newValue: unknown) => void
    onRenameKey?: (parentPath: string[], oldKey: string, newKey: string) => void
    editable?: boolean
    /** Replaces the tunable container header row classes (gaps, padding, highlight). */
    containerRowClass?: string
    /** Replaces the tunable leaf row classes (gaps, padding, highlight). */
    leafRowClass?: string
    /** Control scale; the tree's text and inner controls follow it. */
    size?: SizeInput
    /** Partial override of the tree's size ratios. */
    ratios?: StructureRatioOverrides
  }

  let {
    value,
    onChange,
    onRenameKey,
    editable = true,
    containerRowClass,
    leafRowClass,
    size = 'md',
    ratios,
  }: Props = $props()

  const treeStyle = $derived(structureStyle(size, ratios))

  const hasOnChange = untrack(() => onChange !== undefined)
  const hasOnRenameKey = untrack(() => onRenameKey !== undefined)
  const history = createStructureHistory({
    getValue: () => value,
    onChange: hasOnChange ? (path, next) => onChange?.(path, next) : undefined,
    onRenameKey: hasOnRenameKey
      ? (parentPath, oldKey, newKey) => onRenameKey?.(parentPath, oldKey, newKey)
      : undefined,
  })

  // Populate the edited node, every ancestor node, and every changed
  // descendant node with the transition to the new subtree, so editing a child
  // enables its parents' history and editing a container JSON populates its
  // changed children's history too. Structural edits (keys or array length)
  // clear affected descendant histories instead of carrying them across
  // positional paths, then record the surviving changes fresh.
  function recordNodeChange(path: string[], previousRoot: unknown, nextRoot: unknown) {
    const before = readAtPath(previousRoot, path).value
    const after = readAtPath(nextRoot, path).value
    if (structureChanged(before, after)) history.forgetDescendants(path)
    for (const structuralPath of structuralNodePaths(before, after, path)) {
      history.forgetDescendants(structuralPath)
    }
    for (let length = 0; length <= path.length; length += 1) {
      const prefix = path.slice(0, length)
      history.record(prefix, readAtPath(nextRoot, prefix).value)
    }
    for (const changedPath of changedNodePaths(before, after, path)) {
      history.record(changedPath, readAtPath(nextRoot, changedPath).value)
    }
  }

  function handleNodeChange(path: string[], next: unknown) {
    const previousRoot = value
    const nextRoot = setAtPath(value, path, next)
    recordNodeChange(path, previousRoot, nextRoot)
    onChange?.(path, next)
  }

  function handleNodeRename(parentPath: string[], oldKey: string, newKey: string) {
    if (onChange || onRenameKey) {
      const previousRoot = value
      const nextRoot = renameKeyAtPath(value, parentPath, oldKey, newKey)
      recordNodeChange(parentPath, previousRoot, nextRoot)
    }
    onRenameKey?.(parentPath, oldKey, newKey)
  }

  $effect(() => {
    history.sync(value)
  })
</script>

<div class={`text-slate-300 ${STRUCTURE_TEXT_CLASS}`} style={treeStyle}>
  {#if value === undefined}
    <div class="text-[length:var(--tree-font)] text-slate-400 italic">{i18n.t('structure.noContent')}</div>
  {:else if !isContainer(value)}
    <pre class={valueClass(value)}>{valueText(value)}</pre>
  {:else}
    <StructureNode
      label={containerSummary(value)}
      {value}
      depth={0}
      onChange={onChange ? handleNodeChange : undefined}
      onRenameKey={onRenameKey ? handleNodeRename : undefined}
      {history}
      {editable}
      {containerRowClass}
      {leafRowClass}
      {size}
      {ratios} />
  {/if}
</div>
