<script lang="ts" generics="TState">
  import type { Snippet } from 'svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  const i18n = getI18nContext()

  export interface Tab<TState> {
    label: string
    path: string
    toolbar?: Snippet<[TState]>
    content: Snippet<[TState]>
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
    // `segmented` is the pill row inside a bordered nav.
    variant?: 'segmented' | 'underline'
    size?: SizeInput
    // Render every pane and hide the inactive ones instead of unmounting
    // them, so a pane's live state (an editor, a table's own scroll) survives
    // a switch. Off by default: a pane with no live state should not stay
    // mounted. The per-tab toolbar still follows the selection; live toolbar
    // state belongs outside its snippet. A hidden pane carries the `hidden`
    // display utility rather than the attribute: the attribute's UA rule is
    // `!important`, so a host could not re-present the panes (the showcase
    // stacks them on a wide container). Like every utility here, that hide
    // needs the package stylesheet.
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
    size = 'md',
    keepMounted = false,
  }: Props<TState> = $props()

  // Fixed ratios of the size dimension, calibrated so `md` reproduces the
  // original tab bar: a 14px label, 12/8 tab padding, an 8px tab radius, and the
  // nav's 4px padding and 12px radius. The underline variant's top-corner radius
  // is its own ratio (6px at `md`), matching its reference strip.
  const TABS_RATIOS = {
    font: 0.875,
    padX: 0.75,
    padY: 0.5,
    radius: 0.5,
    underlineRadius: 0.375,
    navPad: 0.25,
    navRadius: 0.75,
  }

  const metrics = $derived(dimensionMetrics(size, TABS_RATIOS))
  const tabsStyle = $derived(sizeVarStyle('tabs', metrics))

  const isUnderline = $derived(variant === 'underline')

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

  const NAV_CLASS =
    'inline-flex rounded-[var(--tabs-nav-radius)] border border-slate-700 bg-slate-950 p-[var(--tabs-nav-pad)]'
  // The underline nav keeps its single-line content basis, so a toolbar that no
  // longer fits drops to its own row instead of squeezing the tabs into a stack.
  const UNDERLINE_NAV_CLASS = 'flex min-w-0 grow basis-[max-content] flex-wrap items-end gap-[var(--tabs-nav-pad)]'

  function tabClass(active: boolean): string {
    const base =
      'text-[length:var(--tabs-font)] font-medium transition outline-none focus-visible:ring-2 motion-reduce:transition-none'
    if (isUnderline) {
      return `${base} inline-flex items-center rounded-t-[var(--tabs-underline-radius)] border-b-2 px-[var(--tabs-pad-x)] py-[var(--tabs-pad-y)] focus-visible:ring-inset focus-visible:ring-cyan-500/45 ${
        active
          ? 'border-cyan-500 text-slate-200 hover:bg-slate-900/60'
          : 'border-transparent text-slate-400 hover:bg-slate-900/60 hover:text-cyan-300 focus-visible:text-cyan-300'
      }`
    }
    return `${base} rounded-[var(--tabs-radius)] px-[var(--tabs-pad-x)] py-[var(--tabs-pad-y)] focus-visible:ring-cyan-500 ${
      active ? 'bg-cyan-500 text-onaccent' : 'text-slate-300 hover:text-cyan-300 focus-visible:text-cyan-300'
    }`
  }

  // Derived (not a plain const) so locale switches re-resolve the label.
  const resolvedAriaLabel = $derived(ariaLabel ?? i18n.t('tabs.label'))

  let localPath = $state('')

  // Link mode keys off `pathname`; otherwise a controlled `activePath` wins over
  // internal state, so the caller's selection (and its refusal) is the truth.
  const selectedPath = $derived(pathname ?? controlledPath ?? localPath)
  const activeTab = $derived(tabs.find(tab => tab.path === selectedPath) ?? tabs[0])

  function selectPath(path: string): void {
    if (controlledPath !== undefined) onSelect?.(path)
    else localPath = path
  }
</script>

<div data-tabs-root class="flex min-h-0 flex-1 flex-col" style={tabsStyle}>
  <div class={headerRowClass} data-tabs-header>
    <nav aria-label={resolvedAriaLabel} class={isUnderline ? UNDERLINE_NAV_CLASS : NAV_CLASS}>
      {#each tabs as tab}
        {#if pathname !== undefined}
          <a
            href={tab.path}
            aria-current={tab.path === pathname ? 'page' : undefined}
            onclick={event => {
              if (tab.path === pathname) {
                event.preventDefault()
              }
            }}
            class={tabClass(tab.path === pathname)}>
            {tab.label}
          </a>
        {:else}
          <button
            type="button"
            aria-pressed={tab.path === activeTab?.path}
            onclick={() => selectPath(tab.path)}
            class={tabClass(tab.path === activeTab?.path)}>
            {tab.label}
          </button>
        {/if}
      {/each}
    </nav>
    {#if activeTab?.toolbar}
      <div class={isUnderline ? 'flex items-center gap-2 pb-[var(--tabs-pad-y)]' : 'flex items-center gap-2'}>
        {@render activeTab.toolbar(tabState)}
      </div>
    {/if}
  </div>
  {#if activeTab}
    {#if keepMounted}
      {#each tabs as tab (tab.path)}
        <div
          data-tabs-pane={tab.path}
          class={tab.path === activeTab.path ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          {@render tab.content(tabState)}
        </div>
      {/each}
    {:else}
      <div data-tabs-pane={activeTab.path} class="flex min-h-0 flex-1 flex-col">
        {@render activeTab.content(tabState)}
      </div>
    {/if}
  {/if}
</div>
