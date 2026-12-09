import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  openShowcaseTab,
  showcaseDemo,
  showcaseProps,
  snippetEditor,
} from './helpers'

// The demos that used to pin their own tabs because they are tall: they still
// need the tabbed presentation on a phone or laptop-sized container.
const TALL_DEMO_SLUGS = ['data-grid', 'data-table', 'icons', 'app-shell'] as const

for (const slug of TALL_DEMO_SLUGS) {
  test(`showcase: ${slug} splits Demo, Snippet, Props, and Related without squeezing or unmounting them`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`/components/${slug}`)
    await page.waitForLoadState('networkidle')
    const demo = showcaseDemo(page)
    const props = showcaseProps(page)

    // Demo is the default pane; the Props pane is mounted but hidden so the
    // props table keeps its state while the demo is on screen.
    await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'tabs')
    await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Hide demo' })).toHaveCount(0)
    // The Snippet tab sits between Demo and Props and replaces the title-row
    // code toggle; Related is the fourth tab, so the chips no longer sit under
    // the title on a tabbed page.
    const tabLabels = await page
      .getByRole('navigation', { name: 'Page view' })
      .getByRole('button')
      .allTextContents()
    expect(tabLabels.map(label => label.trim())).toEqual(['Demo', 'Snippet', 'Props', 'Related'])
    await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(0)
    // The Related chips live in a pane that is hidden on another tab, not in
    // the fixed title area.
    await expect(page.getByRole('navigation', { name: 'Related' })).toHaveCount(0)
    await expect(demo).toBeVisible()
    await expect(props).toHaveCount(1)
    await expect(props).toBeHidden()

    // The Props pane takes the whole remaining height and the page itself no
    // longer scrolls to reveal it.
    await openShowcaseTab(page, 'Props')
    await expect(props).toBeVisible()
    await expect(demo).toBeHidden()
    const pane = page.locator('[data-showcase-block] > [data-tabs-root] > [data-tabs-pane]:not(.hidden)')
    const paneBox = (await pane.boundingBox())!
    const propsBox = (await props.boundingBox())!
    expect(Math.abs(propsBox.height - paneBox.height)).toBeLessThanOrEqual(1)
    expect(await page.getByRole('main').evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)

    // The Related pane holds the chip row and stays inside its own bounds.
    await openShowcaseTab(page, 'Related')
    const related = page.getByRole('navigation', { name: 'Related' })
    await expect(related).toBeVisible()
    await expect(related.getByRole('link').first()).toBeVisible()
    // The tab already names the row, so the pane hides the label span and the
    // nav carries the name itself.
    await expect(related.getByText('Related', { exact: true })).toBeHidden()
    const relatedBox = (await related.boundingBox())!
    const relatedPaneBox = (await pane.boundingBox())!
    expect(relatedBox.y + relatedBox.height).toBeLessThanOrEqual(relatedPaneBox.y + relatedPaneBox.height + 1)

    await openShowcaseTab(page, 'Demo')
    await expect(demo).toBeVisible()
    // The demo itself (including a capped AppShell frame) stays inside the
    // pane instead of overflowing its bottom edge.
    const demoBox = (await demo.boundingBox())!
    expect(demoBox.y + demoBox.height).toBeLessThanOrEqual(paneBox.y + paneBox.height + 1)
  })
}

test('showcase: the DataTable Demo pane keeps its footer inside and avoids an outer horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const pane = page.locator('[data-showcase-block] > [data-tabs-root] > [data-tabs-pane]:not(.hidden)')
  const paneBox = (await pane.boundingBox())!
  const paneBottom = paneBox.y + paneBox.height

  // The table fills the pane and its pagination footer sits inside it.
  const demoBox = (await demo.boundingBox())!
  expect(demoBox.y + demoBox.height).toBeLessThanOrEqual(paneBottom + 1)
  const footer = demo.getByRole('navigation', { name: 'Pagination' })
  const footerBox = (await footer.boundingBox())!
  expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(paneBottom + 1)

  // The table's own scrollport still demonstrates the pinned columns; the
  // Demo pane itself must not add a second, horizontal scrollbar.
  const scrollport = demo.locator('[data-table-scroll]').first()
  expect(await scrollport.evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(true)
  expect(await pane.evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(false)
})

test('showcase: a tab switch keeps the live demo and props panes mounted', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const props = showcaseProps(page)

  // Typed demo state plus the DOM node itself survive the round trip.
  const search = demo.getByRole('searchbox', { name: 'Search' })
  const scrollport = demo.locator('[data-table-scroll]').first()
  const demoNode = await demo.elementHandle()
  const propsNode = await props.elementHandle()
  await search.fill('Active')
  await expect(demo.locator('tbody tr')).toHaveCount(20)
  await scrollport.evaluate(el => {
    el.scrollTop = 100
  })
  const scrollTop = await scrollport.evaluate(el => el.scrollTop)
  expect(scrollTop).toBeGreaterThan(0)

  await openShowcaseTab(page, 'Props')
  await openShowcaseTab(page, 'Demo')

  expect(await demoNode!.evaluate(node => node.isConnected)).toBe(true)
  expect(await propsNode!.evaluate(node => node.isConnected)).toBe(true)
  await expect(search).toHaveValue('Active')
  await expect(demo.locator('tbody tr')).toHaveCount(20)
  expect(await scrollport.evaluate(el => el.scrollTop)).toBe(scrollTop)
})

test('showcase: the Snippet tab replaces the title-row code toggle and keeps the editor mounted', async ({
  page,
}) => {
  // A laptop-sized container presents tabs, so the snippet lives in its pane.
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(0)

  await openShowcaseTab(page, 'Snippet')
  await expect(snippetEditor(page)).toBeVisible()

  // Leaving Snippet hides the editor but keeps it mounted, so returning does
  // not recreate CodeMirror or lose its state.
  await openShowcaseTab(page, 'Props')
  await expect(snippetEditor(page)).toBeHidden()
  await openShowcaseTab(page, 'Snippet')
  await expect(snippetEditor(page)).toBeVisible()
})

test('showcase: a stacked page at desktop width keeps no tabs', async ({ page }) => {
  // Pinned rather than inherited from the config default: the page promotes
  // itself to tabs under 768px of content (or 640px tall), so this assertion
  // owns its width.
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Hide demo' })).toHaveCount(1)
  await expect(showcaseDemo(page)).toBeVisible()
  // The related chips keep their place under the title, not a tab.
  await expect(page.getByRole('navigation', { name: 'Related' })).toBeVisible()
})

// One rule for every page: a wide, tall container stacks the sections, a narrow
// or short one tabs them. A page that pins its own layout would escape that
// rule, so no page may opt out.
test('showcase: no page pins its own tab layout', () => {
  const componentsDir = fileURLToPath(new URL('../src/routes/components', import.meta.url))
  const pinned = readdirSync(componentsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .filter(entry => {
      const pagePath = join(componentsDir, entry.name, '+page.svelte')
      return existsSync(pagePath) && readFileSync(pagePath, 'utf8').includes('layout="tabs"')
    })
    .map(entry => entry.name)
    .sort()

  expect(pinned).toEqual([])
})

// The former tall-demo pages no longer pin tabs; the measured fit decides. On a
// wide, tall desktop a demo that fits keeps the stacked layout with the table
// below it, while one that does not fit tabs instead of squeezing the table.
for (const slug of ['icons', 'app-shell', 'data-grid', 'bar-chart']) {
  test(`showcase: ${slug} stacks on a wide desktop when its demo fits above the table`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto(`/components/${slug}`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'stacked')
    await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveCount(0)
    const props = showcaseProps(page)
    await expect(props).toBeVisible()
    const block = (await page.locator('[data-showcase-block]').boundingBox())!
    const propsBox = (await props.boundingBox())!
    // The table keeps at least its 10rem floor and lands inside the page block.
    expect(propsBox.height).toBeGreaterThanOrEqual(160)
    expect(propsBox.y + propsBox.height).toBeLessThanOrEqual(block.y + block.height + 1)
    // The page column itself never scrolls. Scope to the shell's main: the
    // AppShell demo renders a `<main>` of its own.
    expect(await page.locator('main').first().evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)
  })
}

test('showcase: a wide desktop still tabs a demo that does not fit above the table', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')

  // Too wide to be a small screen, but the demo's rendered height plus the
  // table's floor exceeds the container, so the same sections move to tabs.
  await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(page.getByRole('button', { name: 'Demo', exact: true })).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await expect(showcaseProps(page)).toBeVisible()
  expect(await page.locator('main').first().evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)
})
