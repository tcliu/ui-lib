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
  import ResetIcon from '#lib/icons/ResetIcon.svelte'
  import RelatedNav from './RelatedNav.svelte'
  import { docsHeaders } from './docs-headers'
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

  // The props table's floor while stacked. The pane carries it as data (the
  // fit rule reads the rendered `min-height` back), so the page stylesheet no
  // longer owns a value another module has to know.
  const PROPS_PANE_MIN_HEIGHT = '14rem'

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
  // Tabbed pages keep both panes mounted; the tab choice is shell state, not
  // page state, so a Reset never changes the pane the user is working in.
  let activeTab = $state<'demo' | 'snippet' | 'props' | 'related'>('demo')
  // The page stacks by default and tabs only when the props table cannot keep
  // its floor at runtime. That is the whole rule: width is never a ruler (both
  // modes give the table the same width), and a narrow but tall page keeps the
  // stacked layout while its content fits. A page with no props table stays
  // stacked at every size, since it has no tab set to present.
  let pageEl = $state<HTMLElement | null>(null)
  let measured = $state(false)
  let containerHeight = $state(Number.POSITIVE_INFINITY)
  // The remaining height comes from the rendered stacked column: the
  // container's content box minus the chrome, the demo's natural content block,
  // the open editor pane, and the gaps between the visible panes. The rule then
  // asks only whether the props table would stay at or above its own floor
  // (`min-height`); nothing here is a size breakpoint.
  let demoContentHeight = $state(0)
  let editorBlockHeight = $state(0)
  let propsFloorHeight = $state(0)
  let paneGapUnit = $state(0)
  let stackedChromeHeight = $state(0)
  // A closed editor contributes no block, so hiding it while the tabs are forced
  // re-runs the fit check and can release the page back to the stacked column.
  const editorHeight = $derived(preview.open ? editorBlockHeight : 0)
  // The gap count follows the panes actually in the column: the demo, the props
  // pane (when the page has rows), and the open editor.
  const paneGapHeight = $derived(
    paneGapUnit * Math.max(0, (fields ? 2 : 1) + (preview.open ? 1 : 0) - 1),
  )
  const propsRemainingHeight = $derived(
    containerHeight - stackedChromeHeight - demoContentHeight - editorHeight - paneGapHeight,
  )
  const contentForcesTabs = $derived(measured && propsRemainingHeight < propsFloorHeight)
  const tabbed = $derived(fields != null && contentForcesTabs)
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

  // Measure the page's content box (the padding is chrome) so the remaining
  // height is compared in the same box the layout uses. A zero-size box (hidden
  // behind a dialog, say) means "no constraint yet" rather than "no room".
  onMount(() => {
    const measure = () => {
      if (!pageEl) return
      const style = getComputedStyle(pageEl)
      const contentHeight =
        pageEl.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      const next = contentHeight > 0 ? contentHeight : Number.POSITIVE_INFINITY
      if (next === containerHeight) return
      containerHeight = next
      // A size change reflows the demo and caps the editor to the new viewport,
      // so the frozen stacked numbers no longer describe this container: clear
      // them and let the fit effect measure the stacked column again before the
      // next paint. Otherwise a page forced at a narrow size could stay tabbed
      // after growing back.
      demoContentHeight = 0
      editorBlockHeight = 0
      propsFloorHeight = 0
      paneGapUnit = 0
      stackedChromeHeight = 0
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

  // Every number the remaining height needs is read from the stacked layout's
  // own boxes: the demo content block keeps its natural height inside the
  // scrollport (it neither shrinks nor is clipped), the editor pane reports its
  // own block, the props pane reports the floor its stylesheet gives it, and the
  // tab host reports the gap between sections. All are observed, so a growing
  // demo can flip the mode. While the content forces the tabs the measurement
  // is frozen: there the panes fill, and their sizes describe the tabs rather
  // than the stacked column. The frozen numbers plus the live container height
  // still release the page when the container grows enough.
  $effect(() => {
    if (!pageEl) return
    const root = pageEl.querySelector<HTMLElement>(':scope > [data-tabs-root]')
    const content = root?.querySelector<HTMLElement>('[data-showcase-demo-content]')
    const propsPane = root?.querySelector<HTMLElement>(':scope > [data-tabs-pane="props"]')
    if (!root || !content || !propsPane) return
    if (contentForcesTabs) return
    const measure = () => {
      const snippetPane = root.querySelector<HTMLElement>(
        ':scope > [data-tabs-pane="snippet"]',
      )
      const gap = parseFloat(getComputedStyle(root).rowGap) || 0
      const floor = parseFloat(getComputedStyle(propsPane).minHeight) || 0
      demoContentHeight = content.getBoundingClientRect().height
      editorBlockHeight = snippetPane ? snippetPane.getBoundingClientRect().height : 0
      propsFloorHeight = floor
      paneGapUnit = gap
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

  // The title-row code toggle works in both presentations: stacked it opens the
  // editor in place, tabbed it opens the Snippet tab, and closing it drops that
  // tab so the freed editor block can release the page back to stacked.
  function toggleCode() {
    const opening = !preview.open
    preview.toggle()
    if (opening) {
      if (tabbed) activeTab = 'snippet'
    } else if (activeTab === 'snippet') {
      activeTab = 'demo'
    }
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
      leftover height. The editor only exists after the user opens it, and
      opening it adds a block to the stacked column, which can force the tabs
      when the remaining props height no longer reaches its floor. -->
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
      {#if code || onReset}
        <!-- The titlebar actions sit in a content-sized flex group; the
          default `w-full` row would resolve against that content width and
          overflow the pane at narrow viewports. Keep the row content-sized. -->
        <Buttons className="flex shrink-0 items-center gap-[var(--buttons-gap)]">
          {#if code}
            <!-- The toggle stays in both modes: stacked it opens the editor in
              place, tabbed it opens and closes the Snippet tab. -->
            <Button
              variant="ghost"
              icon={codeIcon}
              ariaLabel={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              ariaExpanded={preview.open}
              tooltip={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              onClick={toggleCode} />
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
  <!-- The content keeps its natural height so the shell can measure the demo's
    own height. Only a tabbed Demo pane scrolls; a stacked page has already fit
    the demo above the props floor and clips at the shared clip margin (see the
    stylesheet), so a control's invisible hit-area overhang cannot scroll it. -->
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

<!-- One tree for both presentations. Stacked is the base: the shared `Tabs`
  renders its `stacked` variant (no strip, every pane in one column, each sized
  by its own `pane` data) until the runtime measurement finds the props table
  would drop below its floor, when `data-showcase-layout='tabs'` presents the
  same panes as tabs. Every pane stays mounted in both modes, so a live demo,
  the editor, and the props table survive a mode change; the landing effect
  below only picks the pane to reveal. The stacked layout keeps the demo block
  at its natural height above the table's scrollport, and the table takes the
  leftover. -->
<div
  bind:this={pageEl}
  data-showcase-block
  data-showcase-layout={tabbed ? 'tabs' : 'stacked'}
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
      {
        label: i18n.t('showcase.demo'),
        path: 'demo',
        content: demoPane,
        pane: { grow: 'shrink' },
      },
      // Stacked keeps the editor pane present (hidden while closed) so the fit
      // measurement can observe its height; tabbed lists the Snippet tab only
      // while the editor is open, so closing it drops the tab and leaves the
      // title-row toggle as the reopen path.
      ...(code && (!tabbed || preview.open)
        ? [
            {
              label: i18n.t('showcase.snippet'),
              path: 'snippet',
              content: snippetPane,
              pane: { hidden: !preview.open },
            },
          ]
        : []),
      ...(fields
        ? [
            {
              label: i18n.t('showcase.props'),
              path: 'props',
              content: propsPane,
              pane: { grow: 'fill', minHeight: PROPS_PANE_MIN_HEIGHT },
            },
          ]
        : []),
      {
        label: i18n.t('showcase.related'),
        path: 'related',
        content: relatedPane,
        pane: { hidden: true },
      },
    ]}
    state={tabState}
    activePath={activeTab}
    onSelect={selectTab}
    ariaLabel={i18n.t('showcase.view')}
    variant={tabbed ? 'underline' : 'stacked'}
    keepMounted />
</div>

<style>
  /* Stacked is the base presentation and the tabbed layout is the exception, so
     each rule names the mode it applies to: `tabs` hides the stacked chrome and
     `stacked` styles the column. Stacked shows the related chips under the
     title and keeps the demo at its natural height above the props table's
     scrollport; the pane column itself (order, gap, height roles) belongs to
     `Tabs`' `stacked` variant, sized by each tab's `pane` data. The runtime
     measurement switches the attribute to `tabs` only when the props table would
     drop below its floor, which turns the stacked rules off. */
  .showcase-page[data-showcase-layout='tabs'] [data-showcase-related-row] {
    display: none;
  }

  /* A tabbed page drops the Related row label; the tab already names the
     relation. The title-row code toggle stays in both modes so the editor can be
     closed while tabbed. */
  .showcase-page[data-showcase-layout='tabs'] :global([data-related-label]) {
    display: none;
  }

  .showcase-page[data-showcase-layout='tabs'] > :global([data-tabs-root]) > :global([data-tabs-pane='related']) {
    overflow-x: clip;
    overflow-y: auto;
  }

  /* Natural height while stacked, so the demo keeps its own size instead of
     being compressed and the shell can measure it. */
  .showcase-page[data-showcase-layout='stacked'] [data-showcase-demo-content] {
    flex: 0 0 auto;
  }

  /* Fill the pane's height. A stacked page has already proven the demo fits
     above the props floor (it tabs otherwise), so the body clips instead of
     scrolling: a control's invisible hit-area overhang must not become a
     phantom scrollbar. The shared clip margin keeps a flush control's focus
     ring and hit area. Only the tabbed Demo pane is a demo scrollport. */
  .showcase-page[data-showcase-layout='stacked'] [data-showcase-pane-body] {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: clip;
    overflow-clip-margin: var(--stage-clip-margin);
  }
</style>
