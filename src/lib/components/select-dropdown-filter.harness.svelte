<script lang="ts">
  import SelectDropdown from './SelectDropdown.svelte'

  interface Option {
    value: string
    label: string
  }

  const options: Option[] = [
    { value: 'one', label: 'One' },
    { value: 'two', label: 'Two' },
    { value: 'three', label: 'Three' },
  ]

  let value = $state('two')
  let disabled = $state(false)
  const buttonLabel = $derived(options.find(option => option.value === value)?.label ?? '')

  export function setDisabled(next: boolean) {
    disabled = next
  }
</script>

<SelectDropdown
  {buttonLabel}
  activeValue={value}
  ariaLabel="test"
  {disabled}
  filterable
  emptyLabel="No results"
  {options}
  onSelect={next => (value = next)} />
