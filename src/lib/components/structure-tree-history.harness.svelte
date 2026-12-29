<script lang="ts">
  import { untrack } from 'svelte'
  import StructureTree from './StructureTree.svelte'
  import { renameKeyAtPath, setAtPath } from './structure-value'

  interface Props {
    initialValue: unknown
    onChange?: (path: string[], newValue: unknown) => void
    onRenameKey?: (parentPath: string[], oldKey: string, newKey: string) => void
    renameOnly?: boolean
  }

  let { initialValue, onChange, onRenameKey, renameOnly = false }: Props = $props()
  let value = $state(untrack(() => initialValue))

  function handleChange(path: string[], next: unknown) {
    value = setAtPath(value, path, next)
    onChange?.(path, next)
  }

  function handleRename(parentPath: string[], oldKey: string, newKey: string) {
    value = renameKeyAtPath(value, parentPath, oldKey, newKey)
    onRenameKey?.(parentPath, oldKey, newKey)
  }
</script>

<StructureTree
  {value}
  onChange={renameOnly ? undefined : handleChange}
  onRenameKey={handleRename} />
