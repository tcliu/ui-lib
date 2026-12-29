<script lang="ts">
  import AutoComplete from './AutoComplete.svelte'
  import type { SelectOption } from './SelectDropdown.svelte'
  import type { TextAlign } from './input-chrome'

  let {
    textAlign,
    onClear,
    onInput,
  }: {
    textAlign?: TextAlign
    onClear?: () => void
    onInput?: (next: string) => void
  } = $props()

  const options: SelectOption[] = [
    { value: 'us', label: 'United States' },
    { value: 'uk', label: 'United Kingdom' },
    { value: 'ca', label: 'Canada' },
  ]

  let value = $state('')
  let picked = $state('')
  let typed = $state('')

  function clearWithHandler(): void {
    onClear?.()
    value = ''
  }

  function handleInput(next: string): void {
    typed = next
    onInput?.(next)
  }
</script>

<AutoComplete
  bind:value
  {options}
  ariaLabel="Country"
  clearable
  {textAlign}
  onClear={onClear ? clearWithHandler : undefined}
  onSelect={next => (picked = next)}
  onInput={handleInput} />
<span data-testid="value">{value}</span>
<span data-testid="picked">{picked}</span>
<span data-testid="typed">{typed}</span>
