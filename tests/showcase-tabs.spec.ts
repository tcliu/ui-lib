import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  hideCodeToggle,
  openShowcaseTab,
  openSnippet,
  showCodeToggle,
  showcaseDemo,
  showcaseDemoPane,
  showcaseProps,
  showcaseTabHost,
  snippetEditor,
} from './helpers'

// The demos that used to pin their own tabs because they are tall: each now
// tabs once its own rendered height leaves the props table less than its floor.
// The viewport is per slug so the demo still fits inside the pane it is shown in.
const TALL_DEMO_VIEWPORTS = {
  'data-grid': { width: 1280, height: 520 },
  'data-table': { width: 1280, height: 720 },
  // Clear margin on both axes: wide but short, so the tall gallery cannot keep
  // the props floor above it.
  icons: { width: 1600, height: 600 },
  'app-shell': { width: 1024, height: 560 },
} as const

for (const [slug, viewport] of Object.entries(TALL_DEMO_VIEWPORTS)) {
  test(`showcase: ${slug} splits Demo, Snippet, Props, and Related without squeezing or unmounting them`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto(`/components/${slug}`)
    await page.waitForLoadState('networkidle')
    const demo = showcaseDemo(page)
    const props = showcaseProps(page)

    // Demo is the default pane; the Props pane is mounted but hidden so the
    // props table keeps its state while the demo is on screen.
    await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'tabs')
    await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveAttribute('aria-pressed', 'true')
    let tabLabels = page.getByRole('group', { name: 'Page view' }).getByRole('button')
    if (slug === 'data-table') {
      // The forced-tabs page always lists Snippet and omits the title-row toggle.
      await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(0)
      await expect(tabLabels).toHaveText(['Demo', 'Snippet', 'Props', 'Related'])
      await openShowcaseTab(page, 'Snippet')
      await expect(snippetEditor(page)).toBeVisible()
    } else {
      // A closed editor lists no Snippet tab; the title-row toggle stays in the
      // tabbed layout so the editor can be opened and closed there too.
      await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(1)
      await expect(tabLabels).toHaveText(['Demo', 'Props', 'Related'])
      // Opening the editor adds the Snippet tab between Demo and Props.
      await openSnippet(page)
      await expect(tabLabels).toHaveText(['Demo', 'Snippet', 'Props', 'Related'])
    }
    await openShowcaseTab(page, 'Demo')
    // The Related chips live in a pane that is hidden on another tab, not in
    // the fixed title area.
    await expect(page.getByRole('navigation', { name: 'Related' })).toHaveCount(0)
    await expect(demo).toBeVisible()
    await expect(props).toHaveCount(1)
    await expect(props).toBeHidden()

    // The Props pane takes the whole remaining height and the page itself no
    // longer scrolls to reveal it. The host bottom is the pane bottom.
    await openShowcaseTab(page, 'Props')
    await expect(props).toBeVisible()
    await expect(demo).toBeHidden()
    const hostBox = (await showcaseTabHost(page).boundingBox())!
    const propsBox = (await props.boundingBox())!
    expect(Math.abs(propsBox.y + propsBox.height - (hostBox.y + hostBox.height))).toBeLessThanOrEqual(1)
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
    expect(relatedBox.y + relatedBox.height).toBeLessThanOrEqual(hostBox.y + hostBox.height + 1)

    await openShowcaseTab(page, 'Demo')
    await expect(demo).toBeVisible()
    // The demo itself (including a capped AppShell frame) stays inside the
    // pane instead of overflowing its bottom edge.
    const demoBox = (await demo.boundingBox())!
    expect(demoBox.y + demoBox.height).toBeLessThanOrEqual(hostBox.y + hostBox.height + 1)
  })
}

test('showcase: the DataTable Demo pane keeps its footer inside and avoids an outer horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const hostBox = (await showcaseTabHost(page).boundingBox())!
  const paneBottom = hostBox.y + hostBox.height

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
  expect(await showcaseDemoPane(page).evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(false)
})

test('showcase: a tab switch keeps the live demo and props panes mounted', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const props = showcaseProps(page)
  const dataRows = demo.getByRole('row').filter({ has: page.getByRole('cell') })

  // Typed demo state plus the DOM node itself survive the round trip.
  const search = demo.getByRole('searchbox', { name: 'Search' })
  const scrollport = demo.locator('[data-table-scroll]').first()
  const demoNode = await demo.elementHandle()
  const propsNode = await props.elementHandle()
  await search.fill('Active')
  await expect(dataRows).toHaveCount(20)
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
  await expect(dataRows).toHaveCount(20)
  expect(await scrollport.evaluate(el => el.scrollTop)).toBe(scrollTop)
})

test('showcase: the title-row code toggle opens and closes the Snippet tab', async ({
  page,
}) => {
  // A short container presents tabs, so the snippet lives in its pane.
  await page.setViewportSize({ width: 1280, height: 520 })
  await page.goto('/components/data-grid')
  await page.waitForLoadState('networkidle')

  // A closed editor has no tab; the title-row toggle opens it and lands on it.
  const snippetTab = page.getByRole('button', { name: 'Snippet', exact: true })
  await expect(snippetTab).toHaveCount(0)
  await showCodeToggle(page).click()
  await expect(snippetTab).toHaveAttribute('aria-pressed', 'true')
  await expect(snippetEditor(page)).toBeVisible()

  // Leaving Snippet hides the editor but keeps it mounted, so returning does
  // not recreate CodeMirror or lose its state.
  await openShowcaseTab(page, 'Props')
  await expect(snippetEditor(page)).toBeHidden()
  await openShowcaseTab(page, 'Snippet')
  await expect(snippetEditor(page)).toBeVisible()

  // Hiding the code drops the tab and returns to Demo; the toggle reopens it.
  await hideCodeToggle(page).click()
  await expect(snippetTab).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await showCodeToggle(page).click()
  await expect(snippetTab).toHaveAttribute('aria-pressed', 'true')
  await expect(snippetEditor(page)).toBeVisible()
})

test('showcase: a stacked page at desktop width keeps no tabs', async ({ page }) => {
  // Pinned rather than inherited from the config default: this assertion owns
  // the height budget it stacks within.
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveCount(0)
  await expect(showcaseDemo(page)).toBeVisible()
  // The related chips keep their place under the title, not a tab.
  await expect(page.getByRole('navigation', { name: 'Related' })).toBeVisible()
})

// While stacked the demo body is not a scrollport, so overhanging content is
// clipped at the shared clip margin instead of becoming a phantom scrollbar,
// and a control's hit area stays inside its own box.
test('showcase: a stacked demo body clips at the shared margin without expanding hit areas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/checkbox')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'stacked')

  const body = page.locator('[data-showcase-pane-body]')
  expect(await body.evaluate(el => getComputedStyle(el).overflowY)).toBe('clip')
  expect(
    await body.evaluate(el => Number.parseFloat(getComputedStyle(el).overflowClipMargin)),
  ).toBeGreaterThan(0)
  expect(
    await body.evaluate(el => {
      el.scrollTop = 999
      return el.scrollTop
    }),
  ).toBe(0)

  // A press just outside the label box must not toggle the checkbox; the old
  // negative-inset hit area reached past the box and would have caught it.
  const demo = showcaseDemo(page)
  const checkbox = demo.getByRole('checkbox', { name: 'Apply', exact: true })
  await expect(checkbox).toBeChecked()
  const label = demo.locator('label').filter({ has: checkbox })
  const box = (await label.boundingBox())!
  await page.mouse.click(box.x - 3, box.y + box.height / 2)
  await expect(checkbox).toBeChecked()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(checkbox).not.toBeChecked()
})

// One rule for every page: the page stacks while the demo (plus an open editor)
// leaves the props table at least its floor, and tabs once that remaining height
// drops below it. A page that pins its own layout would escape that rule, so no
// page may opt out.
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

// The former tall-demo pages no longer pin tabs; the measured remaining height
// decides. On a wide, tall desktop a demo that fits keeps the stacked layout
// with the table below it, while one that does not fit tabs instead of squeezing
// the table. Each viewport carries clear margin on both axes so the case does not
// sit within one content edit of flipping.
const STACKS_ON_DESKTOP = {
  icons: { width: 1600, height: 1400 },
  'app-shell': { width: 1600, height: 1100 },
  'data-grid': { width: 1600, height: 1000 },
  'bar-chart': { width: 1600, height: 1000 },
} as const

for (const [slug, viewport] of Object.entries(STACKS_ON_DESKTOP)) {
  test(`showcase: ${slug} stacks on a wide desktop when its demo fits above the table`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto(`/components/${slug}`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('[data-showcase-block]')).toHaveAttribute('data-showcase-layout', 'stacked')
    await expect(page.getByRole('button', { name: 'Demo', exact: true })).toHaveCount(0)
    const props = showcaseProps(page)
    await expect(props).toBeVisible()
    const block = (await page.locator('[data-showcase-block]').boundingBox())!
    const propsBox = (await props.boundingBox())!
    // The table keeps at least its 14rem floor and lands inside the page block.
    expect(propsBox.height).toBeGreaterThanOrEqual(224)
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
