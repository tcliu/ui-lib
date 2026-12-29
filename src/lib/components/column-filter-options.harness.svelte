<script lang="ts">
  import ColumnFilter from './ColumnFilter.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'

  let value = $state('us')
  let options = $state<SelectOption[]>([
    { value: 'us', label: 'United States' },
    { value: 'ca', label: 'Canada' },
  ])

  export function updateOptions(): void {
    options = [
      { value: 'us', label: 'USA' },
      { value: 'ca', label: 'Canada' },
    ]
  }
</script>

<ColumnFilter
  column="Status"
  {value}
  {options}
  onInput={next => {
    value = next
  }}
  onClear={() => {
    value = ''
  }} />
