<script lang="ts">
  import { onMount } from 'svelte'
  import { useDataTablePlayground } from './use-data-table-playground.svelte'
  import type { DemoRow } from './demo-snippet'

  interface Props {
    // Hands the composable to the test. It is built during component init so
    // it registers its effects and teardown with this harness.
    ready: (playground: ReturnType<typeof useDataTablePlayground>) => void
  }

  let { ready }: Props = $props()

  const playground = useDataTablePlayground({
    idCell: cell,
    nameCell: cell,
    statusCell: cell,
    ownerCell: cell,
    regionCell: cell,
    dueCell: cell,
    updatedCell: cell,
    amountCell: cell,
    notesCell: cell,
  })

  // Connect every derived the test reads as a standalone value.
  $effect(() => {
    void playground.rowTotal
    void playground.pageRows
    void playground.visibleColumns
    void playground.chooserEntries
    void playground.allRowsSelected
    void playground.someRowsSelected
    void playground.demoPageSize
    void playground.stagePaneClass
  })

  onMount(() => ready(playground))
</script>

{#snippet cell(row: DemoRow)}
  {row.name}
{/snippet}
