<script lang="ts">
  import type { Snippet } from 'svelte'
  import '#lib/styles.css'
  import { page } from '$app/state'
  import { APP_SHELL_CONTENT_CLASS, APP_SHELL_DEFAULT_WIDTH } from '#lib/app-shell.js'
  import AppShell from '#lib/components/AppShell.svelte'
  import Button from '#lib/components/Button.svelte'
  import MenuIcon from '#lib/icons/MenuIcon.svelte'
  import type { AppShellHeaderApi } from '#lib/app-shell.js'
  import LanguageMenu from './_chrome/LanguageMenu.svelte'
  import SearchInput from '#lib/components/SearchInput.svelte'
  import ThemeMenu from './_chrome/ThemeMenu.svelte'
  import { createAppI18n, setI18nContext } from '#lib/i18n/store.svelte.js'
  import { SHOWCASE_COMPONENTS } from '#showcase/index/showcase-components.js'
  import { getPickerOpen, setPickerOpen, dismissPicker } from '#showcase/index/showcase-picker.svelte.js'
  import type { LayoutData } from './$types'

  // One i18n store per app instance; children read it through the context.
  const i18n = createAppI18n()
  setI18nContext(i18n)

  let { children, data }: { children: Snippet; data: LayoutData } = $props()

  const pickerOpen = $derived(getPickerOpen())

  let query = $state('')
  let paneSize = $state(APP_SHELL_DEFAULT_WIDTH)

  // The left pane is caller-controlled: it owns `open`/`size` and observes every
  // change through the callbacks, so the shell tracks them and the picker stays
  // in sync with the route chrome.
  const layoutLeft = $derived({
    open: pickerOpen,
    size: paneSize,
    resizeLabel: i18n.t('splitter.resize'),
    onOpenChange: setPickerOpen,
    onSizeChange: (value: number) => (paneSize = value),
  })

  const currentPath = $derived(page.url.pathname)

  // Below the shell's desktop breakpoint the picker floats over the page, so a
  // component link opens its target behind an overlay. Navigation dismisses it
  // to reveal the new page; a docked pane on desktop stays as the persistent
  // browser it is. The shell reports its resolved presentation (the same
  // container ruler it lays the pane out with) instead of a second breakpoint.
  let floating = $state(false)
  let seenPath: string | undefined = undefined
  $effect(() => {
    if (seenPath === undefined) {
      seenPath = currentPath
      return
    }
    if (currentPath === seenPath) return
    seenPath = currentPath
    if (floating) dismissPicker()
  })

  function handleLayoutModeChange(next: boolean): void {
    floating = next
  }

  // A floating picker covers the page its link opens, so activating a link
  // dismisses it even when the target is the page already on screen (the route
  // effect cannot see that case). A docked pane stays put, and a modifier click
  // opens elsewhere, so it leaves this page's pane alone.
  function handleComponentLinkClick(event: MouseEvent): void {
    if (!floating) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    dismissPicker()
  }

  const filteredComponents = $derived.by(() => {
    const needle = query.trim().toLowerCase()
    if (needle === '') return SHOWCASE_COMPONENTS
    return SHOWCASE_COMPONENTS.filter(component => component.name.toLowerCase().includes(needle))
  })
</script>

<div class="h-dvh">
  <AppShell
    content="3xl"
    left={layoutLeft}
    classNames={{ header: 'flex-wrap' }}
    onLayoutModeChange={handleLayoutModeChange}>
    {#snippet header(api: AppShellHeaderApi)}
      <div class="flex flex-none items-center gap-[var(--shell-title-gap)]">
        <Button
          variant="secondary"
          size={api.size}
          ariaLabel={i18n.t('showcase.toggleComponents')}
          ariaExpanded={api.open}
          tooltip={i18n.t('showcase.toggleComponents')}
          tooltipAlign="left"
          preventFocusSteal
          onClick={api.toggleLeft}>
          {#snippet icon()}
            <MenuIcon />
          {/snippet}
        </Button>
        <h1
          class="flex-none text-[length:var(--shell-title)] font-semibold tracking-tight whitespace-nowrap text-slate-200">
          {i18n.t('showcase.title')}
        </h1>
      </div>
      <div class="flex flex-none items-center gap-2">
        <ThemeMenu align="right" />
        <LanguageMenu align="right" />
      </div>
    {/snippet}
    {#snippet leftPane()}
      <div class="px-3 pt-2">
        <SearchInput bind:value={query} ariaLabel={i18n.t('showcase.searchComponents')} clearable fullWidth />
      </div>
      <nav class="min-h-0 flex-1 overflow-y-auto px-3 pb-3" tabindex="-1" aria-label={i18n.t('showcase.components')}>
        <ul class="flex flex-col gap-1">
          {#each filteredComponents as component (component.slug)}
            {const active = $derived(currentPath === `/components/${component.slug}`)}
            <li>
              <a
                href={`/components/${component.slug}`}
                aria-current={active ? 'page' : undefined}
                onclick={handleComponentLinkClick}
                class={`block rounded-md px-3 py-2 text-sm transition outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40 motion-reduce:transition-none ${
                  active ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-300 hover:bg-slate-800 hover:text-cyan-200'
                }`}>
                {component.name}
              </a>
            </li>
          {/each}
        </ul>
      </nav>
    {/snippet}
    <div class={`${APP_SHELL_CONTENT_CLASS} h-full`}>
      {@render children()}
    </div>
  </AppShell>
</div>

{#if data?.devTag}
  <div
    class="fixed bottom-0 left-0 z-50 flex max-w-72 bg-lime-400 px-3 py-2 text-sm font-bold text-green-950"
    title={data.devTag}>
    <span class="min-w-0 truncate">{data.devTag}</span>
  </div>
{/if}
