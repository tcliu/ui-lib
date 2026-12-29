import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectViolations, formatReport, readShowcaseComponents } from './check-ratio-overrides.mjs'

function scratch(files) {
  const root = mkdtempSync(join(tmpdir(), 'check-ratio-overrides-'))
  for (const [path, contents] of Object.entries(files)) {
    const abs = join(root, path)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, contents)
  }
  return root
}

const INDEX = `
export const SHOWCASE_COMPONENTS = [
  { slug: 'widget', name: 'Widget' },
  { slug: 'plain', name: 'Plain' },
]
`

const RATIO_COMPONENT = `<script lang="ts">
  interface Props { size?: SizeInput; ratios?: WidgetRatioOverrides }
  const WIDGET_RATIOS = { gap: 0.5 }
  let { size = 'md', ratios }: Props = $props()
  const metrics = dimensionMetrics(size, { ...WIDGET_RATIOS, ...ratios })
</script>
`

const RATIO_PAGE = `<script lang="ts">
  const fields = $derived([
    componentRatiosField({ base: WIDGET_RATIOS, type: 'WidgetRatioOverrides?', note: 'Widget.', value: pg.ratios }),
  ])
</script>
<Widget ratios={demoRatios} />`

const RATIO_SNIPPET = `import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
const lines = [
  '<Widget',
  ...ratiosAttrLine(ratios),
  '/>',
]
return lines.join('\\n')
`

function project(overrides = {}) {
  return scratch({
    'src/app/showcase/index/showcase-components.ts': INDEX,
    'src/lib/components/Widget.svelte': RATIO_COMPONENT,
    'src/lib/components/Plain.svelte': `<script lang="ts">let { value = '' } = $props()</script>`,
    'src/routes/components/widget/+page.svelte': RATIO_PAGE,
    'src/routes/components/widget/demo-snippet.ts': RATIO_SNIPPET,
    'src/routes/components/plain/+page.svelte': `<script>const fields = []</script>`,
    'src/routes/components/plain/demo-snippet.ts': '<Plain />',
    ...overrides,
  })
}

describe('readShowcaseComponents', () => {
  it('reads registered slugs and component names', () => {
    expect(readShowcaseComponents(INDEX)).toEqual([
      { slug: 'widget', component: 'Widget' },
      { slug: 'plain', component: 'Plain' },
    ])
  })
})

describe('collectViolations', () => {
  it('passes a ratio component with its prop, page row, demo wiring, and snippet attribute', () => {
    expect(collectViolations(project())).toEqual({ ratioComponents: 1, pages: 1, violations: [] })
  })

  it('accepts FieldChromeProps for a ratio prop contract', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  let { ratios }: Props = $props()
  interface Props extends FieldChromeProps<WidgetRatioOverrides> {}
  const metrics = dimensionMetrics(size, { gap: 0.5 })
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([])
  })

  it('accepts a props type derived from a ratio component through ComponentProps', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  type Props = Omit<ComponentProps<typeof Other>, 'theme'>
  let { ratios }: Props = $props()
  const metrics = editorMetrics(size, ratios)
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([])
  })

  it('ignores ratios declarations in comments, strings, and helper parameters', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  // interface Props { ratios?: WidgetRatioOverrides }
  const hint = 'ratios?: WidgetRatioOverrides'
  export function resolveWidget(ratios?: WidgetRatioOverrides) {}
  const metrics = dimensionMetrics(size, { gap: 0.5 })
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'components/Widget.svelte', reason: 'ratio-driven component has no ratios prop' },
    ])
  })

  it('rejects a generic wrapper type that does not declare a ratios prop', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  interface Props { tooltipAlign?: ComponentProps<typeof Tooltip>['align'] }
  let { size = 'md' }: Props = $props()
  const metrics = dimensionMetrics(size, { gap: 0.5 })
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'components/Widget.svelte', reason: 'ratio-driven component has no ratios prop' },
    ])
  })

  it('ignores ratio helpers mentioned only in comments or strings', () => {
    const root = project({
      'src/lib/components/Plain.svelte': `<script lang="ts">
  // dimensionMetrics(size, { gap: 0.5 })
  const note = 'WIDGET_RATIOS dimensionMetrics('
</script>`,
    })
    expect(collectViolations(root)).toEqual({ ratioComponents: 1, pages: 1, violations: [] })
  })

  it('reports a ratio-driven component with no ratios prop', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  const metrics = dimensionMetrics(size, { gap: 0.5 })
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'components/Widget.svelte', reason: 'ratio-driven component has no ratios prop' },
    ])
  })

  it('requires a ratio row and demo wiring on the registered page', () => {
    const root = project({
      'src/routes/components/widget/+page.svelte': `<script>const fields = []</script><Widget />`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'routes/components/widget', reason: 'ratio row is missing from the showcase page' },
      { target: 'routes/components/widget', reason: 'ratio override is not wired into the demo' },
    ])
  })

  it('reports a registered ratio page with no demo-snippet file', () => {
    const root = project()
    rmSync(join(root, 'src/routes/components/widget/demo-snippet.ts'))
    expect(collectViolations(root).violations).toEqual([
      { target: 'routes/components/widget', reason: 'missing demo-snippet.ts' },
    ])
  })

  it('requires the demo snippet builder to emit the ratio attribute', () => {
    const root = project({
      'src/routes/components/widget/demo-snippet.ts': '<Widget />',
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'routes/components/widget', reason: 'demo-snippet does not emit the ratio attribute' },
    ])
  })

  it('rejects a discarded ratio helper call that never reaches emitted text', () => {
    const root = project({
      'src/routes/components/widget/demo-snippet.ts': `import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
const lines = [...ratiosAttrLine(ratios)]
`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'routes/components/widget', reason: 'demo-snippet does not emit the ratio attribute' },
    ])
  })

  it('ignores HTML comments when checking the component, page row, and wiring', () => {
    const root = project({
      'src/lib/components/Widget.svelte': `<script lang="ts">
  const metrics = dimensionMetrics(size, { gap: 0.5 })
</script>
<!-- interface Props { ratios?: WidgetRatioOverrides } -->
`,
      'src/routes/components/widget/+page.svelte': `<script lang="ts">
  const fields = $derived([])
</script>
<!-- componentRatiosField({ base: WIDGET_RATIOS }) <Widget ratios={demoRatios} /> -->
<Widget />`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'components/Widget.svelte', reason: 'ratio-driven component has no ratios prop' },
    ])

    const pageOnly = project({
      'src/routes/components/widget/+page.svelte': `<script lang="ts">
  const fields = $derived([])
</script>
<!-- componentRatiosField({ base: WIDGET_RATIOS }) <Widget ratios={demoRatios} /> -->
<Widget />`,
    })
    expect(collectViolations(pageOnly).violations).toEqual([
      { target: 'routes/components/widget', reason: 'ratio row is missing from the showcase page' },
      { target: 'routes/components/widget', reason: 'ratio override is not wired into the demo' },
    ])
  })

  it('accepts a literal named ratios row outside comments', () => {
    const root = project({
      'src/routes/components/widget/+page.svelte': `<script lang="ts">
  const fields = $derived([{ name: 'ratios', type: 'WidgetRatioOverrides?', value: pg.ratios }])
</script>
<Widget ratios={demoRatios} />`,
    })
    expect(collectViolations(root).violations).toEqual([])
  })

  it('requires a ratios prop on an internal ratio-driven component without a page', () => {
    const root = project({
      'src/lib/components/Internal.svelte': `<script lang="ts">
  const metrics = resolveClearMetrics(size, padX, ratios)
</script>`,
    })
    expect(collectViolations(root).violations).toEqual([
      { target: 'components/Internal.svelte', reason: 'ratio-driven component has no ratios prop' },
    ])
  })

  it('accepts a ratio row in an imported page-local fields module', () => {
    const root = project({
      'src/routes/components/widget/+page.svelte': `<script lang="ts">
  import { buildWidgetFields } from './widget-fields'
  const fields = $derived(buildWidgetFields())
</script>
<Widget ratios={demoRatios} />`,
      'src/routes/components/widget/widget-fields.ts': `export function buildWidgetFields() {
  return [componentRatiosField({ base: WIDGET_RATIOS, type: 'WidgetRatioOverrides?', note: 'Widget.' })]
}`,
    })
    expect(collectViolations(root)).toEqual({ ratioComponents: 1, pages: 1, violations: [] })
  })

  it('skips non-ratio components', () => {
    const root = project({
      'src/lib/components/Plain.svelte': `<script>let value = 1</script>`,
    })
    expect(collectViolations(root)).toEqual({ ratioComponents: 1, pages: 1, violations: [] })
  })
})

describe('formatReport', () => {
  it('summarizes a clean run and lists violations otherwise', () => {
    expect(formatReport({ ratioComponents: 2, pages: 1, violations: [] })).toBe(
      'ratio-overrides: 2 ratio surface(s), 1 showcase page(s) cover the ratios prop',
    )
    expect(
      formatReport({
        ratioComponents: 1,
        pages: 0,
        violations: [{ target: 'components/Widget.svelte', reason: 'ratio-driven component has no ratios prop' }],
      }),
    ).toContain('- components/Widget.svelte: ratio-driven component has no ratios prop')
  })
})
