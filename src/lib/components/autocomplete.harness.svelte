<script lang="ts">
  import AutoComplete from './AutoComplete.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'
  import type { TextAlign } from './TextInput.svelte'

  let { textAlign }: { textAlign?: TextAlign } = $props()

  const options: SelectOption[] = [
    { value: 'us', label: 'United States' },
    { value: 'uk', label: 'United Kingdom' },
    { value: 'ca', label: 'Canada' },
  ]

  let value = $state('')
  let picked = $state('')
  let typed = $state('')
</script>

<AutoComplete
  bind:value
  {options}
  ariaLabel="Country"
  clearable
  {textAlign}
  onSelect={next => (picked = next)}
  onInput={next => (typed = next)} />
<span data-testid="value">{value}</span>
<span data-testid="picked">{picked}</span>
<span data-testid="typed">{typed}</span>
