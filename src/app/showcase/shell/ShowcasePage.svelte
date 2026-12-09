<script lang="ts">
  import { onDestroy, onMount, untrack, type Snippet } from 'svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import Button from '#lib/components/Button.svelte'
  import Buttons from '#lib/components/Buttons.svelte'
  import FieldTable, { type FieldConfig } from '#lib/components/FieldTable.svelte'
  import Tabs from '#lib/components/Tabs.svelte'
  import LazyCodeEditor from '#lib/components/LazyCodeEditor.svelte'
  import Resizable from '#lib/components/Resizable.svelte'
  import CodeIcon from '#lib/icons/CodeIcon.svelte'
  import CopyIcon from '#lib/icons/CopyIcon.svelte'
  import EyeIcon from '#lib/icons/EyeIcon.svelte'
  import EyeSlashIcon from '#lib/icons/EyeSlashIcon.svelte'
  import ResetIcon from '#lib/icons/ResetIcon.svelte'
  import RelatedNav from './RelatedNav.svelte'
  import { docsHeaders } from './docs-headers'
  import { SHOWCASE_TABS_MAX_HEIGHT, SHOWCASE_TABS_MAX_WIDTH } from './showcase-layout'
  import { SnippetPreview } from '../playground/use-snippet-preview.svelte'
  import { syncFieldsOf, type SyncField } from '../playground/snippet-sync'
  import { useScopeRefresh } from '../playground/use-scope-refresh.svelte'

  // Optional resizable demo stage. The page supplies only its demo content and
  // the frame bounds; the shell owns the host/Resizable/pane chrome, so the
  // harness is written once instead of per page. The frame wraps the live
  // instance too, so the live mount is the pane rather than a sibling node.
  interface StageConfig {
    minWidth: number
    maxWidth?: number | 'parent'
  }

  interface Props {
    title: string
    children: Snippet
    code?: string
    scope?: Record<string, unknown>
    // Renders the demo inside the shared resizable stage frame.
    stage?: StageConfig
    // Stage width; a page binds it so its Reset can restore the seeded width.
    stageWidth?: number
    // Optional config panel pinned directly under the demo, with no
    // separator between them. It stays mounted while the live snippet swaps
    // the demo, so snippet reproductions keep comparing demo text only.
    configPanel?: Snippet
    // Caller-owned preview; the shell renders the code toggle and the
    // playground reset (when `onReset` is given) in the title row.
    preview?: SnippetPreview
    // Clears the page's playground state from the header Reset, which the
    // shell renders beside the code toggle. Omitted when a page has no
    // playground state to reset.
    onReset?: () => void
    // The converted page's props-table rows; the shell renders them as the
    // shared FieldTable, so every page carries the same section chrome.
    fields?: FieldConfig[]
    // Snippet write-back for the shell-owned preview: the tag whose
    // attributes sync, plus an optional `getFields` when the page appends
    // rows beyond `fields` (the shell derives `syncFieldsOf(fields)` else).
    sync?: { tag: string | null; getFields?: () => SyncField[] }
    // Recompile the live preview when a `scope` key the seed does not cover
    // changes; `scopeRefreshWhen` optionally gates it.
    scopeRefresh?: () => unknown
    scopeRefreshWhen?: () => boolean
  }

  let {
    title,
    children,
    code,
    scope,
    stage,
    stageWidth = $bindable(0),
    configPanel,
    preview: externalPreview,
    onReset,
    fields,
    sync,
    scopeRefresh,
    scopeRefreshWhen,
  }: Props = $props()
  const i18n = getI18nContext()

  // The stage chrome: the same hook/host/pane classes the container-sensitive
  // pages used to spell inline, kept here so the harness is written once.
  const FRAME_ROW = 'flex flex-wrap items-start gap-4 min-h-0'
  // The host clips a demo that outgrows its frame, but keeps the shared clip
  // margin: the pane carries no padding, so a control sitting flush at the frame
  // edge — and its focus ring, drawn outside the border box — would otherwise be
  // cut off at the edge.
  const FRAME_HOST = 'w-full overflow-clip [overflow-clip-margin:var(--stage-clip-margin)]'
  const FRAME_PANE = 'flex w-full min-w-0 flex-wrap items-start gap-4'

  // Only build an owned preview when the caller passes none. The preview prop
  // is read once at init (`untrack`), so no redundant preview registers effects.
  const preview =
    untrack(() => externalPreview) ??
    untrack(
      () =>
        new SnippetPreview({
          getSeed: () => code ?? '',
          getScope: () => scope ?? {},
          ...(sync
            ? { sync: { tag: sync.tag, getFields: () => sync.getFields?.() ?? syncFieldsOf(fields ?? []) } }
            : {}),
        }),
    )

  // The shell owns the scope refresh so a page only declares the keys it
  // reads; a no-op when the page passes no `scopeRefresh`.
  useScopeRefresh(preview, () => scopeRefresh?.(), () => scopeRefreshWhen?.() ?? true)

  let feedback = $state('')
  let copyTimer: ReturnType<typeof setTimeout> | null = null
  // Demo visibility is interaction state (defaults on), owned here so every
  // page gets the toggle without repeating it. The stacked layout hides the demo
  // in place through `data-demo-hidden`, whose rule applies only in that mode; a
  // tabbed Demo pane always shows it, so a demo hidden on desktop does not open
  // an empty Demo tab.
  let showDemo = $state(true)
  // Tabbed pages keep both panes mounted; the tab choice is shell state, not
  // page state, so a Reset never changes the pane the user is working in.
  let activeTab = $state<'demo' | 'snippet' | 'props' | 'related'>('demo')
  // Below either threshold the shell presents its tabs: the stacked block would
  // push the props table toward its 160px floor and add a nested scroll on a
  // phone, portrait tablet, or short window. The width term is the pre-layout
  // small-screen signal only; a wider container's fit is measured (below), and
  // both rules share `showcase-layout.ts` with the stylesheet's container query.
  // Responsive mode mirror. The presentation itself is a CSS container query on
  // this page's own box (see the stylesheet at the end), so the first paint is
  // already correct; this measurement only decides the *interaction* a mode
  // change implies (which pane to land on) and reports the effective mode in
  // `data-showcase-layout`. One rule for every page: a wide, tall container
  // stacks the sections, a narrow or short one tabs them. A page with no props
  // table stays stacked at every size, since it has no tab set to present.
  let pageEl = $state<HTMLElement | null>(null)
  let measured = $state(false)
  let containerWidth = $state(Number.POSITIVE_INFINITY)
  let containerHeight = $state(Number.POSITIVE_INFINITY)
  const mobileView = $derived(
    measured &&
    (containerWidth < SHOWCASE_TABS_MAX_WIDTH || containerHeight < SHOWCASE_TABS_MAX_HEIGHT),
  )
  // The stacked column fits only while the demo keeps its natural height above
  // the table: once the demo (plus the open editor, when there is one) and the
  // props table's floor no longer fit the container, the same four sections
  // move to tabs even on a wide screen. Width is not part of this decision —
  // both modes give the table the same width — but a narrow container makes the
  // demo taller, so it lands here through its rendered height. Every number
  // comes from the rendered page: the demo's content block, the editor pane,
  // the props pane's own `min-height`, and the tab host's gap. Interaction state
  // only, so the first paint never depends on it.
  let demoContentHeight = $state(0)
  let editorBlockHeight = $state(0)
  let stackedFixedHeight = $state(0)
  let stackedChromeHeight = $state(0)
  const contentForcesTabs = $derived(
    measured &&
      containerHeight <
        stackedChromeHeight + demoContentHeight + editorBlockHeight + stackedFixedHeight,
  )
  const tabbed = $derived(fields != null && (mobileView || contentForcesTabs))
  // The panes read no per-tab state; `Tabs` still takes the shared object.
  const tabState = {}

  // The stage frame needs an explicit height, so the shell fits it to the
  // content: a ResizeObserver tracks the pane while drags set it directly. A
  // width drag reflows the content taller and the frame follows; a height
  // drag leaves the content box unchanged, so it sticks until the content
  // itself changes.
  let stageHeight = $state(0)
  let stageContentEl = $state<HTMLElement | null>(null)

  $effect(() => {
    const content = preview.live ? preview.liveEl : stageContentEl
    if (!stage || !content) return
    const fit = () => {
      // A hidden tabbed pane measures zero; keep the last real height until
      // the pane is shown and the observer fires again.
      const height = content.offsetHeight
      if (height > 0) stageHeight = height
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(content)
    return () => observer.disconnect()
  })

  // Measure the page's own box once on mount, then track it. Measuring the
  // container (not the viewport) keeps an embedded or picker-narrowed page on
  // the same ruler its layout uses.
  onMount(() => {
    // Measure the content box (the padding is chrome), because a container query
    // resolves against the content box: the stylesheet's 768px/640px threshold
    // and this mirror then answer with exactly the same box. A zero-size box
    // (hidden behind a dialog, say) means "no constraint yet" rather than
    // "small", so the fallback is unbounded on both axes.
    const measure = () => {
      if (!pageEl) return
      const style = getComputedStyle(pageEl)
      const contentWidth =
        pageEl.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const contentHeight =
        pageEl.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      containerWidth = contentWidth > 0 ? contentWidth : Number.POSITIVE_INFINITY
      containerHeight = contentHeight > 0 ? contentHeight : Number.POSITIVE_INFINITY
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (pageEl) observer.observe(pageEl)
    measured = true
    return () => observer.disconnect()
  })

  // Cross the responsive threshold coherently: entering tabs lands on Snippet
  // when the stacked editor was open, else Demo. Leaving tabs changes nothing,
  // because a visited Snippet tab already left `preview.open` true, which is
  // exactly what a stacked page shows above the props table. The panes are
  // always mounted, so no demo state moves with this switch.
  let previousTabbed = untrack(() => tabbed)
  $effect(() => {
    const next = tabbed
    if (next === previousTabbed) return
    previousTabbed = next
    if (!next) return
    const editorOpen = untrack(() => preview.open)
    activeTab = editorOpen ? 'snippet' : 'demo'
  })

  // Every number the mode decision needs is read from the stacked layout's own
  // boxes: the demo content block keeps its natural height inside the scrollport
  // (it neither shrinks nor is clipped), the editor pane reports its own block,
  // the props pane reports the floor its stylesheet gives it, the tab host
  // reports the gap between sections, and the page's content box minus the tab
  // host is the chrome above them. All are observed, so a growing demo can flip
  // the mode. While the content (or the narrow container) forces the tabs the
  // measurement is frozen: there the panes fill, and their sizes describe the
  // tabs rather than the stacked column. The frozen numbers plus the live
  // container height still release the page when the container grows enough.
  $effect(() => {
    if (!pageEl) return
    const root = pageEl.querySelector<HTMLElement>(':scope > [data-tabs-root]')
    const content = root?.querySelector<HTMLElement>('[data-showcase-demo-content]')
    const propsPane = root?.querySelector<HTMLElement>(':scope > [data-tabs-pane="props"]')
    if (!root || !content || !propsPane) return
    if (mobileView || contentForcesTabs) return
    const measure = () => {
      const snippetPane = root.querySelector<HTMLElement>(
        ':scope > [data-tabs-pane="snippet"]',
      )
      const gap = parseFloat(getComputedStyle(root).rowGap) || 0
      const floor = parseFloat(getComputedStyle(propsPane).minHeight) || 0
      // Only the panes actually on screen take a gap; a closed editor leaves an
      // empty, hidden pane that must not count against the column.
      const paneCount = [...root.children].filter(
        child =>
          child instanceof HTMLElement &&
          child.hasAttribute('data-tabs-pane') &&
          getComputedStyle(child).display !== 'none',
      ).length
      demoContentHeight = content.getBoundingClientRect().height
      editorBlockHeight = snippetPane ? snippetPane.getBoundingClientRect().height : 0
      stackedFixedHeight = floor + Math.max(0, paneCount - 1) * gap
      stackedChromeHeight = containerHeight - root.getBoundingClientRect().height
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(root)
    observer.observe(propsPane)
    const snippetPane = root.querySelector<HTMLElement>(':scope > [data-tabs-pane="snippet"]')
    if (snippetPane) observer.observe(snippetPane)
    return () => observer.disconnect()
  })

  onDestroy(() => {
    if (copyTimer) {
      clearTimeout(copyTimer)
      copyTimer = null
    }
  })

  function flash(message: string) {
    feedback = message
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copyTimer = null
      feedback = ''
    }, 1500)
  }

  function resetEditor() {
    preview.draft = code ?? ''
  }

  // The Snippet tab opens the editor; it stays rendered while another pane is
  // active, so returning never recreates the editor.
  function selectTab(path: string) {
    if (path === 'snippet') {
      preview.open = true
    }
    activeTab = path === 'props' || path === 'snippet' || path === 'related' ? path : 'demo'
  }

  function copyEditor() {
    const writeText = navigator.clipboard?.writeText
    if (!writeText) {
      flash(i18n.t('showcase.copyFailed'))
      return
    }
    writeText.call(navigator.clipboard, preview.draft).then(
      () => flash(i18n.t('showcase.copied')),
      () => flash(i18n.t('showcase.copyFailed')),
    )
  }
</script>

{#snippet resetIcon()}
  <ResetIcon />
{/snippet}

{#snippet codeIcon()}
  <CodeIcon />
{/snippet}

{#snippet copyIcon()}
  <CopyIcon />
{/snippet}

{#snippet demoVisibleIcon()}
  <EyeIcon />
{/snippet}

{#snippet demoHiddenIcon()}
  <EyeSlashIcon />
{/snippet}

{#snippet demoStage()}
  {#if stage}
    <!-- The shell owns the resize harness so every container-sensitive demo
      shares one frame and its Show-code snippet stays content-only. The pane is
      the live mount (below), so the frame survives the live compile. The hook
      carries no paint containment: containment clips at the box edge, and the
      demo sits flush at that edge, so a focus ring or border there would be cut
      (the host below still clips what outgrows the frame, with a margin). -->
    <div
      data-showcase-demo
      data-showcase-live={preview.live ? '' : undefined}
      class={FRAME_ROW}>
      <div class={FRAME_HOST}>
        <Resizable
          width={stageWidth}
          height={stageHeight}
          minWidth={stage.minWidth}
          maxWidth={stage.maxWidth ?? 'parent'}
          pointerOnlyHandles
          onResize={(nextWidth, nextHeight) => {
            stageWidth = nextWidth
            stageHeight = nextHeight
          }}>
          {#if !preview.live}
            <div class={FRAME_PANE} bind:this={stageContentEl}>
              {@render children()}
            </div>
          {:else}
            <!-- Live-only mount: `replaceChildren` here can never drop the
              `{#if}` anchors that the static branch needs to come back. -->
            <div class={FRAME_PANE} bind:this={preview.liveEl}></div>
          {/if}
        </Resizable>
      </div>
    </div>
  {:else if preview.live}
    <div
      bind:this={preview.liveEl}
      data-showcase-demo
      data-showcase-live=""
      class={FRAME_ROW}></div>
  {:else}
    <div
      data-showcase-demo
      class={FRAME_ROW}>
      {@render children()}
    </div>
  {/if}
{/snippet}

{#snippet codePane()}
  {#if code}
    <!-- Vertical cap only in the stacked layout: x clips (icon-button hit
      areas overhang the row edge and would otherwise force a horizontal
      scrollbar). The Snippet tab fills its pane, so the editor takes the
      leftover height; the editor only exists after the user opens it, so
      reading the measured mode here never touches the first paint. -->
    <div
      tabindex="-1"
      class={tabbed
        ? 'flex min-h-0 flex-1 flex-col gap-3'
        : 'max-h-[60dvh] overflow-x-clip overflow-y-auto'}>
      {#if preview.error}
        <p
          role="alert"
          class="mb-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-200">
          {preview.error}
        </p>
      {/if}
      <section aria-label={i18n.t('showcase.code')} class={tabbed ? 'flex min-h-0 flex-1 flex-col' : ''}>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-slate-500">{i18n.t('showcase.codeNote')}</p>
          <span class="flex items-center gap-2">
            <span role="status" aria-live="polite" class="text-xs text-slate-400">{feedback}</span>
            <Button
              variant="ghost"
              icon={resetIcon}
              ariaLabel={i18n.t('common.reset')}
              tooltip={i18n.t('common.reset')}
              onClick={resetEditor} />
            <Button
              variant="ghost"
              icon={copyIcon}
              ariaLabel={i18n.t('showcase.copyCode')}
              tooltip={i18n.t('showcase.copyCode')}
              onClick={copyEditor} />
          </span>
        </div>
        <div class={tabbed ? 'mt-2 min-h-0 flex-1' : 'mt-2'}>
          <LazyCodeEditor
            bind:content={preview.draft}
            docType="html"
            editorAriaLabel={i18n.t('showcase.code')}
            containerClass={tabbed
              ? 'h-full overflow-hidden rounded-md border border-slate-700 bg-slate-950'
              : 'h-64 overflow-hidden rounded-md border border-slate-700 bg-slate-950'}
            editorClass="h-full" />
        </div>
      </section>
    </div>
  {/if}
{/snippet}

{#snippet titleBar()}
  <header data-showcase-titlebar class="flex shrink-0 items-start justify-between gap-3">
    <h2 class="text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
    <div class="flex items-center gap-2">
      <!-- The eye and the code toggle belong to the stacked layout; a tabbed
        page hides them from the stylesheet, both under the container query and
        through the forced-tabs attribute the measurement sets. -->
      <Button
        className="showcase-stacked-action"
        variant="ghost"
        icon={showDemo ? demoVisibleIcon : demoHiddenIcon}
        ariaLabel={showDemo ? i18n.t('showcase.hideDemo') : i18n.t('showcase.showDemo')}
        ariaPressed={showDemo}
        tooltip={showDemo ? i18n.t('showcase.hideDemo') : i18n.t('showcase.showDemo')}
        onClick={() => (showDemo = !showDemo)} />
      {#if code || onReset}
        <!-- The titlebar actions sit in a content-sized flex group; the
          default `w-full` row would resolve against that content width and
          overflow the pane at narrow viewports. Keep the row content-sized. -->
        <Buttons className="flex shrink-0 items-center gap-[var(--buttons-gap)]">
          <!-- A tabbed page puts the editor in its Snippet tab; the stylesheet
            hides this toggle there. -->
          {#if code}
            <Button
              className="showcase-stacked-action"
              variant="ghost"
              icon={codeIcon}
              ariaLabel={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              ariaExpanded={preview.open}
              tooltip={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              onClick={() => preview.toggle()} />
          {/if}
          {#if onReset}
            <Button
              variant="ghost"
              icon={resetIcon}
              ariaLabel={i18n.t('common.reset')}
              tooltip={i18n.t('common.reset')}
              onClick={onReset} />
          {/if}
        </Buttons>
      {/if}
    </div>
  </header>
{/snippet}

{#snippet propsSection()}
  {#if fields}
    <!-- Props table only: the table below (FieldTable) scrolls in the
      leftover height. The section carries its accessible name directly (no
      visible heading), so `region` locators keep resolving "Props". The
      stylesheet owns the floor: `min-height` while stacked, none as a tabbed
      pane, and the mode rule reads it back rather than restating it. -->
    <section
      data-showcase-props
      aria-label={i18n.t('showcase.props')}
      class="flex min-h-0 flex-1 flex-col">
      <FieldTable {fields} {...docsHeaders(i18n)} />
    </section>
  {/if}
{/snippet}

{#snippet demoPane()}
  <!-- The demo body is the scrollport; its content keeps its natural height so
    a squeezed pane scrolls the demo instead of compressing it, and so the shell
    can measure the demo's own height. -->
  <div
    data-showcase-pane-body
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-x-clip overflow-y-auto">
    <div data-showcase-demo-content class="flex min-h-0 flex-1 flex-col gap-3">
      {@render demoStage()}
      {#if configPanel}
        {@render configPanel()}
      {/if}
    </div>
  </div>
{/snippet}

{#snippet snippetPane()}
  {#if preview.open}
    {@render codePane()}
  {/if}
{/snippet}

{#snippet propsPane()}
  {@render propsSection()}
{/snippet}

{#snippet relatedPane()}
  <RelatedNav />
{/snippet}

<!-- One tree for both presentations. The page's own box is the ruler: the
  stylesheet's container query stacks the panes on a wide, tall container and
  presents them as tabs on a narrow or short one, so the first paint already
  matches the container without waiting for script. Every pane stays mounted in
  both modes, so a live demo, the editor, and the props table survive a mode
  change; the measured mirror below only picks the landing pane and reports the
  effective mode. The stacked layout keeps the props table's scrollport as the
  only one, with the demo block at its natural height above it until the column
  is short enough that the demo has to shrink for the table to keep its floor. -->
<div
  bind:this={pageEl}
  data-showcase-block
  data-showcase-layout={tabbed ? 'tabs' : 'stacked'}
  data-showcase-tabs-forced={contentForcesTabs ? '' : undefined}
  data-demo-hidden={showDemo ? undefined : ''}
  data-code-hidden={preview.open ? undefined : ''}
  class="showcase-page mx-auto flex h-full w-full flex-col gap-3 px-4 pt-3 pb-3 max-w-7xl">
  {@render titleBar()}
  <!-- The stacked mode shows the related chips under the title, in DOM order
    before the panes; the tabbed mode hides this row and uses the Related pane.
    One nav is exposed at a time, so visual and traversal order always agree. -->
  <div data-showcase-related-row>
    <RelatedNav />
  </div>
  <Tabs
    tabs={[
      { label: i18n.t('showcase.demo'), path: 'demo', content: demoPane },
      ...(code ? [{ label: i18n.t('showcase.snippet'), path: 'snippet', content: snippetPane }] : []),
      ...(fields ? [{ label: i18n.t('showcase.props'), path: 'props', content: propsPane }] : []),
      { label: i18n.t('showcase.related'), path: 'related', content: relatedPane },
    ]}
    state={tabState}
    activePath={activeTab}
    onSelect={selectTab}
    ariaLabel={i18n.t('showcase.view')}
    keepMounted />
</div>

<style>
  /* The page's own box is the layout ruler. A container query decides the
     presentation, so the first paint matches the container without waiting for
     script; the measured mirror only picks the landing pane. The pair below is
     the same 768x640 content threshold `showcase-layout.ts` hands the mirror,
     in the same unit: `rem` would drift from the pixel comparison as soon as the
     root font size changes. */
  .showcase-page {
    container-type: size;
  }

  /* The related chips live under the title only while stacked. */
  .showcase-page [data-showcase-related-row] {
    display: none;
  }

  /* A narrow or short container presents the tabs. Direct children of the
     shell's own tab host only: a demo may host its own `Tabs`, and its panes
     must keep their own presentation. */
  @container (width < 768px) or (height < 640px) {
    .showcase-page :global([data-related-label]),
    .showcase-page :global(.showcase-stacked-action) {
      display: none;
    }

    .showcase-page > :global([data-tabs-root]) > :global([data-tabs-pane='related']) {
      overflow-x: clip;
      overflow-y: auto;
    }
  }

  /* Content that no longer fits (the demo plus an open editor above the table's
     floor) forces the same tabs on a wide container; the extras the narrow
     query carries apply here too. */
  .showcase-page[data-showcase-tabs-forced] :global([data-related-label]),
  .showcase-page[data-showcase-tabs-forced] :global(.showcase-stacked-action) {
    display: none;
  }

  .showcase-page[data-showcase-tabs-forced] > :global([data-tabs-root]) > :global([data-tabs-pane='related']) {
    overflow-x: clip;
    overflow-y: auto;
  }

  /* Stacked: no strip; every pane renders in the page column, the related row
     first, the demo at its natural height, and the props table taking the
     leftover. When the column is short the demo gives way instead of starving
     the table: the pane shrinks and its body scrolls (or the stage inside it
     shrinks through its own bounds), while the table keeps its floor. Content
     that no longer fits forces the tabs (`data-showcase-tabs-forced`), which
     turns this whole block off. */
  @container (width >= 768px) and (height >= 640px) {
    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-header]) {
      display: none;
    }

    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) {
      gap: 0.75rem;
    }

    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-pane]) {
      display: flex;
      flex: 0 0 auto;
      flex-direction: column;
      gap: 0.75rem;
      min-height: 0;
    }

    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-pane='related']) {
      display: none;
    }

    .showcase-page:not([data-showcase-tabs-forced]) [data-showcase-related-row] {
      display: block;
    }

    /* Natural height, but allowed to shrink for the table below. */
    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-pane='demo']) {
      flex: 0 1 auto;
    }

    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-pane='props']) {
      flex: 1 1 0%;
    }

    /* A closed editor leaves an empty pane; it must not add a gap. */
    .showcase-page:not([data-showcase-tabs-forced])[data-code-hidden] > :global([data-tabs-root]) > :global([data-tabs-pane='snippet']) {
      display: none;
    }

    /* The eye hides the demo in place while stacked; a tab always shows it. */
    .showcase-page:not([data-showcase-tabs-forced])[data-demo-hidden] :global([data-showcase-demo]) {
      display: none;
    }

    /* Natural height while stacked, so the demo keeps its own size inside the
       scrollport and the shell can measure it. */
    .showcase-page:not([data-showcase-tabs-forced]) [data-showcase-demo-content] {
      flex: 0 0 auto;
    }

    /* Fill the pane's height; a pane shorter than the demo scrolls it. */
    .showcase-page:not([data-showcase-tabs-forced]) [data-showcase-pane-body] {
      flex: 1 1 auto;
      min-height: 0;
    }

    /* The floor belongs to the pane: the demo gives way so the table keeps it. */
    .showcase-page:not([data-showcase-tabs-forced]) > :global([data-tabs-root]) > :global([data-tabs-pane='props']) {
      min-height: 10rem;
    }
  }
</style>
