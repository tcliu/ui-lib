import { expect, test } from '@playwright/test'
import {
  dismissPicker,
  hideCodeToggle,
  openShowcaseTab,
  replaceSnippet,
  showCodeToggle,
  showcaseBlock,
  showcaseDemo,
  showcaseProps,
  showcaseTab,
  snippetEditor,
} from './helpers'

// The page decides at runtime from the props table's remaining height: it
// stacks while the demo (plus the open editor) leaves the table at least its
// floor, and presents the same sections as tabs once that height drops below
// it. Width alone never flips the mode, so a narrow but tall page keeps the
// stacked layout while its content fits. A floating picker covers the page (and
// makes it inert), so only those widths dismiss it first.
const CONTENT_BOUND_VIEWPORTS = [
  { width: 390, height: 844, floatingPicker: true },
  { width: 360, height: 640, floatingPicker: true },
  // Landscape: the wide viewport still presents tabs because the column is short.
  { width: 844, height: 390, floatingPicker: false },
  // A short window presents tabs even though it is wide.
  { width: 1600, height: 720, floatingPicker: false },
] as const

for (const viewport of CONTENT_BOUND_VIEWPORTS) {
  test(`showcase: a ${viewport.width}x${viewport.height} page tabs a demo that cannot fit above the table`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    // A content-bound page: the Icons gallery is tall at these sizes, and the
    // page does not opt into tabs.
    await page.goto('/components/icons')
    await page.waitForLoadState('networkidle')
    if (viewport.floatingPicker) await dismissPicker(page)

    // Measurement settles after the first frame; poll until it lands.
    await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
    await expect(showcaseTab(page, 'Demo')).toHaveAttribute('aria-pressed', 'true')
    // The code toggle stays in the tabbed layout so the editor can be closed
    // while tabbed.
    await expect(page.getByRole('button', { name: 'Show code', exact: true })).toHaveCount(1)

    await openShowcaseTab(page, 'Props')
    const demo = showcaseDemo(page)
    const props = showcaseProps(page)
    await expect(props).toBeVisible()
    await expect(demo).toBeHidden()

    // The props section fills its tabbed pane instead of sitting at the stacked
    // 14rem floor, and the page column itself does not scroll to reveal it.
    const paneBox = (await page.locator('[data-tabs-pane="props"]').boundingBox())!
    const propsBox = (await props.boundingBox())!
    expect(Math.abs(propsBox.height - paneBox.height)).toBeLessThanOrEqual(1)
    expect(await page.getByRole('main').evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)

    // The Related tab keeps the chips but drops the redundant row label: the
    // tab already names the relation, and the nav keeps it for assistive tech.
    await openShowcaseTab(page, 'Related')
    const related = page.getByRole('navigation', { name: 'Related' })
    await expect(related).toBeVisible()
    await expect(related.getByText('Related', { exact: true })).toBeHidden()
  })
}

test('showcase: a narrow page stacks a demo that fits', async ({ page }) => {
  // A phone-width container is not enough on its own: the demo keeps its
  // natural height and leaves the table its floor, so the page stays stacked.
  // Tall enough that the case has clear margin instead of sitting on the edge.
  await page.setViewportSize({ width: 390, height: 1000 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  await dismissPicker(page)

  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(showcaseTab(page, 'Demo')).toHaveCount(0)
  await expect(showcaseProps(page)).toBeVisible()
})

test('showcase: a tablet stacks because the height budget is ample', async ({ page }) => {
  // The same content-bound demo that tabs on a phone fits a tall tablet, so the
  // width of the container never decides the presentation. The DataTable page
  // opts into tabs at every size, so this uses the Icons page.
  await page.setViewportSize({ width: 1024, height: 1366 })
  await page.goto('/components/icons')
  await page.waitForLoadState('networkidle')

  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(showcaseProps(page)).toBeVisible()
})

test('showcase: a desktop page keeps the stacked layout', async ({ page }) => {
  // Wide and tall enough that the content fits beside the docked picker, with
  // 1440 exercising the stacked layout as well as the suite's 1600 default.
  for (const viewport of [
    { width: 1600, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/components/button')
    await page.waitForLoadState('networkidle')

    await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
    await expect(showcaseTab(page, 'Demo')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Related' })).toBeVisible()
    await expect(showcaseDemo(page)).toBeVisible()
  }
})

// The decision follows the content, not the window: a short demo stacks with
// the table below it, a demo too tall for the column tabs the same sections.
test('showcase: a laptop container stacks a short demo and tabs a tall one', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(showcaseProps(page)).toBeVisible()

  await page.goto('/components/icons')
  await page.waitForLoadState('networkidle')
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(showcaseTab(page, 'Demo')).toHaveAttribute('aria-pressed', 'true')
  await openShowcaseTab(page, 'Props')
  await expect(showcaseProps(page)).toBeVisible()
  expect(await page.locator('main').first().evaluate(el => el.scrollHeight > el.clientHeight + 1)).toBe(false)
})

test('showcase: DataTable stays tabbed via forceTabs across sizes', async ({ page }) => {
  // The DataTable page requests tabs for its bounded fill/sticky stage, so it
  // stays tabbed even at sizes where a content-bound page stacks.
  for (const viewport of [
    { width: 390, height: 844, floatingPicker: true },
    { width: 1024, height: 1366, floatingPicker: false },
    { width: 1600, height: 1400, floatingPicker: false },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/components/data-table')
    await page.waitForLoadState('networkidle')
    if (viewport.floatingPicker) await dismissPicker(page)
    await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
    await expect(showcaseTab(page, 'Demo')).toHaveAttribute('aria-pressed', 'true')
  }
})

test('showcase: entering tabs with the editor open lands on Snippet', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 800 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')

  // Open the editor on the stacked layout.
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()

  // Shrinking the height so the demo plus the open editor no longer leave the
  // table its floor presents the tabs, and Snippet is the coherent landing pane.
  await page.setViewportSize({ width: 390, height: 640 })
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

// A touch keyboard shrinks the layout viewport (`interactive-widget=resizes-content`
// in app.html), which is a container height change like any other: the page can
// tab mid-edit. The pane holding the field must stay presented, or hiding it
// blurs the field, closes the keyboard, and undoes the resize — a loop that
// leaves no way to type into the props table.
test('showcase: the keyboard-shrunk viewport keeps the focused props field presented', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/number-input')
  await page.waitForLoadState('networkidle')
  await dismissPicker(page)

  const block = showcaseBlock(page)
  await expect(block).toHaveAttribute('data-showcase-layout', 'stacked')
  const field = page.getByLabel('ariaLabel value')
  await field.click()
  await expect(field).toBeFocused()

  // The on-screen keyboard's layout resize: the page tabs, but lands on the
  // focused pane instead of Demo.
  await page.setViewportSize({ width: 390, height: 480 })
  await expect(block).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(showcaseProps(page)).toBeVisible()
  await expect(showcaseTab(page, 'Props')).toHaveAttribute('aria-pressed', 'true')
  await expect(field).toBeFocused()

  // The edit continues instead of being blocked by a closing keyboard.
  await page.keyboard.type('x')
  await expect(field).toHaveValue('Applyx')

  // Growing back stacks the page and keeps the field and its value.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(block).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('Applyx')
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
  await page.setViewportSize({ width: 390, height: 640 })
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

  // The toggle stays in the tabbed layout: hiding the editor frees its block and
  // releases the page back to the stacked column.
  await hideCodeToggle(page).click()
  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'stacked')
  await expect(snippetEditor(page)).toHaveCount(0)
  await expect(showcaseProps(page)).toBeVisible()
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

// Without JavaScript there is no measurement, so the page keeps the stacked base
// presentation. The mode switch is runtime state, not a stylesheet rule.
test('showcase: without JavaScript the page keeps the stacked layout', async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1600, height: 900 },
  ] as const) {
    const context = await browser.newContext({ viewport, javaScriptEnabled: false, baseURL })
    const page = await context.newPage()
    await page.goto('/components/icons')

    await expect(page.locator('[data-tabs-header]')).toBeHidden()
    await expect(page.getByRole('region', { name: 'Props' })).toBeVisible()

    await context.close()
  }
})
