<script lang="ts">
  import Tabs from './Tabs.svelte'

  interface Props {
    variant?: 'segmented' | 'underline' | 'stacked'
    activePath?: string
  }

  let { variant = 'stacked', activePath }: Props = $props()

  // A plain object keeps Tabs' generic state inert: the panes read no state,
  // so the only things under test are the column layout and the pane data.
  const state = {}
</script>

{#snippet oneContent()}
  <p>one</p>
{/snippet}

{#snippet twoContent()}
  <p>two</p>
{/snippet}

{#snippet threeContent()}
  <p>three</p>
{/snippet}

<Tabs
  tabs={[
    { label: 'One', path: 'one', content: oneContent, pane: { grow: 'fill', minHeight: '7rem' } },
    { label: 'Two', path: 'two', content: twoContent, pane: { hidden: true } },
    { label: 'Three', path: 'three', content: threeContent, pane: { grow: 'shrink' } },
  ]}
  {state}
  {variant}
  {activePath}
  keepMounted />
