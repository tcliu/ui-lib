<script lang="ts">
  import Tabs from './Tabs.svelte'

  // The variant is runtime state here on purpose: the pane element must survive
  // a switch between presentations, so content a caller mounted into it (a live
  // demo instance) keeps rendering.
  let variant = $state<'stacked' | 'underline'>('stacked')

  const tabState = {}

  function toggleVariant() {
    variant = variant === 'stacked' ? 'underline' : 'stacked'
  }
</script>

{#snippet oneContent()}
  <p>one</p>
{/snippet}

{#snippet twoContent()}
  <p>two</p>
{/snippet}

<button type="button" data-toggle-variant onclick={toggleVariant}>toggle</button>
<Tabs
  tabs={[
    { label: 'One', path: 'one', content: oneContent, pane: { grow: 'shrink' as const } },
    { label: 'Two', path: 'two', content: twoContent },
  ]}
  state={tabState}
  {variant}
  keepMounted />
