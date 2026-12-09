<script lang="ts">
  import Tabs from './Tabs.svelte'

  interface Props {
    keepMounted?: boolean
  }

  let { keepMounted = false }: Props = $props()

  // A plain object keeps Tabs' generic state inert: the panes below read no
  // state, so the only thing under test is whether their DOM survives a switch.
  const state = {}
</script>

{#snippet oneContent()}
  <p>one</p>
  <input aria-label="one input" />
{/snippet}

{#snippet twoContent()}
  <p>two</p>
{/snippet}

<Tabs
  tabs={[
    { label: 'One', path: 'one', content: oneContent },
    { label: 'Two', path: 'two', content: twoContent },
  ]}
  {state}
  {keepMounted} />
