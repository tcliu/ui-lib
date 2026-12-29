<script lang="ts">
  import { onDestroy, untrack, type Snippet } from 'svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import Button from '#lib/components/Button.svelte'
  import Buttons from '#lib/components/Buttons.svelte'
  import FieldTable, { type FieldConfig } from '#lib/components/FieldTable.svelte'
  import Tabs, { type Tab } from '#lib/components/Tabs.svelte'
  import LazyCodeEditor from '#lib/components/LazyCodeEditor.svelte'
  import Resizable from '#lib/components/Resizable.svelte'
  import CodeIcon from '#lib/icons/CodeIcon.svelte'
  import CopyIcon from '#lib/icons/CopyIcon.svelte'
  import RedoIcon from '#lib/icons/RedoIcon.svelte'
  import ResetIcon from '#lib/icons/ResetIcon.svelte'
  import UndoIcon from '#lib/icons/UndoIcon.svelte'
  import RelatedNav from './RelatedNav.svelte'
  import { docsHeaders } from './docs-headers'
  import { SnippetPreview } from '../playground/use-snippet-preview.svelte'
  import { fieldHistory, type PlaygroundHistory } from '../playground/use-playground-history.svelte'
  import { syncFieldsOf, type SyncField } from '../playground/snippet-sync'
  import { useScopeRefresh } from '../playground/use-scope-refresh.svelte'
  import { useShowcaseFit } from './use-showcase-fit.svelte'

  // Optional resizable demo stage. The page supplies only its demo content and
  // the frame bounds; the shell owns the host/Resizable/pane chrome, so the
  // harness is written once instead of per page. The frame wraps the live
  // instance too, so the live mount is the pane rather than a sibling node.
  interface StageConfig {
    minWidth: number
    maxWidth?: number | 'parent'
  }

  // `Tabs` generics need a shared state type; the showcase panes read none.
  type ShowcaseTabState = Record<string, never>

  // Every path the page's own pane set can present.
  const PANE_PATHS = ['demo', 'snippet', 'props', 'related'] as const
  type ShowcasePath = (typeof PANE_PATHS)[number]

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
    // Caller-owned preview; the shell renders the code toggle in the title row.
    preview?: SnippetPreview
    // The page's playground history; when present the title row renders the
    // Undo, Redo, and Reset controls and the shell owns the keyboard shortcuts
    // and per-prop row actions.
    history?: PlaygroundHistory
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
    // Requests the tabbed Demo/Props presentation even while the stacked column
    // would fit, for a stage that needs the Demo pane to bound or scroll it.
    forceTabs?: boolean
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
    history,
    fields,
    sync,
    scopeRefresh,
    scopeRefreshWhen,
    forceTabs = false,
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
  useScopeRefresh(
    preview,
    () => scopeRefresh?.(),
    () => scopeRefreshWhen?.() ?? true,
  )

  let feedback = $state('')
  let copyTimer: ReturnType<typeof setTimeout> | null = null
  // Tabbed pages keep both panes mounted; the tab choice is shell state, not
  // page state, so a Reset never changes the pane the user is working in.
  let activeTab = $state<ShowcasePath>('demo')
  // The page stacks by default and tabs only when the props table cannot keep
  // its floor at runtime. That is the whole rule: width is never a ruler (both
  // modes give the table the same width), and a narrow but tall page keeps the
  // stacked layout while its content fits. A page with no props table stays
  // stacked at every size, since it has no tab set to present.
  let pageEl = $state<HTMLElement | null>(null)
  // Fit-hook refs, bound declaratively by the panes' own content roots.
  let demoPaneEl = $state<HTMLElement | null>(null)
  let demoContentEl = $state<HTMLElement | null>(null)
  let propsPaneEl = $state<HTMLElement | null>(null)
  let snippetPaneEl = $state<HTMLElement | null>(null)
  // The panes the stacked column actually shows: the demo, the props pane when
  // the page has rows, and the open editor. The tab list below is the single
  // source for both the rendered panes and this gap count, so an open preview
  // without a `code` seed cannot over-count a gap.
  const stackedPaneCount = $derived(buildTabs(false).filter(tab => !tab.pane?.hidden).length)

  // The pane holding keyboard focus, tracked from the page's own focus events.
  // A touch keyboard shrinks the layout viewport (app.html's resizes-content
  // widget), which the fit rule reads as a shorter page and can answer by
  // switching to tabs mid-edit. Hiding the pane the reader is typing in would
  // drop focus, close the keyboard, and undo the resize — a loop that blocks
  // editing — so the focused pane is the one presented. `focusin` records it
  // before the resize lands, while the fit loop's landing callback below runs
  // only after the switched layout has already rendered.
  let focusedPane = $state<ShowcasePath | null>(null)

  function focusPane(path: ShowcasePath) {
    focusedPane = path
    // While tabbed, the pane the reader focuses is the one presented, so a
    // background re-measure can never leave their pane hidden behind the tab.
    if (tabbed) activeTab = path
  }

  // The fit loop owns the container and pane measurement, the frozen snapshot,
  // the remaining-height budget, the mode, and the landing rule; the page only
  // supplies its element refs and current inputs.
  const fit = useShowcaseFit({
    pageEl: () => pageEl,
    demoPaneEl: () => demoPaneEl,
    demoContentEl: () => demoContentEl,
    propsPaneEl: () => propsPaneEl,
    snippetPaneEl: () => snippetPaneEl,
    hasFields: () => fields != null,
    previewOpen: () => preview.open,
    paneCount: () => stackedPaneCount,
    forceTabs: () => forceTabs,
    setActiveTab: tab => {
      // Entering tabs while a pane holds focus lands there instead of on the
      // rule's Demo/Snippet choice, so leaving the field never re-hides its pane.
      activeTab = focusedPane !== null && tabs.some(candidate => candidate.path === focusedPane) ? focusedPane : tab
    },
  })
  const tabbed = $derived(fit.tabbed)
  const tabs = $derived(buildTabs(tabbed))

  // A pane that holds focus always stays presented, so the mode switch never
  // hides the field being edited; otherwise the reader's tab decides.
  const presentedTab = $derived(
    tabbed && focusedPane !== null && tabs.some(tab => tab.path === focusedPane) ? focusedPane : activeTab,
  )
  // The panes read no per-tab state; `Tabs` still takes the shared object.
  const tabState: ShowcaseTabState = {}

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
    const measureStage = () => {
      // A hidden tabbed pane measures zero; keep the last real height until
      // the pane is shown and the observer fires again.
      const height = content.offsetHeight
      if (height > 0) stageHeight = height
    }
    measureStage()
    const observer = new ResizeObserver(measureStage)
    observer.observe(content)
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

  function resetPlayground() {
    // The history core records page Reset as its own sealed undo step and
    // clears the per-prop stacks; page state is not reset outside it.
    history?.reset()
  }

  function rowHistory(field: FieldConfig) {
    if (!history) return undefined
    if (field.editor == null && field.historyScope == null) return undefined
    return fieldHistory(history, field)
  }

  // One tab list for both presentations, so the rendered panes and the fit
  // rule's gap count read the same data. The stacked column keeps the editor
  // pane present (hidden while closed) so the fit measurement can observe its
  // height; the tabbed presentation on measured pages lists the Snippet tab
  // only while the editor is open, so closing it drops the tab and leaves the
  // title-row toggle as the reopen path. Forced-tabs pages always list Snippet
  // and omit the toggle.
  function buildTabs(isTabbed: boolean): Tab<ShowcaseTabState>[] {
    const tabs: Tab<ShowcaseTabState>[] = [
      {
        label: i18n.t('showcase.demo'),
        path: 'demo',
        content: demoPane,
        pane: { grow: 'shrink' },
      },
    ]
    // A forced-tabs page always lists Snippet: tabs are permanent there, so
    // the source pane needs no title-row toggle to exist first.
    if (code && (!isTabbed || preview.open || forceTabs)) {
      tabs.push({
        label: i18n.t('showcase.snippet'),
        path: 'snippet',
        content: snippetPane,
        pane: { hidden: !preview.open },
      })
    }
    if (fields) {
      tabs.push({
        label: i18n.t('showcase.props'),
        path: 'props',
        content: propsPane,
        pane: { grow: 'fill', minHeight: PROPS_PANE_MIN_HEIGHT },
      })
    }
    tabs.push({
      label: i18n.t('showcase.related'),
      path: 'related',
      content: relatedPane,
      pane: { hidden: true },
    })
    return tabs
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

{#snippet undoIcon()}
  <UndoIcon />
{/snippet}

{#snippet redoIcon()}
  <RedoIcon />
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
    <div data-showcase-demo data-showcase-live={preview.live ? '' : undefined} class={FRAME_ROW}>
      <div data-showcase-stage-host class={FRAME_HOST}>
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
    <div bind:this={preview.liveEl} data-showcase-demo data-showcase-live="" class={FRAME_ROW}></div>
  {:else}
    <div data-showcase-demo class={FRAME_ROW}>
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
      bind:this={snippetPaneEl}
      onfocusin={() => focusPane('snippet')}
      class={tabbed ? 'flex min-h-0 flex-1 flex-col gap-3' : 'max-h-[60dvh] overflow-x-clip overflow-y-auto'}>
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
      {#if (code && !(tabbed && forceTabs)) || history}
        <!-- The titlebar actions sit in a content-sized flex group; the
          default `w-full` row would resolve against that content width and
          overflow the pane at narrow viewports. Keep the row content-sized.
          History actions read Undo, Redo, Reset: the navigation pair first,
          then Reset as the destructive restore. -->
        <Buttons className="flex shrink-0 items-center gap-[var(--buttons-gap)]">
          {#if code && !(tabbed && forceTabs)}
            <!-- The toggle stays in both modes on measured pages: stacked it
              opens the editor in place, tabbed it opens and closes the Snippet
              tab. A forced-tabs page always lists Snippet, so it omits the
              toggle. -->
            <Button
              variant="ghost"
              icon={codeIcon}
              ariaLabel={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              ariaExpanded={preview.open}
              tooltip={preview.open ? i18n.t('showcase.hideCode') : i18n.t('showcase.showCode')}
              onClick={toggleCode} />
          {/if}
          {#if history}
            <Button
              variant="ghost"
              icon={undoIcon}
              ariaLabel={i18n.t('common.undo')}
              tooltip={history.canUndo ? i18n.t('common.undo') : i18n.t('common.nothingToUndo')}
              disabled={!history.canUndo}
              onClick={() => history.undo()} />
            <Button
              variant="ghost"
              icon={redoIcon}
              ariaLabel={i18n.t('common.redo')}
              tooltip={history.canRedo ? i18n.t('common.redo') : i18n.t('common.nothingToRedo')}
              disabled={!history.canRedo}
              onClick={() => history.redo()} />
            <Button
              variant="ghost"
              icon={resetIcon}
              ariaLabel={i18n.t('common.reset')}
              tooltip={i18n.t('common.reset')}
              onClick={resetPlayground} />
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
      visible heading), so `region` locators keep resolving "Props". The pane's
      floor rides its `pane.minHeight` data (`PROPS_PANE_MIN_HEIGHT`) rather than
      a stylesheet rule, and the fit rule reads that rendered `min-height` back
      instead of restating it. -->
    <section
      data-showcase-props
      bind:this={propsPaneEl}
      onfocusin={() => focusPane('props')}
      aria-label={i18n.t('showcase.props')}
      class="flex min-h-0 flex-1 flex-col"
      style="min-height: inherit">
      <FieldTable {fields} {rowHistory} {...docsHeaders(i18n)} />
    </section>
  {/if}
{/snippet}

{#snippet demoPane()}
  <!-- The content keeps its natural height so the shell can measure the demo's
    own height. Only a tabbed Demo pane scrolls; a stacked page that can tab has
    already fit the demo above the props floor and clips its body at the shared
    clip margin (see the stylesheet), so a control's invisible hit-area overhang
    cannot scroll it. A page with no props table cannot tab away, so its stacked
    body keeps scrolling. -->
  <div
    data-showcase-pane-body
    bind:this={demoPaneEl}
    onfocusin={() => focusPane('demo')}
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-x-clip overflow-y-auto">
    <div
      data-showcase-demo-content
      bind:this={demoContentEl}
      class="flex min-h-0 flex-1 flex-col gap-3">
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
  <div onfocusin={() => focusPane('related')}>
    <RelatedNav />
  </div>
{/snippet}

<!-- One tree for both presentations. Stacked is the base: the shared `Tabs`
  renders its `stacked` variant (no strip, every pane in one column, each sized
  by its own `pane` data) until the fit loop finds the props table would drop
  below its floor, when `data-showcase-layout='tabs'` presents the same panes as
  tabs. Every pane stays mounted in both modes, so a live demo, the editor, and
  the props table survive a mode change; the fit loop's landing rule only picks
  the pane to reveal. The stacked layout keeps the demo block at its natural
  height above the table, and the table takes the leftover. -->
<div
  bind:this={pageEl}
  data-showcase-block
  data-showcase-layout={tabbed ? 'tabs' : 'stacked'}
  data-showcase-force-tabs={forceTabs ? '' : undefined}
  data-showcase-tab-capable={fields ? '' : undefined}
  class={`showcase-page flex h-full w-full flex-col gap-3 px-4 pt-3 sm:px-7 ${tabbed && forceTabs && presentedTab === 'demo' ? 'pb-0' : 'pb-3'}`}
  onfocusout={() => (focusedPane = null)}>
  {@render titleBar()}
  <!-- The stacked mode shows the related chips under the title, in DOM order
    before the panes; the tabbed mode hides this row and uses the Related pane.
    One nav is exposed at a time, so visual and traversal order always agree. -->
  <div data-showcase-related-row>
    <RelatedNav />
  </div>
  <Tabs
    {tabs}
    state={tabState}
    activePath={presentedTab}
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
     relation. On measured pages the title-row code toggle stays in both modes
     so the editor can be closed while tabbed; forced-tabs pages omit it. */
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

  /* A forced-tabs page bounds its Demo pane for a stage that needs the full
     height (e.g. DataTable's fill layout), so the demo fills the content block
     and therefore the pane. Other tabbed pages keep their demo's natural height
     (a config panel stays directly under it), and stacked keeps natural height
     so the fit rule can measure it. */
  .showcase-page[data-showcase-layout='tabs'][data-showcase-force-tabs] [data-showcase-demo] {
    flex: 1 1 auto;
    min-height: 0;
  }

  /* Fill the pane's height. Only a page that can tab has already proven the
     demo fits above the props floor (it tabs otherwise), so its stacked body
     clips instead of scrolling: a control's invisible hit-area overhang must not
     become a phantom scrollbar. A page with no props table has no tab to escape
     to, so its body keeps scrolling rather than clipping content with no way to
     reach it. The shared clip margin keeps a flush control's focus ring and hit
     area. Only the tabbed Demo pane is a demo scrollport. */
  .showcase-page[data-showcase-layout='stacked'][data-showcase-tab-capable] [data-showcase-pane-body] {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: clip;
    overflow-clip-margin: var(--stage-clip-margin);
  }
</style>
