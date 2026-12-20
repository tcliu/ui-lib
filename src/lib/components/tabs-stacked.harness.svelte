<script lang="ts">
  import Tabs from './Tabs.svelte'

  interface Props {
    variant?: 'segmented' | 'underline' | 'stacked' | 'footer'
    activePath?: string
    keepMounted?: boolean
    // A controlled caller decides whether a reported click moves the selection.
    onSelect?: (path: string) => void
  }

  let { variant = 'stacked', activePath, keepMounted = true, onSelect }: Props = $props()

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

{#snippet fourContent()}
  <p>four</p>
{/snippet}

<Tabs
  tabs={[
    { label: 'One', path: 'one', content: oneContent, pane: { grow: 'fill', minHeight: '7rem' } },
    { label: 'Two', path: 'two', content: twoContent, pane: { hidden: true } },
    { label: 'Three', path: 'three', content: threeContent, pane: { grow: 'shrink' } },
    // No pane data: the `auto` grow default with no inline floor.
    { label: 'Four', path: 'four', content: fourContent },
  ]}
  {state}
  {variant}
  {activePath}
  {onSelect}
  keepMounted={keepMounted} />
