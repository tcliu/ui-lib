<script lang="ts">
  import type { Component } from 'svelte'
  import Button from './Button.svelte'
  import { copyToClipboard } from './copy-to-clipboard'
  import type { StructureHistory } from './use-structure-history.svelte'
  import CopyIcon from '#lib/icons/CopyIcon.svelte'
  import EditIcon from '#lib/icons/EditIcon.svelte'
  import RedoIcon from '#lib/icons/RedoIcon.svelte'
  import ResetIcon from '#lib/icons/ResetIcon.svelte'
  import UndoIcon from '#lib/icons/UndoIcon.svelte'
  import type { IconProps } from '#lib/icons/icon-size.js'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'

  const i18n = getI18nContext()

  interface Props {
    path: string[]
    name: string
    copyText: string
    actionSize: number
    editable?: boolean
    history?: StructureHistory
    onEdit?: () => void
  }

  let { path, name, copyText, actionSize, editable = true, history, onEdit }: Props = $props()

  interface RowAction {
    key: string
    label: string
    icon: Component<IconProps>
    disabled: boolean
    run: () => void
  }

  async function handleCopy(text: string) {
    await copyToClipboard(text, {
      copied: i18n.t('editor.toast.copied'),
      failed: i18n.t('editor.toast.copyFailed'),
    })
  }

  const actions = $derived.by((): RowAction[] => {
    const list: RowAction[] = []
    if (onEdit) {
      const edit = onEdit
      const label = i18n.t('structure.editKey', { name })
      list.push({ key: 'edit', label, icon: EditIcon, disabled: false, run: edit })
    }
    const copyLabel = i18n.t('structure.copyValue', { name })
    list.push({
      key: 'copy',
      label: copyLabel,
      icon: CopyIcon,
      disabled: false,
      run: () => void handleCopy(copyText),
    })
    if (!history?.hasHistory(path)) return list
    const undoLabel = i18n.t('structure.undoValue', { name })
    list.push({
      key: 'undo',
      label: undoLabel,
      icon: UndoIcon,
      disabled: !editable || !history.canUndo(path),
      run: () => history.undo(path),
    })
    const redoLabel = i18n.t('structure.redoValue', { name })
    list.push({
      key: 'redo',
      label: redoLabel,
      icon: RedoIcon,
      disabled: !editable || !history.canRedo(path),
      run: () => history.redo(path),
    })
    const resetLabel = i18n.t('structure.resetValue', { name })
    list.push({
      key: 'reset',
      label: resetLabel,
      icon: ResetIcon,
      disabled: !editable || !history.canReset(path),
      run: () => history.reset(path),
    })
    return list
  })
</script>

<!-- One row-action cluster, shared by every row so the edit and copy glyphs sit
  a fixed small gap apart with a common vertical center, and so a row keeps its
  height (set by the buttons) while a field is being edited. -->
<span
  class="flex shrink-0 items-center gap-[var(--tree-action-gap)] transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:hover)]:opacity-0">
  {#each actions as action (action.key)}
    <Button
      size={actionSize}
      variant="ghost"
      ariaLabel={action.label}
      tooltip={action.label}
      disabled={action.disabled}
      onClick={e => {
        e.stopPropagation()
        action.run()
      }}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
      }}
      className="bg-transparent p-[var(--tree-action-pad)] text-slate-400 hover:text-cyan-300">
      {#snippet icon()}
        <action.icon />
      {/snippet}
    </Button>
  {/each}
</span>
