<script lang="ts">
  import FieldTable, { type FieldConfig, type FieldHistoryControls } from './FieldTable.svelte'

  interface Props {
    fields: FieldConfig[]
    override?: boolean
    rowHistory?: (field: FieldConfig) => FieldHistoryControls | undefined
  }

  let { fields, override = false, rowHistory }: Props = $props()
</script>

{#snippet customValue(field: FieldConfig)}
  <span data-override>{field.name}-custom</span>
{/snippet}

<FieldTable {fields} {rowHistory} value={override ? customValue : undefined} />
