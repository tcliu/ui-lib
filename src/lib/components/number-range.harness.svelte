<script lang="ts">
  import NumberRange from './NumberRange.svelte'

  let { openBounds = false } = $props()

  let from = $state<number | undefined>(100)
  let to = $state<number | undefined>(900)
  let disabled = $state(false)

  export function getRange() {
    return { from, to }
  }

  export function setRange(next: { from?: number; to?: number }) {
    from = next.from
    to = next.to
  }

  export function setInputs(next: { disabled?: boolean }) {
    if (next.disabled !== undefined) disabled = next.disabled
  }
</script>

<NumberRange
  bind:from
  bind:to
  ariaLabel="Amount"
  min={openBounds ? undefined : 0}
  max={openBounds ? undefined : 1000}
  step={10}
  {disabled} />
