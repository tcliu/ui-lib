import { onMount, untrack } from 'svelte'

export type ShowcaseLandingTab = 'demo' | 'snippet'

interface ShowcaseFitOptions {
  // The page block that carries the shell's fit hooks; null until bound.
  pageEl: () => HTMLElement | null
  // The demo pane body: the first stacked pane, anchored at the tab host's top.
  demoPaneEl: () => HTMLElement | null
  // The demo's natural-height content block.
  demoContentEl: () => HTMLElement | null
  // The props pane content, whose inherited min-height carries the pane floor.
  propsPaneEl: () => HTMLElement | null
  // The stacked editor block while the preview is open; null otherwise.
  snippetPaneEl: () => HTMLElement | null
  // A page without a props table has no tab set to present, so it stays stacked
  // at every size.
  hasFields: () => boolean
  // The stacked editor pane's open state: a closed editor contributes no block,
  // so hiding it can release the page.
  previewOpen: () => boolean
  // Visible panes in the stacked column, read from the host's own tab list (the
  // demo, the props pane when the page has rows, and the open editor). The gap
  // budget follows this count instead of re-deriving it from the props.
  paneCount: () => number
  // A demo whose stage needs the tabbed Demo pane to bound or scroll it (a
  // fill-height or sticky-pagination stage) requests tabs even when the stacked
  // column would otherwise fit.
  forceTabs?: () => boolean
  // Reveals the landing pane when the page enters tabs: the Snippet tab when
  // the stacked editor was open, else Demo.
  setActiveTab: (tab: ShowcaseLandingTab) => void
}

// The frozen numbers the fit rule reads back from the stacked column. They stay
// in place while the page is tabbed (where the panes describe the tabs instead),
// so the live container height can still release the page.
interface StackedSnapshot {
  demoContentHeight: number
  editorBlockHeight: number
  propsFloorHeight: number
  paneGapUnit: number
  stackedChromeHeight: number
  // The container width this snapshot describes. A different width re-wraps the
  // demo and therefore invalidates the frozen height numbers.
  width: number
}

// The showcase's runtime fit rule. The page stacks while the rendered column
// leaves the props table at least its own `min-height` floor, and presents the
// same panes as tabs once that remaining height drops below it. Width is never a
// ruler; it only tells us when the frozen stacked numbers went stale.
export function useShowcaseFit(options: ShowcaseFitOptions) {
  let measured = $state(false)
  let containerHeight = $state(Number.POSITIVE_INFINITY)
  // Content-box width, kept purely as the staleness key for the frozen column.
  let containerWidth = $state(0)
  let snapshot = $state<StackedSnapshot | null>(null)
  // True while the frozen snapshot describes an older width. A tabbed page
  // presents its stacked column for one measurement pass so it can release or
  // re-tab correctly.
  let stale = $state(false)
  // True while that deliberate measurement pass is running: the landing rule
  // must not react to the temporary stacked frame, or re-tabbing would reset the
  // reader's pane.
  let remeasuring = $state(false)

  const editorHeight = $derived(options.previewOpen() ? (snapshot?.editorBlockHeight ?? 0) : 0)
  const paneGapHeight = $derived(
    (snapshot?.paneGapUnit ?? 0) * Math.max(0, options.paneCount() - 1),
  )
  const propsRemainingHeight = $derived(
    containerHeight -
      (snapshot?.stackedChromeHeight ?? 0) -
      (snapshot?.demoContentHeight ?? 0) -
      editorHeight -
      paneGapHeight,
  )
  const forcedTabs = $derived(options.hasFields() && (options.forceTabs?.() ?? false))
  const contentForcesTabs = $derived(
    measured && snapshot !== null && propsRemainingHeight < (snapshot?.propsFloorHeight ?? 0),
  )
  const tabbed = $derived(forcedTabs || (options.hasFields() && contentForcesTabs && !stale))

  // Cross the responsive threshold coherently: entering tabs lands on Snippet
  // when the stacked editor was open, else Demo. Leaving tabs changes nothing,
  // because a visited Snippet tab already left the preview open, which is
  // exactly what a stacked page shows above the props table. The panes are
  // always mounted, so no demo state moves with this switch. The rule stays
  // quiet during a stale-width measurement pass, so re-tabbing never resets a
  // reader who was on Props or Related.
  let previousTabbed = untrack(() => tabbed)
  $effect(() => {
    const next = tabbed
    if (remeasuring) return
    if (next === previousTabbed) return
    previousTabbed = next
    if (!next) return
    options.setActiveTab(untrack(options.previewOpen) ? 'snippet' : 'demo')
  })

  // Track the page's content box (its padding is chrome) so the remaining height
  // is compared in the same box the layout uses. A zero-size box (hidden behind
  // a dialog, say) means "no constraint yet" rather than "no room".
  onMount(() => {
    const measure = () => {
      const el = options.pageEl()
      if (!el) return
      const style = getComputedStyle(el)
      const contentHeight =
        el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      const width = el.clientWidth
      const nextHeight = contentHeight > 0 ? contentHeight : Number.POSITIVE_INFINITY
      const nextWidth = width > 0 ? width : containerWidth
      const widthChanged = nextWidth !== containerWidth
      if (nextHeight === containerHeight && !widthChanged) return
      // Capture the visible mode before the new size can flip it: a tabbed page
      // must keep its landing quiet while the stale snapshot is re-measured.
      const wasTabbed = untrack(() => tabbed)
      containerHeight = nextHeight
      containerWidth = nextWidth
      if (!snapshot || snapshot.width === nextWidth) return
      // The demo's rendered height changes when it re-wraps at a new width, and
      // the pane observers are disconnected while tabbed. Mark the frozen
      // numbers stale so the fit effect measures the stacked column again; a
      // tabbed page shows it only for that pass, with the landing rule quiet.
      stale = true
      if (wasTabbed && !forcedTabs) remeasuring = true
    }
    measure()
    const observer = new ResizeObserver(measure)
    const el = options.pageEl()
    if (el) observer.observe(el)
    measured = true
    return () => observer.disconnect()
  })

  // Every number the remaining height needs is read from the stacked layout's
  // bound pane elements: the demo content block keeps its natural height, the
  // editor block reports its own height, the props content inherits the pane's
  // `min-height` floor, the first pane sits below the fixed page chrome, and the
  // gap before the next pane gives the section gap. All are observed, so a
  // growing demo can flip the mode. While the page is tabbed the panes describe
  // the tabs, so the measurement is frozen; the frozen numbers plus the live
  // container height still release the page when it grows, and a stale width
  // re-measures once through the stacked column.
  $effect(() => {
    const el = options.pageEl()
    const demoPane = options.demoPaneEl()
    const content = options.demoContentEl()
    const propsPane = options.propsPaneEl()
    const snippetPane = options.snippetPaneEl()
    const mode = tabbed
    // Keep the derived budget live: a closed editor frees its block, and a
    // visible-pane change moves the gap count.
    options.previewOpen()
    options.paneCount()
    if (!el || !demoPane || !content || !propsPane || mode) return
    const measure = () => {
      // The panes describe the tabs there, so a queued observer must not
      // overwrite the frozen stacked numbers.
      if (tabbed) return
      // A zero-height container has no budget to divide; wait for a real box
      // instead of turning the difference into NaN.
      if (!Number.isFinite(containerHeight)) return
      const pageStyle = getComputedStyle(el)
      const pageTop = el.getBoundingClientRect().top + (parseFloat(pageStyle.paddingTop) || 0)
      const demoRect = content.getBoundingClientRect()
      const demoPaneRect = demoPane.getBoundingClientRect()
      const editorRect = snippetPane?.getBoundingClientRect() ?? null
      const nextRect = editorRect ?? propsPane.getBoundingClientRect()
      const gap = Math.max(0, nextRect.top - demoPaneRect.bottom)
      const floor = parseFloat(getComputedStyle(propsPane).minHeight) || 0
      snapshot = {
        demoContentHeight: demoRect.height,
        editorBlockHeight: editorRect?.height ?? 0,
        propsFloorHeight: floor,
        paneGapUnit: gap,
        stackedChromeHeight: demoPaneRect.top - pageTop,
        width: containerWidth,
      }
      stale = false
      remeasuring = false
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(demoPane)
    observer.observe(propsPane)
    if (snippetPane) observer.observe(snippetPane)
    return () => observer.disconnect()
  })

  return {
    get tabbed(): boolean {
      return tabbed
    },
  }
}
