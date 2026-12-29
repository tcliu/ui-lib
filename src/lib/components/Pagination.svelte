<script module lang="ts">
  import { SELECT_RATIOS } from './select-dropdown-styles'

  // Continuous chrome: every metric is a fixed ratio of the size dimension
  // (calibrated at the md default), so numeric sizes scale smoothly instead
  // of snapping to tiers.
  export const PAGINATION_RATIOS = {
    padY: SELECT_RATIOS.padY,
    padX: 0.7,
    font: SELECT_RATIOS.font,
    icon: 0.75,
    gap: 0.375,
    pageSizeGap: 0.4,
    radius: SELECT_RATIOS.radius,
  }
  export type PaginationRatios = typeof PAGINATION_RATIOS
  export type PaginationRatioOverrides = Partial<PaginationRatios>
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import NumberInput from './NumberInput.svelte'
  import SelectDropdown from './SelectDropdown.svelte'
  import ChevronLeftIcon from '#lib/icons/ChevronLeftIcon.svelte'
  import ChevronRightIcon from '#lib/icons/ChevronRightIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import type { PaginationLabels } from './pagination-labels'
  import {
    ALL_PAGE_SIZE_OPTION,
    DEFAULT_PAGE_SIZE_OPTIONS,
    pageSizeOptionKey,
    resolvePageSize,
    type PageSizeOption,
    type PageSizeValue,
  } from './pagination-options'
  import { withLine } from './text-input-metrics'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  const i18n = getI18nContext()

  interface Props {
    total: number
    pageSize: PageSizeValue
    currentPage: number
    size?: SizeInput
    // Partial override of the pagination chrome ratios.
    ratios?: PaginationRatioOverrides
    className?: string
    onPageChange: (page: number) => void
    onPageSizeChange?: (size: PageSizeValue) => void
    // Page-size choices offered by the dropdown; defaults to [10, 20, 50, 100, 'all'].
    // `'all'` adds an "All" choice showing every row on one page.
    pageSizeOptions?: PageSizeOption[]
    // Per-field label overrides; each unset field falls back to its i18n key.
    labels?: PaginationLabels
    // Presentation. `numbered` (default) is the paged blocks with the
    // page-size selector; `compact` is previous/next around a "Page X of Y"
    // summary and omits the page-size selector.
    variant?: 'numbered' | 'compact'
    // Arbitrary trailing content pinned to the pagination row's right edge
    // (e.g. a row total). Omitted when undefined.
    trailing?: Snippet
  }

  let {
    total,
    pageSize,
    currentPage,
    size = 'md',
    ratios,
    className = '',
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
    labels,
    variant = 'numbered',
    trailing,
  }: Props = $props()

  // Derived (not plain consts) so locale switches re-resolve the labels.
  const resolvedPreviousLabel = $derived(labels?.previous ?? i18n.t('pagination.previous'))
  const resolvedNextLabel = $derived(labels?.next ?? i18n.t('pagination.next'))
  const resolvedPageSizeLabel = $derived(labels?.pageSize ?? i18n.t('pagination.pageSize'))
  const resolvedCurrentPageLabel = $derived(labels?.current ?? i18n.t('pagination.current'))
  const resolvedPaginationLabel = $derived(labels?.nav ?? i18n.t('pagination.label'))
  const resolvedAllLabel = $derived(labels?.all ?? i18n.t('pagination.all'))

  const PAGE_JUMP_DELTA = 2
  // The page-size picker sits at the bottom edge of the page, so its phone sheet
  // follows the common mobile-layout breakpoint (`sm`, 40rem) instead of the
  // narrower shared phone token; a viewport that still shows a mobile bottom bar
  // gets the sheet rather than a popover squeezed against the footer.
  const PAGE_SIZE_SHEET_MAX = '39.999rem'

  // Continuous chrome: every metric is a fixed ratio of the size dimension
  // (calibrated at the md default), so numeric sizes scale smoothly instead
  // of snapping to tiers. The raw size flows to the inner page-size dropdown,
  // which interpolates it through the same dimension. The line and vertical
  // padding are the page-size dropdown trigger's own, so every page block
  // lands on its height (see `pgStyle` below); the horizontal padding stays
  // inside that height once a one-digit label, the padding, and the border are
  // added, so the resting cell is floored square by `--pg-btn` instead of being
  // widened by a single digit. The direction glyphs ride a trimmed share of the
  // icon slot (0.75×) so they read lighter than
  // the page numbers. The row and page-size-group gaps scale with the size
  // dimension (0.375× holds the 6px md spacing), and the page-size group takes
  // its own section gap (0.4×, a 20% trim) so it clears the direction buttons
  // at every size.
  const resolvedRatios = $derived(withLine({ ...PAGINATION_RATIOS, ...ratios }))
  const pgMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  // A page block shares the page-size dropdown trigger's box — the select line
  // plus its vertical padding, plus the 1px border top and bottom — so the page
  // buttons, the jump input, and the dropdown all sit at one height. Deriving
  // it from those ratios keeps the two from drifting when either box is tuned.
  const pgStyle = $derived(
    `${sizeVarStyle('pg', pgMetrics)};--pg-btn:calc(var(--pg-line) + 2 * var(--pg-pad-y) + 2px)`,
  )
  const pgIconPx = $derived(pgMetrics.icon)
  // The page-size trigger shares the page blocks' font, vertical padding, and
  // radius, so an override on the pagination keeps both boxes at one height.
  const selectRatios = $derived({
    font: resolvedRatios.font,
    padY: resolvedRatios.padY,
    radius: resolvedRatios.radius,
  })

  const effectivePageSize = $derived(resolvePageSize(pageSize, total))
  const totalPages = $derived(Math.max(1, Math.ceil(total / effectivePageSize)))
  const pageSizeLabel = $derived(
    pageSize === ALL_PAGE_SIZE_OPTION ? resolvedAllLabel : String(pageSize),
  )
  const activePageSizeValue = $derived(pageSizeOptionKey(pageSize))
  const pageSizeChoices = $derived(
    pageSizeOptions.map(option => ({
      value: pageSizeOptionKey(option),
      label: option === ALL_PAGE_SIZE_OPTION ? resolvedAllLabel : String(option),
    })),
  )
  const canGoPrev = $derived(currentPage > 1)
  const canGoNext = $derived(currentPage < totalPages)
  // The compact summary substitutes the caller's placeholders, or resolves the
  // translated template with the live page numbers.
  const resolvedPageOfLabel = $derived(
    labels?.pageOf
      ? labels.pageOf.replace(/\{page\}/g, String(currentPage)).replace(/\{total\}/g, String(totalPages))
      : i18n.t('pagination.pageOf', { page: currentPage, total: totalPages }),
  )

  const iconButtonClass =
    'relative inline-flex h-[var(--pg-btn)] w-[var(--pg-btn)] items-center justify-center rounded-[var(--pg-radius)] border border-slate-700 bg-slate-950 font-semibold text-slate-100 outline-none transition hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100 focus-visible:border-cyan-500 focus-visible:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none'

  // Sizing-only fragment shared by the page buttons and the ellipsis
  // placeholders (which carry no border, surface, or hover chrome).
  const pageButtonBox = 'h-[var(--pg-btn)] min-w-[var(--pg-btn)] px-[var(--pg-pad-x)]'

  const pageButtonClass =
    `relative inline-flex ${pageButtonBox} items-center justify-center rounded-[var(--pg-radius)] border border-slate-700 bg-slate-950 font-semibold text-slate-100 outline-none transition hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100 focus-visible:border-cyan-500 focus-visible:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none`

  const pageNumbers = $derived.by(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1)
    }
    const end = Math.min(totalPages, currentPage + PAGE_JUMP_DELTA)
    const start = Math.max(1, end - PAGE_JUMP_DELTA * 2)
    return Array.from({ length: end - start + 1 }, (_, index) => start + index)
  })

  const showStartEllipsis = $derived(pageNumbers[0] > 1)
  const showEndEllipsis = $derived(pageNumbers[pageNumbers.length - 1] < totalPages)

  let pageJumpInputValue = $state('')
  let pageJumpInput = $state<{ focus: () => void } | null>(null)
  // Set only by an Enter commit that actually navigates: the focused input
  // unmounts on navigation, so the effect below carries focus to the new
  // page's input. Mouse navigation never sets it and never steals focus.
  let refocusJumpInput = false
  let refocusFrame = 0
  // Set by any focusin elsewhere in the app (from a `<svelte:window>`
  // listener) so a fast Tab away is never overridden by the deferred refocus.
  let focusMovedAway = false

  $effect(() => {
    pageJumpInputValue = String(currentPage)
  })

  $effect(() => {
    currentPage
    pageJumpInput
    if (!refocusJumpInput) return
    refocusJumpInput = false
    focusMovedAway = false
    // Cancel any pending frame before scheduling a new one, and skip when
    // focus already moved on, so a fast Tab is never overridden.
    cancelAnimationFrame(refocusFrame)
    refocusFrame = requestAnimationFrame(() => {
      if (focusMovedAway) return
      pageJumpInput?.focus()
    })
  })

  // A page cell is square at rest: the block height floors its width, and only
  // its own label widens it (the content plus the cell's padding and border).
  // CSS alone sizes every cell — the page buttons from their text, the active
  // jump field from its value through `field-sizing` — so an active and an
  // inactive cell holding the same text render the same width.
  //
  // The active page is the editable jump field. It shares the page buttons'
  // box and chrome; the accent text marks it as the current page, and its
  // neutral resting border switches to cyan on focus-visible like the other
  // page blocks so keyboard focus has a contrasting indicator. The fixed width
  // is the fallback for a browser without `field-sizing`: it keeps the square
  // and lets an over-long entry scroll inside it.
  const jumpInputClass =
    'w-[var(--pg-btn)] min-w-[var(--pg-btn)] [@supports(field-sizing:content)]:w-auto [@supports(field-sizing:content)]:field-sizing-content h-[var(--pg-btn)] rounded-[var(--pg-radius)] border border-slate-700 bg-slate-950 px-[var(--pg-pad-x)] text-center text-[length:var(--pg-font)] font-semibold text-cyan-300 outline-none transition hover:border-slate-600 hover:bg-slate-900 focus-visible:border-cyan-500 motion-reduce:transition-none'

  function goToPage(page: number) {
    if (page < 1 || page > totalPages || page === currentPage) {
      return
    }
    onPageChange(page)
  }

  function changePageBy(delta: number) {
    goToPage(currentPage + delta)
  }

  // Commit the typed page; returns whether it navigated. Enter uses the result
  // to refocus the new input, blur discards it and only commits.
  function commitPageInput(): boolean {
    const parsed = Number.parseInt(pageJumpInputValue, 10)
    if (Number.isNaN(parsed)) {
      pageJumpInputValue = String(currentPage)
      return false
    }
    const clamped = Math.min(Math.max(parsed, 1), totalPages)
    if (clamped === currentPage) {
      pageJumpInputValue = String(currentPage)
      return false
    }
    onPageChange(clamped)
    return true
  }

  function handlePageInputBlur() {
    commitPageInput()
  }

  function handlePageInputKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      refocusJumpInput = commitPageInput()
    } else if (event.key === 'Escape') {
      pageJumpInputValue = String(currentPage)
    }
  }

  function handlePageSizeChange(value: string) {
    if (value === ALL_PAGE_SIZE_OPTION) {
      if (pageSize !== ALL_PAGE_SIZE_OPTION) {
        onPageSizeChange?.(ALL_PAGE_SIZE_OPTION)
      }
      return
    }
    const parsed = Number.parseInt(value, 10)
    if (Number.isInteger(parsed) && parsed > 0 && parsed !== pageSize) {
      onPageSizeChange?.(parsed)
    }
  }

  function handleWindowFocusIn(): void {
    focusMovedAway = true
  }
</script>

<svelte:window onfocusin={handleWindowFocusIn} />

<nav
  aria-label={resolvedPaginationLabel}
  style={pgStyle}
  class="flex flex-wrap items-center gap-[var(--pg-gap)] text-[length:var(--pg-font)] text-slate-400 {className}">
  <button
    type="button"
    aria-label={resolvedPreviousLabel}
    disabled={!canGoPrev}
    onclick={() => changePageBy(-1)}
    class={iconButtonClass}>
    <ChevronLeftIcon size={pgIconPx} />
  </button>

  {#if variant === 'compact'}
    <span class="px-[var(--pg-pad-x)] font-semibold text-slate-300">{resolvedPageOfLabel}</span>
  {:else}
    {#if showStartEllipsis}
      <button type="button" onclick={() => goToPage(1)} class={pageButtonClass}>1</button>
      <span class={`inline-flex ${pageButtonBox} items-center justify-center font-semibold text-slate-500`}
        >…</span>
    {/if}

    {#each pageNumbers as pageNum (pageNum)}
      {#if pageNum === currentPage}
        <NumberInput
          bind:this={pageJumpInput}
          bind:value={pageJumpInputValue}
          {size}
          min={1}
          max={totalPages}
          onblur={handlePageInputBlur}
          onkeydown={handlePageInputKeydown}
          ariaLabel={resolvedCurrentPageLabel}
          showControls={false}
          variant="embedded"
          caretAtEnd
          inputClass={jumpInputClass} />
      {:else}
        <button type="button" onclick={() => goToPage(pageNum)} class={pageButtonClass}>{pageNum}</button>
      {/if}
    {/each}

    {#if showEndEllipsis}
      <span class={`inline-flex ${pageButtonBox} items-center justify-center font-semibold text-slate-500`}
        >…</span>
      <button type="button" onclick={() => goToPage(totalPages)} class={pageButtonClass}>{totalPages}</button>
    {/if}
  {/if}

  <button
    type="button"
    aria-label={resolvedNextLabel}
    disabled={!canGoNext}
    onclick={() => changePageBy(1)}
    class={iconButtonClass}>
    <ChevronRightIcon size={pgIconPx} />
  </button>

  {#if variant === 'numbered' && onPageSizeChange}
    <div class="ml-[var(--pg-page-size-gap)] flex items-center gap-[var(--pg-gap)]">
      <span>{resolvedPageSizeLabel}</span>
      <div class="relative">
        <SelectDropdown
          buttonLabel={pageSizeLabel}
          activeValue={activePageSizeValue}
          ariaLabel={resolvedPageSizeLabel}
          phoneSheetTitle={resolvedPageSizeLabel}
          phoneSheetMax={PAGE_SIZE_SHEET_MAX}
          {size}
          ratios={selectRatios}
          options={pageSizeChoices}
          onSelect={handlePageSizeChange}
          emptyLabel={i18n.t('dropdown.noOptions')} />
      </div>
    </div>
  {/if}
  {#if trailing}
    <span class="ml-auto">{@render trailing()}</span>
  {/if}
</nav>
