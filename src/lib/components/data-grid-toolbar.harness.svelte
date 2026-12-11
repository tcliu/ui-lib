<script lang="ts">
  import DataGrid from './DataGrid.svelte'

  interface Props {
    value?: string[][]
    onChange?: (rows: string[][]) => void
    editable?: boolean
    showHeaders?: boolean
    hideHeaderToggle?: boolean
    maxColumns?: number
    initialColumnWidths?: string[]
  }

  let {
    value = [
      ['Name', 'Amount'],
      ['alpha', '100'],
    ],
    onChange,
    editable = true,
    showHeaders = true,
    hideHeaderToggle = false,
    maxColumns,
    initialColumnWidths = ['120', '120'],
  }: Props = $props()
</script>

<DataGrid {value} {onChange} {editable} {showHeaders} {hideHeaderToggle} {maxColumns} {initialColumnWidths} />
