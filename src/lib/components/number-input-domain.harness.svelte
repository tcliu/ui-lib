<script lang="ts">
  import NumberInput from './NumberInput.svelte'

  let value = $state('100')
  let min = $state<number | undefined>(undefined)
  let max = $state<number | undefined>(undefined)
  let step = $state<number | undefined>(1)

  export function setDomain(next: { min?: number; max?: number; step?: number }) {
    min = next.min
    max = next.max
    step = next.step
  }

  export function setValue(next: string) {
    value = next
  }
</script>

<NumberInput bind:value {min} {max} {step} slider ariaLabel="qty" />
