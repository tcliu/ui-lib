<script lang="ts">
  import Button from '#lib/components/Button.svelte'
  import Checkbox from '#lib/components/Checkbox.svelte'
  import FormField from '#lib/components/FormField.svelte'
  import SelectDropdown from '#lib/components/SelectDropdown.svelte'
  import Tabs from '#lib/components/Tabs.svelte'
  import DashboardIcon from '#lib/icons/DashboardIcon.svelte'
  import GridIcon from '#lib/icons/GridIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import ShowcasePage from '#showcase/shell/ShowcasePage.svelte'
  import { usePlaygroundHistory } from '#showcase/playground/use-playground-history.svelte'
  import { parseSizeValue } from '#showcase/playground/size-input.js'
  import { type SyncableFieldConfig } from '#showcase/playground/snippet-sync.js'
  import { applied, appliedFlag, eye, eyeFlag, eyeToggle, stage, staged } from '#showcase/playground/staged.js'
  import { enumField, textField, boolField, sizeField } from '#showcase/playground/snippet-field.js'
  import { type TriState } from '#showcase/playground/snippet-build.js'
  import { buildTabsSnippet, DEFAULT_PANE_FLOOR, OVERVIEW_PANE, type PaneGrow } from './demo-snippet'
  import { appliedRatios, componentRatiosField } from '#showcase/playground/text-input-ratios.js'
  import { TABS_RATIOS, type TabsRatioOverrides } from '#lib/components/Tabs.svelte'

  const i18n = getI18nContext()

  interface DemoState {
    note: string
  }

  const demoState: DemoState = { note: 'shared state' }

  // Customizer playground state. Every curated option starts at the
  // component default (the Value column shows it), so the cleared form
  // applies no overrides and Show-code omits the defaults. Clearing a Value
  // unsets it; Reset restores the defaults below.
  // `pgRouteMode` is demo-only branching with no prop row, so it keeps a
  // settings panel below; `pgRoutePath` is interaction state.
  const INITIAL = {
    routePath: '#overview',
    routeMode: '',
    activePath: staged(''),
    className: staged(''),
    keepMounted: staged('no' as TriState),
    ariaLabel: staged('Components', true),
    pathname: staged(''),
    matchPath: staged(''),
    size: staged('md'),
    ratios: staged({} as TabsRatioOverrides),
    variant: staged('underline'),
    // The demo tab list's pane data; it has no prop row, so the settings panel
    // owns it.
    paneGrow: 'fill' as PaneGrow,
    paneFloor: DEFAULT_PANE_FLOOR,
    paneHidden: false,
  }
  let pg = $state(structuredClone(INITIAL))
  const history = usePlaygroundHistory({
    read: () => pg,
    write: next => {
      pg = next
    },
  })

  const modeOptions = [{ value: 'yes', label: 'Route mode' }]

  const variants = ['segmented', 'underline', 'stacked', 'footer']
  const matchPaths = ['exact', 'prefix']

  const paneGrowOptions: { value: PaneGrow; label: string }[] = [
    { value: 'auto', label: 'auto' },
    { value: 'shrink', label: 'shrink' },
    { value: 'fill', label: 'fill' },
  ]

  const paneFloorOptions = [
    { value: '8rem', label: '8rem' },
    { value: '12rem', label: '12rem' },
    { value: '20rem', label: '20rem' },
  ]

  const sizeOptions = [
    { value: 'xs', label: 'xs' },
    { value: 'sm', label: 'sm' },
    { value: 'md', label: 'md' },
    { value: 'lg', label: 'lg' },
    { value: 'xl', label: 'xl' },
  ]

  const overviewPath = $derived(pg.routeMode ? '#overview' : 'overview')
  const detailsPath = $derived(pg.routeMode ? '#details' : 'details')
  const demoSize = $derived.by(() => {
    const value = applied(pg.size)
    return value === undefined ? undefined : parseSizeValue(value)
  })
  const demoVariant = $derived(
    (applied(pg.variant) || undefined) as 'segmented' | 'underline' | 'stacked' | 'footer' | undefined,
  )

  const demoRatios = $derived(appliedRatios(pg.ratios))

  const code = $derived.by(() =>
    buildTabsSnippet({
      routeMode: pg.routeMode,
      activePath: pg.activePath,
      className: pg.className,
      keepMounted: pg.keepMounted,
      ariaLabel: pg.ariaLabel,
      pathname: pg.pathname,
      matchPath: pg.matchPath,
      size: pg.size,
      ratios: pg.ratios,
      variant: pg.variant,
      paneGrow: pg.paneGrow,
      paneFloor: pg.paneFloor,
      paneHidden: pg.paneHidden,
    }),
  )

  // The page owns the preview so the shell can host the code toggle (and the
  // playground Reset) in the sticky title row while it renders the demo and
  // the editor below. Scope keys are demo-owned names that never collide
  // with the preamble's shared imports.

  // Each editable row declares its Value editor and its snippet write-back
  // shape once; the sync table below derives from the same declarations.
  // Snippet edits surface in the Value column, and `syncSeed` holds the
  // regenerated seed back so the editor keeps the user's text. The tab list
  // and its snippets are demo data with no prop row.
  const fields: SyncableFieldConfig[] = $derived([
    textField({
      name: 'activePath',
      type: 'string?',
      defaultValue: '—',
      note: 'Controlled active path; clicks report through onSelect. pathname still wins. Inert with variant="stacked".',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.activePath),
      // An absent attribute skips the write, so opening Show-code never stages
      // an empty path and re-applies the eye; a present attribute still commits.
      sync: {
        kind: 'custom',
        read: attrs => {
          if (!attrs?.has('activePath')) return undefined
          const attr = attrs.get('activePath')!
          return attr.kind === 'string' ? attr.value : undefined
        },
      },
    }),
    {
      name: 'ariaLabel',
      type: 'string?',
      defaultValue: "'Tabs'",
      editorDefaultValue: 'Tabs',
      note: 'Accessible name for the strip (a nav in route mode, a group otherwise); inert with variant="stacked".',
      editor: 'text',
      clearable: true,
      ...eye(pg.ariaLabel),
      onChange: value => stage(pg.ariaLabel, value),
      placeholder: 'Tabs',
      toggle: eyeToggle(pg.ariaLabel),
      sync: { kind: 'scopeText', scopeRef: 'componentsLabel' },
    },
    textField({
      name: 'className',
      type: 'string?',
      defaultValue: "''",
      note: 'Extra classes appended to the header row, or to the bar itself for nav-only segmented or footer bars; inert with variant="stacked".',
      editorDefaultValue: '',
      clearable: true,
      ...eye(pg.className),
    }),
    boolField({
      name: 'keepMounted',
      defaultValue: 'false',
      note: 'Render every pane and hide the inactive ones, so pane state survives a switch instead of unmounting.',
      ...eyeFlag(pg.keepMounted),
    }),
    enumField({
      name: 'matchPath',
      type: "'exact' | 'prefix'",
      defaultValue: "'exact'",
      note: 'Route-mode active matching: exact path equality, or a link plus its slash-delimited subpaths with prefix.',
      options: matchPaths.map(value => ({ value, label: value })),
      placeholder: 'exact',
      clearLabel: 'Clear match path',
      ...eye(pg.matchPath),
    }),
    textField({
      name: 'pathname',
      type: 'string?',
      defaultValue: '—',
      note: 'Route mode: active path drives link rendering; inert with variant="stacked".',
      clearable: true,
      ...eye(pg.pathname),
    }),
    sizeField({
      note: 'Control scale; numbers are icon-scale pixels. Scales the nav and tab text, chrome, icon, and the stacked column gap.',
      ...eye(pg.size),
    }),
    componentRatiosField({
      base: TABS_RATIOS,
      type: 'TabsRatioOverrides?',
      note: 'Tab text, padding, radius, header margin, icon, and nav-gap ratios.',
      value: pg.ratios,
    }),
    enumField({
      name: 'variant',
      type: "'segmented' | 'underline' | 'stacked' | 'footer'",
      defaultValue: "'underline'",
      note: 'Presentation: a baseline strip with a bottom accent per active tab, a compact icon-and-label pill row in a bordered nav, no strip with every pane in one column, or an equal-cell footer bar with icons over labels.',
      options: variants.map(value => ({ value, label: value })),
      placeholder: 'underline',
      clearLabel: 'Clear variant',
      ...eye(pg.variant),
    }),
    // Read-only: the generic demo state object has no literal editor.
    { name: 'state', type: 'TState', defaultValue: '—', note: 'Passed to the toolbar/content snippets.' },
    {
      name: 'tabs',
      type: 'Tab<TState>[]',
      defaultValue: '—',
      note: 'Label, path, optional icon snippet, optional toolbar snippet, optional content snippet, and the stacked pane data (`grow`, `minHeight`, `hidden`).',
    },
    {
      name: 'onSelect',
      type: '(path: string) => void',
      defaultValue: '—',
      note: 'Called with the clicked path while activePath is controlled; inert with variant="stacked".',
    },
  ])

  // The seed covers every override except the route interaction state (the
  // snippet reads it from scope), so only path edits need a scope refresh;
  // everything else reseeds. The refresh preserves the editor text by
  // recompiling the draft.
</script>

{#snippet overviewContent(state: DemoState)}
  <p class="text-sm text-slate-300">overview content — {state.note}</p>
{/snippet}

{#snippet overviewToolbar(state: DemoState)}
  <span class="text-sm text-slate-400">toolbar: {state.note}</span>
{/snippet}

{#snippet detailsContent(state: DemoState)}
  <p class="text-sm text-slate-300">details content — {state.note}</p>
{/snippet}

{#snippet overviewIcon()}
  <DashboardIcon />
{/snippet}

{#snippet detailsIcon()}
  <GridIcon />
{/snippet}

{#snippet settingsPanel()}
  <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
    <FormField label="Mode">
      <SelectDropdown
        buttonLabel={pg.routeMode ? 'Route mode' : 'Default'}
        activeValue={pg.routeMode}
        ariaLabel="Mode"
        options={modeOptions}
        onSelect={value => (pg.routeMode = value)}
        clearable
        clearLabel="Clear mode"
        onClear={() => (pg.routeMode = '')} />
    </FormField>
    <FormField label="Pane grow (stacked)">
      <SelectDropdown
        activeValue={pg.paneGrow}
        ariaLabel="Pane grow"
        options={paneGrowOptions}
        onSelect={value => (pg.paneGrow = value as PaneGrow)} />
    </FormField>
    <FormField label="Pane floor (stacked)">
      <SelectDropdown
        activeValue={pg.paneFloor}
        ariaLabel="Pane floor"
        options={paneFloorOptions}
        onSelect={value => (pg.paneFloor = value)}
        clearable
        clearLabel="Clear pane floor"
        onClear={() => (pg.paneFloor = '')} />
    </FormField>
    <!-- The pane data belongs to the demo tab list, which has no prop row. -->
    <FormField label="Details pane (stacked)">
      <Checkbox bind:checked={pg.paneHidden} label="Hidden" />
    </FormField>
    <FormField label="Size">
      <SelectDropdown
        activeValue={pg.size.value}
        ariaLabel="Size"
        options={sizeOptions}
        filterable
        allowCustomValue
        onSelect={value => stage(pg.size, value)}
        clearable
        clearLabel="Clear size"
        onClear={() => {
          pg.size.value = 'md'
          pg.size.on = false
        }} />
    </FormField>
  </div>
{/snippet}

<ShowcasePage
  {fields}
  title="Tabs"
  {code}
  {history}
  configPanel={settingsPanel}
  scope={{
    overviewContent,
    overviewToolbar,
    detailsContent,
    overviewIcon,
    detailsIcon,
    demoState,
    routePath: pg.routePath,
    defaultLabel: i18n.t('showcase.default'),
    customizedLabel: i18n.t('showcase.customized'),
    componentsLabel: i18n.t('showcase.components'),
    setActivePath: (path: string) => stage(pg.activePath, path),
  }}
  sync={{ tag: 'Tabs' }}
  scopeRefresh={() => [pg.routePath]}>
  {#if pg.routeMode}
    <Button onClick={() => (pg.routePath = pg.routePath === '#overview' ? '#details' : '#overview')}>
      pathname: {pg.routePath}
    </Button>
  {/if}
  <Tabs
    tabs={[
      {
        label: i18n.t('showcase.default'),
        path: overviewPath,
        icon: overviewIcon,
        content: overviewContent,
        toolbar: overviewToolbar,
        pane: OVERVIEW_PANE,
      },
      {
        label: i18n.t('showcase.customized'),
        path: detailsPath,
        icon: detailsIcon,
        content: detailsContent,
        pane: { grow: pg.paneGrow, minHeight: pg.paneFloor || undefined, hidden: pg.paneHidden },
      },
    ]}
    state={demoState}
    activePath={applied(pg.activePath) || undefined}
    onSelect={path => stage(pg.activePath, path)}
    pathname={applied(pg.pathname) || (pg.routeMode ? pg.routePath : undefined)}
    matchPath={(applied(pg.matchPath) || undefined) as 'exact' | 'prefix' | undefined}
    className={applied(pg.className) || undefined}
    ariaLabel={applied(pg.ariaLabel) || i18n.t('showcase.components')}
    variant={demoVariant}
    size={demoSize}
    ratios={demoRatios}
    keepMounted={appliedFlag(pg.keepMounted)} />
</ShowcasePage>
