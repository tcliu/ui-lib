import { describe, expect, it } from 'vitest'
import { staged } from '#showcase/playground/staged.js'
import type { TriState } from '#showcase/playground/snippet-build.js'
import { DEFAULT_PANE_FLOOR, OVERVIEW_PANE, STYLED_HEADER, buildTabsSnippet, type TabsSnippetState } from './demo-snippet'

function state(overrides: Partial<TabsSnippetState> = {}): TabsSnippetState {
  return {
    routeMode: '',
    activePath: staged(''),
    className: staged(''),
    keepMounted: staged('' as TriState),
    ariaLabel: staged('', true),
    pathname: staged(''),
    matchPath: staged(''),
    size: staged(''),
    variant: staged(''),
    ratios: staged({}),
    paneGrow: 'fill',
    paneFloor: DEFAULT_PANE_FLOOR,
    paneHidden: false,
    ...overrides,
  }
}

describe('buildTabsSnippet', () => {
  it('emits the demo pane data the demo renders', () => {
    const source = buildTabsSnippet(state())
    expect(source).toContain(`toolbar: overviewToolbar, pane: { grow: '${OVERVIEW_PANE.grow}' }`)
    expect(source).toContain("pane: { grow: 'fill', minHeight: '8rem' }")
    expect(source).not.toContain('hidden: true')
  })

  it('emits the demo icon snippets on both tabs', () => {
    const source = buildTabsSnippet(state())
    expect(source).toContain('icon: overviewIcon, content: overviewContent')
    expect(source).toContain('icon: detailsIcon, content: detailsContent')
  })

  it('follows the pane controls', () => {
    const source = buildTabsSnippet(state({ paneGrow: 'auto', paneFloor: '', paneHidden: true }))
    expect(source).toContain("pane: { grow: 'auto', hidden: true }")
    expect(source).not.toContain('minHeight')
  })

  it('renders plain paths while unset', () => {
    const source = buildTabsSnippet(state())
    expect(source).toContain("path: 'overview'")
    expect(source).not.toContain('pathname=')
    expect(source).not.toContain('className=')
  })

  it('reads the nav label from scope while ariaLabel is unset', () => {
    const source = buildTabsSnippet(state())
    expect(source).toContain('ariaLabel={componentsLabel}')
    expect(source).not.toContain('ariaLabel="')
  })

  it('adds the route toggle and hash paths in route mode', () => {
    const source = buildTabsSnippet(state({ routeMode: 'yes' }))
    expect(source).toContain('pathname={routePath}')
    expect(source).toContain("path: '#overview'")
    expect(source).toContain('<Button onClick=')
  })

  it('appends the styled header classes when set', () => {
    const source = buildTabsSnippet(state({ className: staged(STYLED_HEADER, true) }))
    expect(source).toContain('className="flex w-full items-center gap-2 rounded-lg border border-cyan-500/40 p-2"')
  })

  it('emits a literal ariaLabel when set', () => {
    const source = buildTabsSnippet(state({ ariaLabel: staged('Custom "tabs"', true) }))
    expect(source).toContain('ariaLabel="Custom &quot;tabs&quot;"')
    expect(source).not.toContain('ariaLabel={componentsLabel}')
  })

  it('emits a literal pathname when set', () => {
    const source = buildTabsSnippet(state({ pathname: staged('details', true) }))
    expect(source).toContain('pathname="details"')
    expect(source).not.toContain('pathname={routePath}')
  })

  it('emits a controlled activePath with its click handler when set', () => {
    const source = buildTabsSnippet(state({ activePath: staged('details', true) }))
    expect(source).toContain('activePath="details"')
    expect(source).toContain('onSelect={setActivePath}')
  })

  it('omits the controlled path while unset', () => {
    expect(buildTabsSnippet(state({ activePath: staged('details') }))).not.toContain('activePath=')
  })

  it('prefers the literal pathname over the route scope ref in route mode', () => {
    const source = buildTabsSnippet(state({ routeMode: 'yes', pathname: staged('details', true) }))
    expect(source).toContain('pathname="details"')
    expect(source).not.toContain('pathname={routePath}')
  })

  it('stages the eye-gated className and pathname until applied', () => {
    const held = buildTabsSnippet(state({ routeMode: 'yes', className: staged(STYLED_HEADER), pathname: staged('details') }))
    expect(held).toContain('pathname={routePath}')
    expect(held).not.toContain('pathname="details"')
    expect(held).not.toContain('className=')
    const shown = buildTabsSnippet(state({ routeMode: 'yes', className: staged(STYLED_HEADER, true), pathname: staged('details', true) }))
    expect(shown).toContain('pathname="details"')
    expect(shown).not.toContain('pathname={routePath}')
    expect(shown).toContain(`className="${STYLED_HEADER}"`)
  })

  it('omits component defaults (the Value column prefills them)', () => {
    const source = buildTabsSnippet(state({ ariaLabel: staged('Components', true) }))
    expect(source).not.toContain('className=')
    expect(source).not.toContain('pathname="')
    expect(source).not.toContain('<Button onClick=')
  })

  it('emits a non-default size and omits the md default', () => {
    expect(buildTabsSnippet(state({ size: staged('lg', true) }))).toContain('  size="lg"')
    expect(buildTabsSnippet(state({ size: staged('18', true) }))).toContain('  size={18}')
    expect(buildTabsSnippet(state({ size: staged('md', true) }))).not.toContain('size=')
    expect(buildTabsSnippet(state({ size: staged('lg') }))).not.toContain('size=')
  })

  it('emits a partial ratios override only while its eye is on and non-empty', () => {
    const off = buildTabsSnippet(state({ ratios: staged({ padX: 0.75 }) }))
    expect(off).not.toContain('ratios=')
    expect(buildTabsSnippet(state({ ratios: staged({}, true) }))).not.toContain('ratios=')
    expect(buildTabsSnippet(state({ ratios: staged({ padX: 0.75 }, true) }))).toContain(
      '  ratios={{"padX":0.75}}',
    )
  })

  it('emits a non-default variant and omits the underline default', () => {
    expect(buildTabsSnippet(state({ variant: staged('segmented', true) }))).toContain('  variant="segmented"')
    expect(buildTabsSnippet(state({ variant: staged('stacked', true) }))).toContain('  variant="stacked"')
    expect(buildTabsSnippet(state({ variant: staged('footer', true) }))).toContain('  variant="footer"')
    expect(buildTabsSnippet(state({ variant: staged('underline', true) }))).not.toContain('variant=')
    expect(buildTabsSnippet(state({ variant: staged('segmented') }))).not.toContain('variant=')
  })

  it('emits a non-default matchPath in route mode and omits the exact default', () => {
    expect(buildTabsSnippet(state({ matchPath: staged('prefix', true), routeMode: 'yes' }))).toContain(
      '  matchPath="prefix"',
    )
    expect(buildTabsSnippet(state({ matchPath: staged('exact', true), routeMode: 'yes' }))).not.toContain('matchPath=')
    expect(buildTabsSnippet(state({ matchPath: staged('prefix'), routeMode: 'yes' }))).not.toContain('matchPath=')
  })

  it('omits an inert matchPath outside route mode', () => {
    expect(buildTabsSnippet(state({ matchPath: staged('prefix', true) }))).not.toContain('matchPath=')
  })

  it('emits keepMounted only while applied', () => {
    expect(buildTabsSnippet(state({ keepMounted: staged('yes' as TriState, true) }))).toContain('  keepMounted')
    expect(buildTabsSnippet(state({ keepMounted: staged('yes' as TriState) }))).not.toContain('keepMounted')
    expect(buildTabsSnippet(state({ keepMounted: staged('no' as TriState, true) }))).not.toContain('keepMounted')
  })

  it('reads the scope label while the staged ariaLabel eye is off', () => {
    const source = buildTabsSnippet(state({ ariaLabel: staged('Custom tabs') }))
    expect(source).toContain('ariaLabel={componentsLabel}')
    expect(source).not.toContain('ariaLabel="')
  })
})
