import { expect, test } from '@playwright/test'
import {
  dismissPicker,
  openShowcaseTab,
  replaceSnippet,
  showCodeToggle,
  showcaseBlock,
  showcaseDemo,
  showcaseProps,
  showcaseTab,
  snippetEditor,
} from './helpers'

// The page measures its own container, so a phone, a tablet, and a short
// landscape window all trigger the same tabbed layout. A floating picker covers
// the page (and makes it inert), so only those widths dismiss it first.
const MOBILE_VIEWPORTS = [
  { width: 390, height: 844, floatingPicker: true },
  { width: 360, height: 640, floatingPicker: true },
  // Landscape: the wide viewport still presents tabs because the page is short.
  { width: 844, height: 390, floatingPicker: false },
  // Tablet portrait: 1024px viewport, 736px of content beside the docked picker.
  { width: 1024, height: 1366, floatingPicker: false },
  // A short window presents tabs even though it is wide (the page's content
  // box, not the viewport, is what the container query reads).
  { width: 1600, height: 720, floatingPicker: false },
] as const

for (const viewport of MOBILE_VIEWPORTS) {
  test(`showcase: a ${viewport.width}x${viewport.height} page presents the tabbed layout`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/components/button')
    await page.waitForLoadState('networkidle')
    if (viewport.floatingPicker) await dismissPicker(page)

    // Measurement settles after the first frame; poll until it lands.
    await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
    await expect(showcaseTab(page, 'Demo')).toHaveAttribute('aria-pressed', 'true')
    // The eye and code toggles belong to the stacked title row; tabs replace
    // them, and Reset stays.
    await expect(page.getByRole('button', { name: 'Hide demo' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(0)

    await openShowcaseTab(page, 'Props')
    const demo = showcaseDemo(page)
    const props = showcaseProps(page)
    await expect(props).toBeVisible()
    await expect(demo).toBeHidden()

    // The props section takes most of the pane instead of the stacked 160px
    // floor, and the page column itself does not scroll to reveal it.
    const pane = page.locator('[data-showcase-block] > [data-tabs-root] > [data-tabs-pane]:not(.hidden)')
    const paneBox = (await pane.boundingBox())!
    const propsBox = (await props.boundingBox())!
    expect(propsBox.height).toBeGreaterThanOrEqual(paneBox.height / 2)
    expect(await page.getByRole('main').evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)

    // The Related tab keeps the chips but drops the redundant row label: the
    // tab already names the relation, and the nav keeps it for assistive tech.
    await openShowcaseTab(page, 'Related')
    const related = page.getByRole('navigation', { name: 'Related' })
    await expect(related).toBeVisible()
    await expect(related.getByText('Related', { exact: true })).toBeHidden()
  })
}

test('showcase: a desktop page keeps the stacked layout', async ({ page }) => {
  // Wide enough that the content fits beside the docked picker, with 1440
  // exercising the stacked layout as well as the suite's 1600 default.
  for (const viewport of [
    { width: 1600, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/components/button')
    await page.waitForLoadState('networkidle')

    await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
    await expect(showcaseTab(page, 'Demo')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Hide demo' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Related' })).toBeVisible()
    await expect(showcaseDemo(page)).toBeVisible()
  }
})

// A laptop-sized container is decided by the content, not by its width: a short
// demo stacks with the table below it, a demo too tall for the column tabs the
// same sections even though the window is wide.
test('showcase: a laptop container stacks a short demo and tabs a tall one', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(showcaseProps(page)).toBeVisible()

  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(showcaseTab(page, 'Demo')).toHaveAttribute('aria-pressed', 'true')
  await openShowcaseTab(page, 'Props')
  await expect(showcaseProps(page)).toBeVisible()
  expect(await page.locator('main').first().evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)
})

test('showcase: entering tabs with the editor open lands on Snippet', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 800 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')

  // Open the editor on the stacked layout.
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()

  // Shrinking crosses the threshold with the editor open, so the Snippet tab
  // is the coherent landing pane.
  await page.setViewportSize({ width: 390, height: 844 })
  await dismissPicker(page)
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(showcaseTab(page, 'Snippet')).toHaveAttribute('aria-pressed', 'true')
  await expect(snippetEditor(page)).toBeVisible()

  // Switching tabs keeps the editor and demo panes mounted: hide one, come back,
  // and its DOM node is the same one.
  const editor = await snippetEditor(page).elementHandle()
  await openShowcaseTab(page, 'Demo')
  const demo = showcaseDemo(page)
  await expect(demo).toBeVisible()
  await expect(snippetEditor(page)).toBeHidden()
  await openShowcaseTab(page, 'Snippet')
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editor!.evaluate(node => node.isConnected)).toBe(true)
})

test('showcase: a compiled live demo survives crossing the responsive threshold', async ({ page, context }) => {
  const pageErrors: string[] = []
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.setViewportSize({ width: 1600, height: 800 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')

  await showCodeToggle(page).click()
  await replaceSnippet(page, '<Button>Live resize marker</Button>')
  const demo = showcaseDemo(page)
  // Compile is debounced, then the live instance replaces the static demo.
  await expect(demo).toContainText('Live resize marker', { timeout: 10_000 })

  // Shrinking presents the same panes as tabs; nothing remounts, so the live
  // instance keeps rendering instead of reverting to the seed.
  await page.setViewportSize({ width: 390, height: 844 })
  await dismissPicker(page)
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await openShowcaseTab(page, 'Demo')
  await expect(demo).toBeVisible()
  await expect(demo).toContainText('Live resize marker')

  // Growing back restores the stacked layout with the same live instance.
  await page.setViewportSize({ width: 1600, height: 800 })
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(demo).toBeVisible()
  await expect(demo).toContainText('Live resize marker')
  expect(pageErrors).toEqual([])
})

// An open editor is a fixed block in the stacked column. When it no longer fits
// beside the demo and the table, the page presents its tabs instead; a short
// demo keeps the stacked edit-in-place loop.
test('showcase: an open editor presents the tabs once the stacked column cannot fit it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  // A demo that fits on its own (FieldTable's table), so the editor is what
  // pushes the column over the edge. DataTable already tabs by content height.
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')

  await showCodeToggle(page).click()
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(showcaseTab(page, 'Snippet')).toHaveAttribute('aria-pressed', 'true')
  await expect(snippetEditor(page)).toBeVisible()
})

test('showcase: an open editor keeps a short demo stacked beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')

  await showCodeToggle(page).click()
  // The demo and the editor stay visible together, which is the edit-in-place
  // loop a short demo must keep.
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(snippetEditor(page)).toBeVisible()
  await expect(showcaseDemo(page)).toBeVisible()
})

// The mode is styled, not measured, so a container with no JavaScript at all
// must already be laid out for its own size. This is the property the old
// post-mount switch could not hold.
test('showcase: the layout mode is styled, not scripted', async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL
  for (const [viewport, tabbed] of [
    [{ width: 390, height: 844 }, true],
    [{ width: 1600, height: 900 }, false],
  ] as const) {
    const context = await browser.newContext({ viewport, javaScriptEnabled: false, baseURL })
    const page = await context.newPage()
    await page.goto('/components/button')

    if (tabbed) {
      await expect(page.locator('[data-tabs-header]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Demo', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Hide demo' })).toBeHidden()
      await expect(page.getByRole('region', { name: 'Props' })).toBeHidden()
    } else {
      await expect(page.locator('[data-tabs-header]')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Hide demo' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Props' })).toBeVisible()
    }

    await context.close()
  }
})
