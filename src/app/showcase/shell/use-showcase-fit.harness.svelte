<script lang="ts">
  import { onMount } from 'svelte'
  import { useShowcaseFit } from './use-showcase-fit.svelte'

  // The shell hooks the fit loop reads, mirrored in the smallest tree that
  // reproduces the stacked layout: the page block, the tab host, the demo
  // content, the optional editor pane, and the props pane with its own floor.
  export interface ShowcaseFitHarnessApi {
    block: HTMLElement
    root: HTMLElement
    content: HTMLElement
    propsPane: HTMLElement
    snippetPane: () => HTMLElement | null
    tabbed: () => boolean
    activeTab: () => string
    setActiveTab: (tab: 'demo' | 'snippet' | 'props' | 'related') => void
    setPreviewOpen: (open: boolean) => void
  }

  interface Props {
    // Hands the fixture to the test. The composable is built during component
    // init so it registers its effects and teardown with this harness.
    ready: (api: ShowcaseFitHarnessApi) => void
  }

  let { ready }: Props = $props()

  let block = $state<HTMLElement | null>(null)
  let root = $state<HTMLElement | null>(null)
  let content = $state<HTMLElement | null>(null)
  let propsPane = $state<HTMLElement | null>(null)
  let snippetPane = $state<HTMLElement | null>(null)
  let previewOpen = $state(false)
  let activeTab = $state<'demo' | 'snippet' | 'props' | 'related'>('demo')

  const fit = useShowcaseFit({
    pageEl: () => block,
    hasFields: () => true,
    previewOpen: () => previewOpen,
    paneCount: () => (previewOpen ? 3 : 2),
    setActiveTab: tab => {
      activeTab = tab
    },
  })

  onMount(() => {
    if (!block || !root || !content || !propsPane) return
    ready({
      block,
      root,
      content,
      propsPane,
      snippetPane: () => snippetPane,
      tabbed: () => fit.tabbed,
      activeTab: () => activeTab,
      setActiveTab: tab => {
        activeTab = tab
      },
      setPreviewOpen: open => {
        previewOpen = open
      },
    })
  })
</script>

<div bind:this={block} data-showcase-block style="padding: 0px">
  <div bind:this={root} data-tabs-root style="row-gap: 8px">
    <div data-tabs-pane="demo">
      <div bind:this={content} data-showcase-demo-content></div>
    </div>
    {#if previewOpen}
      <div bind:this={snippetPane} data-tabs-pane="snippet"></div>
    {/if}
    <div bind:this={propsPane} data-tabs-pane="props" style="min-height: 224px"></div>
  </div>
</div>
