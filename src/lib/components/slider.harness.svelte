<script lang="ts">
  import { untrack } from 'svelte'
  import Slider from './Slider.svelte'

  let {
    min = 0,
    max = 100,
    step = 1,
    initial = [40],
    disabled = false,
    readonly = false,
    snapBase,
  } = $props()

  let values = $state<number[]>(untrack(() => [...initial]))

  export function getValues() {
    return values
  }

  export function setValues(next: number[]) {
    values = [...next]
  }
</script>

<Slider
  {min}
  {max}
  {step}
  {values}
  {snapBase}
  {disabled}
  {readonly}
  ariaLabel="Amount"
  onValuesChange={next => (values = next)} />
