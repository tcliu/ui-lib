<script lang="ts">
  import { untrack } from 'svelte'
  import DateRange from './DateRange.svelte'

  let { slider = false, from: initialFrom = '', to: initialTo = '' }: { slider?: boolean; from?: string; to?: string } =
    $props()
  let from = $state<string | undefined>(untrack(() => initialFrom))
  let to = $state<string | undefined>(untrack(() => initialTo))
</script>

<DateRange {from} {to} {slider} onFrom={value => (from = value)} onTo={value => (to = value)} />
<span data-range>{from ?? ''} – {to ?? ''}</span>
