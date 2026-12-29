<script lang="ts">
  import { onMount } from 'svelte'
  import { useShowcaseFit } from './use-showcase-fit.svelte'

  // The shell hooks the fit loop reads, mirrored in the smallest tree that
  // reproduces the stacked layout: the page block, the demo pane and content,
  // the optional editor block, and the props content carrying the floor.
  export interface ShowcaseFitHarnessApi {
    block: HTMLElement
    demoPane: HTMLElement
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
  let demoPane = $state<HTMLElement | null>(null)
  let content = $state<HTMLElement | null>(null)
  let propsPane = $state<HTMLElement | null>(null)
  let snippetPane = $state<HTMLElement | null>(null)
  let previewOpen = $state(false)
  let activeTab = $state<'demo' | 'snippet' | 'props' | 'related'>('demo')

  const fit = useShowcaseFit({
    pageEl: () => block,
    demoPaneEl: () => demoPane,
    demoContentEl: () => content,
    propsPaneEl: () => propsPane,
    snippetPaneEl: () => snippetPane,
    hasFields: () => true,
    previewOpen: () => previewOpen,
    paneCount: () => (previewOpen ? 3 : 2),
    setActiveTab: tab => {
      activeTab = tab
    },
  })

  onMount(() => {
    if (!block || !demoPane || !content || !propsPane) return
    ready({
      block,
      demoPane,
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
  <div bind:this={demoPane}>
    <div bind:this={content} data-showcase-demo-content></div>
  </div>
  {#if previewOpen}
    <div bind:this={snippetPane}></div>
  {/if}
  <div bind:this={propsPane} style="min-height: 224px"></div>
</div>
