<script lang="ts" generics="TState">
  import type { Snippet } from 'svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { ICON_RATIO, type SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  const i18n = getI18nContext()

  // The stacked presentation sizes each pane from its own data instead of the
  // host styling the tab host's internals: how the pane takes the column's
  // leftover height, the floor it keeps, and whether it belongs in the column.
  export interface TabPane {
    // `auto` keeps the natural height (default), `shrink` keeps it but yields
    // to a filling pane, `fill` takes the column's leftover.
    grow?: 'auto' | 'shrink' | 'fill'
    // A CSS length the caller owns; the tab host never picks the floor.
    minHeight?: string
    // Keep the pane out of the stacked column; ignored while tabbed.
    hidden?: boolean
  }

  export interface Tab<TState> {
    label: string
    path: string
    // Decorative glyph beside (or, in the footer bar, above) the label; the
    // label remains the accessible name.
    icon?: Snippet
    toolbar?: Snippet<[TState]>
    // Optional for nav-only bars: no pane wrapper renders without it.
    content?: Snippet<[TState]>
    // Stacked presentation only; ignored while tabbed.
    pane?: TabPane
  }

  interface Props<TState> {
    tabs: Tab<TState>[]
    state: TState
    pathname?: string
    // Controlled active path. When set, the caller owns the selection and
    // clicks report through `onSelect` instead of moving internal state, so a
    // switch can be refused or paired with side effects.
    activePath?: string
    onSelect?: (path: string) => void
    ariaLabel?: string
    className?: string
    // Presentation variant. `underline` (default) is the bordered baseline
    // strip where each tab carries a bottom accent on the active one;
    // `segmented` is the compact icon-and-label pill bar inside a bordered nav
    // (nav-only when no tab carries `content` or `toolbar`); `stacked` drops the strip and lays
    // every pane in one column, sized by each tab's `pane`; `footer` is the
    // full-width equal-cell bottom bar with icons over labels.
    // With `variant="stacked"`, `pathname`, `activePath`, `onSelect`, `matchPath`,
    // `toolbar`, `ariaLabel`, and `className` are inert.
    variant?: 'segmented' | 'underline' | 'stacked' | 'footer'
    // Route-mode active matching: exact path equality by default, or a link
    // plus its slash-delimited subpaths with `prefix`.
    matchPath?: 'exact' | 'prefix'
    size?: SizeInput
    // Render every pane and hide the inactive ones instead of unmounting
    // them, so a pane's live state (an editor, a table's own scroll) survives
    // a switch. Off by default: a pane with no live state should not stay
    // mounted. The per-tab toolbar still follows the selection; live toolbar
    // state belongs outside its snippet. A hidden pane carries the `hidden`
    // display utility rather than the attribute: the attribute's UA rule is
    // `!important`, so a host could not re-present the panes (the showcase's
    // stacked variant shows them all on a wide container). Like every utility
    // here, that hide needs the package stylesheet.
    keepMounted?: boolean
  }

  let {
    tabs,
    state: tabState,
    pathname,
    activePath: controlledPath,
    onSelect,
    ariaLabel,
    className = '',
    variant = 'underline',
    matchPath = 'exact',
    size = 'md',
    keepMounted = false,
  }: Props<TState> = $props()

  // Fixed ratios of the size dimension, calibrated so `md` reproduces the
  // original tab bar: a 14px label, 12/8 tab padding, an 8px tab radius, and the
  // nav's 4px padding and 12px radius. The underline variant's top-corner radius
  // is its own ratio (6px at `md`), matching its reference strip.
  const PAD_X_RATIO = 0.75
  const TABS_RATIOS = {
    font: 0.875,
    padX: PAD_X_RATIO,
    padY: 0.5,
    radius: 0.5,
    underlineRadius: 0.375,
    navPad: 0.25,
    navRadius: 0.75,
    // The stacked column gap is the tab padding's ratio (12px at `md`).
    stackGap: PAD_X_RATIO,
    // The icon slot is the size dimension; the glyph inside it renders at
    // `ICON_RATIO`, so a sized tab keeps the shared slot-to-glyph relation.
    iconSlot: 1,
    icon: ICON_RATIO,
    // 7.5px at `md`.
    iconGap: 0.46875,
    // The segmented bar's item gap; the underline strip spaces with `nav-pad`.
    navGap: 0,
  }
  // The segmented pill bar is the compact icon-and-label navigation style:
  // a 14px label, 10/6 padding, 6px tab radius, 2px nav padding and item gap,
  // 8px nav radius; its label font, icon, and icon gap follow the underline
  // variant's shared ratio set.
  const SEGMENTED_TABS_RATIOS = {
    ...TABS_RATIOS,
    padX: 0.625,
    padY: 0.375,
    radius: 0.375,
    navPad: 0.125,
    navRadius: 0.5,
    navGap: 0.125,
  }
  // The footer bar is the mobile bottom bar: 10px semibold label, 12/6
  // padding, a 2.3px icon-to-label gap over equal-width columns, and the shared
  // icon ratio inherited from TABS_RATIOS.
  const FOOTER_TABS_RATIOS = {
    ...TABS_RATIOS,
    font: 0.625,
    padY: 0.375,
    navPad: 0,
    navRadius: 0,
    iconGap: 0.14375,
  }

  const isSegmented = $derived(variant === 'segmented')
  const isFooter = $derived(variant === 'footer')
  const activeRatios = $derived(isSegmented ? SEGMENTED_TABS_RATIOS : isFooter ? FOOTER_TABS_RATIOS : TABS_RATIOS)
  const metrics = $derived(dimensionMetrics(size, activeRatios))
  const tabsStyle = $derived(sizeVarStyle('tabs', metrics))

  const isUnderline = $derived(variant === 'underline')
  const isStacked = $derived(variant === 'stacked')
  const hasContent = $derived(tabs.some(tab => tab.content !== undefined))
  const hasToolbar = $derived(tabs.some(tab => tab.toolbar !== undefined))
  const isBar = $derived(isFooter || (isSegmented && !hasContent && !hasToolbar))

  // Built-in header row classes; `className` appends to these. The underline
  // strip paints its baseline across the row's *content* box (a background
  // clipped to `content-box`), so a caller's horizontal padding keeps its
  // insets and the toolbar sits above the line instead of clipping it.
  const HEADER_ROW_CLASS = 'sticky top-0 z-10 flex w-full flex-wrap items-center justify-between gap-2 bg-transparent'
  const BASELINE_CLASS =
    'bg-[linear-gradient(var(--color-slate-800),var(--color-slate-800))] [background-size:100%_1px] bg-bottom bg-no-repeat bg-clip-content bg-origin-content'
  const headerRowClass = $derived(
    `${HEADER_ROW_CLASS} ${isUnderline ? `items-end ${BASELINE_CLASS} mb-3` : 'pb-3'} ${className}`,
  )

  const SEGMENTED_NAV_CLASS =
    'inline-flex items-center gap-[var(--tabs-nav-gap)] rounded-[var(--tabs-nav-radius)] border border-slate-800 bg-slate-900/70 p-[var(--tabs-nav-pad)]'
  // The underline nav keeps its single-line content basis, so a toolbar that no
  // longer fits drops to its own row instead of squeezing the tabs into a stack.
  const UNDERLINE_NAV_CLASS = 'flex min-w-0 grow basis-[max-content] flex-wrap items-end gap-[var(--tabs-nav-pad)]'
  // The footer and nav-only segmented bars own their compact chrome;
  // `className` appends to the bar itself rather than to a separate header row.
  const FOOTER_BAR_CLASS = 'flex flex-none items-stretch border-t border-slate-800 bg-slate-950 pb-[env(safe-area-inset-bottom)]'

  function tabClass(active: boolean): string {
    const base =
      'text-[length:var(--tabs-font)] transition outline-none focus-visible:ring-2 motion-reduce:transition-none'
    if (isUnderline) {
      return `${base} font-medium inline-flex items-center gap-[var(--tabs-icon-gap)] rounded-t-[var(--tabs-underline-radius)] border-b-2 px-[var(--tabs-pad-x)] py-[var(--tabs-pad-y)] focus-visible:ring-inset focus-visible:ring-cyan-500/45 ${
        active
          ? 'border-cyan-500 text-slate-200 hover:bg-slate-900/60'
          : 'border-transparent text-slate-400 hover:bg-slate-900/60 hover:text-cyan-300 focus-visible:text-cyan-300'
      }`
    }
    if (isFooter) {
      return `${base} font-semibold flex flex-1 flex-col items-center justify-center gap-[var(--tabs-icon-gap)] border-t-2 px-[var(--tabs-pad-x)] py-[var(--tabs-pad-y)] focus-visible:ring-inset focus-visible:ring-cyan-500/45 ${
        active ? 'border-cyan-400 text-cyan-200' : 'border-transparent text-slate-400 hover:text-slate-200'
      }`
    }
    return `${base} font-medium inline-flex items-center gap-[var(--tabs-icon-gap)] rounded-[var(--tabs-radius)] px-[var(--tabs-pad-x)] py-[var(--tabs-pad-y)] focus-visible:ring-cyan-500 ${
      active ? 'bg-slate-800 text-cyan-200' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
    }`
  }

  // `auto` keeps the natural height, `shrink` keeps it but yields to a filling
  // pane, `fill` takes the column's leftover. A hidden pane drops the flex
  // utilities entirely so the display utility never competes with them.
  const STACKED_PANE_FLEX = {
    auto: 'flex-none',
    shrink: 'flex-[0_1_auto]',
    fill: 'flex-1',
  } as const

  function stackedPaneClass(tab: Tab<TState>): string {
    if (tab.pane?.hidden) return 'hidden'
    const grow = tab.pane?.grow ?? 'auto'
    return `flex min-h-0 flex-col ${STACKED_PANE_FLEX[grow]}`
  }

  function stackedPaneStyle(tab: Tab<TState>): string | undefined {
    return tab.pane?.minHeight ? `min-height:${tab.pane.minHeight}` : undefined
  }

  // One pane element per tab in either presentation, so a variant switch moves
  // no mounted content: only the class and the inline floor change.
  function paneClass(tab: Tab<TState>): string {
    if (isStacked) return stackedPaneClass(tab)
    if (keepMounted && tab.path !== activeTab?.path) return 'hidden'
    return 'flex min-h-0 flex-1 flex-col'
  }

  function paneStyle(tab: Tab<TState>): string | undefined {
    return isStacked ? stackedPaneStyle(tab) : undefined
  }

  // Derived (not a plain const) so locale switches re-resolve the label.
  const resolvedAriaLabel = $derived(ariaLabel ?? i18n.t('tabs.label'))

  let localPath = $state('')

  function isRouteActive(path: string): boolean {
    if (pathname === undefined) return false
    if (pathname === path) return true
    return matchPath === 'prefix' && pathname.startsWith(`${path}/`)
  }

  // One tab owns the route even when a prefix match also covers its ancestors:
  // the longest matching path wins, so nested links never mark two current
  // pages or render the wrong pane.
  const routeMatch = $derived(
    pathname === undefined
      ? undefined
      : tabs.filter(tab => isRouteActive(tab.path)).sort((a, b) => b.path.length - a.path.length)[0],
  )

  // A prefix-matched ancestor is the current section, not the current page.
  function routeCurrent(path: string): 'page' | 'true' | undefined {
    if (routeMatch?.path === path) return pathname === path ? 'page' : 'true'
    if (matchPath === 'prefix' && pathname !== undefined && pathname.startsWith(`${path}/`)) return 'true'
    return undefined
  }

  // Link mode keys off `pathname`; otherwise a controlled `activePath` wins over
  // internal state, so the caller's selection (and its refusal) is the truth.
  const selectedPath = $derived(pathname ?? controlledPath ?? localPath)
  const activeTab = $derived(
    pathname === undefined
      ? (tabs.find(tab => tab.path === selectedPath) ?? tabs[0])
      : (routeMatch ?? tabs[0]),
  )

  // Nav-only bars generate no box, so the bar lands directly in its host row;
  // any panes or toolbar bring the usual column wrapper back.
  const rootClass = $derived(
    isStacked
      ? 'flex min-h-0 flex-1 flex-col gap-[var(--tabs-stack-gap)]'
      : isBar && !hasContent && !hasToolbar
        ? 'contents'
        : 'flex min-h-0 flex-1 flex-col',
  )

  function selectPath(path: string): void {
    if (controlledPath !== undefined) onSelect?.(path)
    else localPath = path
  }
</script>

{#snippet tabFace(icon: Snippet | undefined, label: string)}
  {#if icon}
    <span
      class="inline-flex h-[var(--tabs-icon-slot)] w-[var(--tabs-icon-slot)] shrink-0 items-center justify-center [&_svg]:h-[var(--tabs-icon)] [&_svg]:w-[var(--tabs-icon)]"
      aria-hidden="true">
      {@render icon()}
    </span>
  {/if}
  {label}
{/snippet}

{#snippet tabCells()}
  {#each tabs as tab (tab.path)}
    {#if pathname !== undefined}
      <a
        href={tab.path}
        aria-current={routeCurrent(tab.path)}
        onclick={event => {
          if (tab.path === pathname) {
            event.preventDefault()
          }
        }}
        class={tabClass(routeMatch?.path === tab.path)}>
        {@render tabFace(tab.icon, tab.label)}
      </a>
    {:else}
      <button
        type="button"
        aria-pressed={tab.path === activeTab?.path}
        onclick={() => selectPath(tab.path)}
        class={tabClass(tab.path === activeTab?.path)}>
        {@render tabFace(tab.icon, tab.label)}
      </button>
    {/if}
  {/each}
{/snippet}

{#snippet bar()}
  <svelte:element
    this={pathname === undefined ? 'div' : 'nav'}
    role={pathname === undefined ? 'group' : undefined}
    aria-label={resolvedAriaLabel}
    data-tabs-header=""
    class={`${isFooter ? FOOTER_BAR_CLASS : SEGMENTED_NAV_CLASS}${className ? ` ${className}` : ''}`}>
    {@render tabCells()}
  </svelte:element>
  {#if activeTab?.toolbar}
    <div class="flex items-center gap-2">
      {@render activeTab.toolbar(tabState)}
    </div>
  {/if}
{/snippet}

<div data-tabs-root class={rootClass} style={tabsStyle}>
  {#if !isStacked && !(isFooter && hasContent)}
    {#if isBar}
      {@render bar()}
    {:else}
      <div class={headerRowClass} data-tabs-header>
        <!-- A route-mode strip links, so it is a nav landmark; a selection strip
             only toggles panes, so it is a labelled group instead. -->
        <svelte:element
          this={pathname === undefined ? 'div' : 'nav'}
          role={pathname === undefined ? 'group' : undefined}
          aria-label={resolvedAriaLabel}
          class={isUnderline ? UNDERLINE_NAV_CLASS : SEGMENTED_NAV_CLASS}>
          {@render tabCells()}
        </svelte:element>
        {#if activeTab?.toolbar}
          <div class={isUnderline ? 'flex items-center gap-2 pb-[var(--tabs-pad-y)]' : 'flex items-center gap-2'}>
            {@render activeTab.toolbar(tabState)}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
  {#each tabs as tab (tab.path)}
    {#if tab.content && (isStacked || keepMounted || tab.path === activeTab?.path)}
      <div data-tabs-pane={tab.path} class={paneClass(tab)} style={paneStyle(tab)}>
        {@render tab.content(tabState)}
      </div>
    {/if}
  {/each}
  {#if !isStacked && isFooter && hasContent}
    {@render bar()}
  {/if}
</div>
