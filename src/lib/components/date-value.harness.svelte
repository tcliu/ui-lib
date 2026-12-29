<script lang="ts">
  import { untrack } from 'svelte'
  import DateInput from './DateInput.svelte'

  let {
    time = false,
    slider = false,
    min,
    max,
    initialValue = '',
    clearable = false,
    clearLabel,
    clearPlacement,
    defaultValue,
    onClear,
  }: {
    time?: boolean
    slider?: boolean
    min?: string
    max?: string
    initialValue?: string
    clearable?: boolean
    clearLabel?: string
    clearPlacement?: 'auto' | 'inside' | 'outside'
    defaultValue?: string
    onClear?: () => void
  } = $props()

  // A controlled parent: the field's commits write back into `value`, so a
  // test can change the value the field receives from outside itself.
  let value = $state(untrack(() => initialValue))
</script>

<DateInput
  {value}
  {time}
  {slider}
  {min}
  {max}
  {clearable}
  {clearLabel}
  {clearPlacement}
  {defaultValue}
  {onClear}
  onChange={next => (value = next)} />
<span data-value>{value}</span>
