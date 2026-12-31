import { expect, test, type Locator } from '@playwright/test'
import {
  closeSnippet,
  compileSnippet,
  dismissPicker,
  editorContains,
  openShowcaseTab,
  openSnippet,
  replaceSnippet,
  showcaseBlock,
  showcaseDemo,
  showcaseDemoBody,
  showcaseDemoPane,
  showcaseProps,
  snippetEditor,
} from './helpers'

// Body rows only: the header row carries column headers instead of cells.
function bodyRows(scope: Locator): Locator {
  // The inner locator is queried against each candidate row, so it must be
  // rooted at the page rather than carrying the showcase scope's ancestor.
  return scope.getByRole('row').filter({ has: scope.page().getByRole('cell') })
}

async function selectLayout(page: import('@playwright/test').Page, value: 'flow' | 'sticky' | 'fill') {
  await openShowcaseTab(page, 'Props')
  await page.getByRole('combobox', { name: 'layout value', exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
  await openShowcaseTab(page, 'Demo')
}

test('showcase: DataTable toolbar hosts search plus column selector and reset', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const section = showcaseDemo(page)

  // The search box precedes the column selector and reset icons in DOM order.
  const search = section.getByRole('searchbox', { name: 'Search' })
  await expect(search).toBeVisible()
  const order = await section.evaluate(sectionEl => {
    const pos = (name: string) =>
      [...sectionEl.querySelectorAll('*')].findIndex(el => el.getAttribute('aria-label') === name)
    return [pos('Search'), pos('Choose columns'), pos('Reset columns')]
  })
  expect(order[0]).toBeGreaterThanOrEqual(0)
  expect(order[0]).toBeLessThan(order[1])
  expect(order[1]).toBeLessThan(order[2])

  // Searching narrows the rows; the selector hides a column; reset restores it.
  const statusCell = section.getByRole('cell', { name: 'Active', exact: true }).first()
  await search.fill('Viewer')
  await expect(bodyRows(section)).toHaveCount(1)
  await search.fill('')
  await expect(bodyRows(section)).toHaveCount(20)
  await section.getByRole('button', { name: 'Choose columns' }).click()
  // The panel is portaled to the body by positionPanel, so it is no longer a
  // descendant of the section; select it by role instead.
  const panel = page.getByRole('group', { name: 'Choose columns' })
  await expect(panel).toBeVisible()
  // The panel drops below the trigger, fully inside the viewport.
  const inViewport = await panel.evaluate(el => {
    const r = el.getBoundingClientRect()
    return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
  })
  expect(inViewport).toBe(true)
  const statusToggle = panel.getByRole('checkbox', { name: 'Status', exact: true })
  await statusToggle.focus()
  await page.keyboard.press('Space')
  await expect(statusCell).toHaveCount(0)
  await section.getByRole('button', { name: 'Reset columns' }).click()
  await expect(section.getByRole('cell', { name: 'Active', exact: true }).first()).toBeVisible()

  // Resizable columns are off by default; the settings panel enables them.
  await expect(section.getByRole('separator', { name: /^Resize / })).toHaveCount(0)

  // The row total rides at the pagination row's right edge.
  await expect(section.getByRole('navigation').getByText('75 rows')).toBeVisible()
})

test('showcase: the DataTable demo always uses the tabbed layout and fill fills its pane', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const block = showcaseBlock(page)
  // Even on a tall desktop the DataTable demo stays on Demo/Props tabs.
  await expect(block).toHaveAttribute('data-showcase-layout', 'tabs')
  await openShowcaseTab(page, 'Demo')
  const demo = showcaseDemo(page)
  await expect(demo.getByRole('table')).toHaveCount(1)

  await selectLayout(page, 'fill')
  await expect(block).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(demo.getByRole('table')).toHaveCount(1)
  const pane = showcaseDemoPane(page)
  const demoBox = (await demo.boundingBox())!
  const paneBox = (await pane.boundingBox())!
  expect(demoBox.height).toBeGreaterThan(28 * 16)
  expect(Math.abs(demoBox.height - paneBox.height)).toBeLessThanOrEqual(2)
  const navBottomGap = await demo
    .getByRole('navigation', { name: 'Pagination' })
    .evaluate(el => Math.round(window.innerHeight - el.getBoundingClientRect().bottom))
  expect(navBottomGap).toBe(8)

  // Switching back to flow keeps the tabs.
  await selectLayout(page, 'flow')
  await expect(block).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(demo.getByRole('table')).toHaveCount(1)
})

test('showcase: stickyPagination pins the DataTable demo footer in its scrolling Demo pane', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 520 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  await selectLayout(page, 'sticky')

  const demo = showcaseDemo(page)
  const band = demo.locator('[data-table-pagination]')
  const pane = showcaseDemoBody(page)
  const tableBody = demo.locator('[data-table-scroll]')
  await expect(band).toHaveAttribute('data-table-pagination', 'sticky')
  await expect(band).toHaveCSS('position', 'sticky')
  await expect.poll(() => pane.evaluate(el => el.scrollHeight > el.clientHeight + 4)).toBe(true)
  // Only the Demo pane scrolls: the table's own body grows with its rows.
  await expect.poll(() => tableBody.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
  const pinned = async () => {
    const bandBottom = await band.evaluate(el => el.getBoundingClientRect().bottom)
    const paneBottom = await pane.evaluate(el => el.getBoundingClientRect().bottom)
    return Math.abs(bandBottom - paneBottom) <= 2
  }
  await pane.evaluate(el => {
    el.scrollTop = 0
  })
  await expect.poll(pinned).toBe(true)
  // The forced-tabs Demo pane runs to the screen bottom, so the band's own
  // shell-gap bottom padding is the whole gap below the pagination and matches
  // its top padding and the search-to-table gap.
  const navBottomGap = await demo
    .getByRole('navigation', { name: 'Pagination' })
    .evaluate(el => Math.round(window.innerHeight - el.getBoundingClientRect().bottom))
  expect(navBottomGap).toBe(8)
  await pane.evaluate(el => {
    el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) / 2)
  })
  await expect.poll(pinned).toBe(true)
})

test('showcase: DataTable page-size All shows every row on one page', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  await expect(bodyRows(demo)).toHaveCount(20)

  await demo.getByRole('combobox', { name: 'Page size' }).click()
  await page.getByRole('option', { name: 'All', exact: true }).click()
  await expect(bodyRows(demo)).toHaveCount(75)
  await expect(demo.getByRole('combobox', { name: 'Page size' })).toHaveText('All')
})

test('showcase: DataTable Value cells drive the demo table', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  // The converted page drives every override through the props table's Value
  // cells; the demo lives in the `[data-showcase-demo]` hook.
  const demo = showcaseDemo(page)

  // Pristine: search visible, no selection column.
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toBeVisible()
  await expect(bodyRows(demo).getByRole('checkbox')).toHaveCount(0)

  // The selectable Value cell (default off) adds the row checkboxes. Its input
  // is clipped, so toggle from the keyboard like a keyboard user would.
  await openShowcaseTab(page, 'Props')
  const selectableBox = page.getByRole('checkbox', { name: 'selectable value' })
  await selectableBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).getByRole('checkbox')).toHaveCount(20)

  // Clearing it back restores the pristine table.
  await openShowcaseTab(page, 'Props')
  await selectableBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).getByRole('checkbox')).toHaveCount(0)

  // Placeholder text flows into the demo and the regenerated snippet source.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('textbox', { name: 'searchPlaceholder value', exact: true }).fill('Find rows')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Find rows')
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'searchPlaceholder="Find rows"')).toBe(true)
  await closeSnippet(page)

  // Reset returns every field to unset (the localized search placeholder).
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search...')
})

test('showcase: the data-table demo stage has no resize handle', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  await expect(demo).toBeVisible()
  await expect(demo.getByRole('separator')).toHaveCount(0)
})

test('showcase: the DataTable searchAriaLabel Value cell renames the search field', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Unset renders the component default label.
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await page.getByRole('textbox', { name: 'searchAriaLabel value', exact: true }).fill('Find rows')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('searchbox', { name: 'Find rows' })).toBeVisible()

  // The regenerated snippet carries the literal.
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'searchAriaLabel="Find rows"')).toBe(true)
  await closeSnippet(page)

  // Reset restores the component default label.
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toBeVisible()
})

test('showcase: the DataTable searchKeys dialog feeds the snippet', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')

  // The searchKeys dialog seeds a script-local list behind the snippet.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit searchKeys' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit searchKeys' })
  await expect(dialog).toBeVisible()
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '[\n  "name"\n]', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'searchKeys={searchKeys}')).toBe(true)
  expect(await editorContains(page, 'let searchKeys = $state(["name"]);')).toBe(true)
  await closeSnippet(page)
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
})

test('showcase: the DataTable rows cell edits demo data through a dialog', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await expect(bodyRows(demo).first()).toContainText('Catalog')

  // Invalid JSON blocks OK behind an inline error.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit rows' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit rows' })
  await expect(dialog).toBeVisible()
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  const ok = dialog.getByRole('button', { name: 'OK', exact: true })
  await replaceSnippet(page, 'nope', dialog)
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(ok).toBeDisabled()

  // A valid list applies on OK and the demo follows it.
  await replaceSnippet(
    page,
    '[{"id": "t1", "name": "Test row", "status": "Active", "owner": "Avery Chen", "region": "EMEA", "due": "2026-01-01", "updated": "2026-01-01T08:30:00", "amount": "$1.00", "notes": "Ready"}]',
    dialog,
  )
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await ok.click()
  await expect(dialog).toHaveCount(0)
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo)).toHaveCount(1)
  await expect(bodyRows(demo).first()).toContainText('Test row')

  // Reset restores the default rows.
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(bodyRows(demo).first()).toContainText('Catalog')
})

test('showcase: the DataTable chooserColumns dialog drives column visibility', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit chooserColumns' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit chooserColumns' })
  await expect(dialog).toBeVisible()
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  const ok = dialog.getByRole('button', { name: 'OK', exact: true })

  // Invalid JSON blocks OK behind an inline error.
  await replaceSnippet(page, 'nope', dialog)
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(ok).toBeDisabled()

  // Renamed headers cannot round-trip (headers derive from the column defs),
  // so OK stays blocked.
  const columnsJson = [
    { key: 'id', header: 'ID', checked: true },
    { key: 'name', header: 'Name', checked: true },
    { key: 'status', header: 'Status', checked: true },
    { key: 'owner', header: 'Owner', checked: true },
    { key: 'region', header: 'Region', checked: true },
    { key: 'due', header: 'Due', checked: true },
    { key: 'updated', header: 'Updated', checked: true },
    { key: 'amount', header: 'Amount', checked: true },
    { key: 'notes', header: 'Notes', checked: true },
  ]
  await replaceSnippet(
    page,
    JSON.stringify(columnsJson.map(column => (column.key === 'status' ? { ...column, header: 'Renamed' } : column))),
    dialog,
  )
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(ok).toBeDisabled()

  // Unchecking Status hides its column in the demo.
  await replaceSnippet(
    page,
    JSON.stringify(columnsJson.map(column => (column.key === 'status' ? { ...column, checked: false } : column))),
    dialog,
  )
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await ok.click()
  await expect(dialog).toHaveCount(0)
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('columnheader', { name: 'Status' })).toHaveCount(0)

  // The demo's own reset restores the hidden column.
  await demo.getByRole('button', { name: 'Reset columns' }).click()
  await expect(demo.getByRole('columnheader', { name: 'Status' })).toBeVisible()
})

test('showcase: the DataTable sortKey and sortDirection Value cells drive sorting', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Unset renders insertion order (Catalog first).
  await expect(bodyRows(demo).first()).toContainText('Catalog')

  // sortKey=name sorts ascending (Access first); desc flips it (Workflows first).
  await openShowcaseTab(page, 'Props')
  await page.getByRole('textbox', { name: 'sortKey value', exact: true }).fill('name')
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).first()).toContainText('Access')
  await openShowcaseTab(page, 'Props')
  const direction = page.getByRole('combobox', { name: 'sortDirection value' })
  await direction.press('ArrowDown')
  await page.getByRole('option', { name: 'desc' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).first()).toContainText('Workflows')

  // Clearing sortKey restores insertion order.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Clear sortKey' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).first()).toContainText('Catalog')

  // ID is sortable too, with numeric-aware ordering (p1 before p10).
  await demo.getByRole('button', { name: 'Sort ID ascending' }).click()
  await expect(bodyRows(demo).first()).toContainText('p1')
  await expect(bodyRows(demo).nth(9)).toContainText('p10')
  await demo.getByRole('button', { name: 'Sort ID descending' }).click()
  await expect(bodyRows(demo).first()).toContainText('p75')
})

test('showcase: the DataTable rows eye resets and the searchKeys eye omits', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Commit a custom row through the dialog.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit rows' }).click()
  const rowsDialog = page.getByRole('dialog', { name: 'Edit rows' })
  await expect(snippetEditor(page, rowsDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(
    page,
    '[{"id": "t1", "name": "Test row", "status": "Active", "owner": "Avery Chen", "region": "EMEA", "due": "2026-01-01", "updated": "2026-01-01T08:30:00", "amount": "$1.00", "notes": "Ready"}]',
    rowsDialog,
  )
  await rowsDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).first()).toContainText('Test row')

  // Unapplying resets to the default rows.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Unapply rows' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(bodyRows(demo).first()).toContainText('Catalog')

  // Committing searchKeys applies the eye; unapplying omits the prop.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit searchKeys' }).click()
  const keysDialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit searchKeys' }) })
  await expect(snippetEditor(page, keysDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '["name"]', keysDialog)
  await keysDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await page.getByRole('button', { name: 'Unapply searchKeys' }).click()
  await expect(page.getByRole('button', { name: 'Apply searchKeys' })).toBeVisible()
})

// The resizable prop turns each header into a column splitter: dragging one
// re-partitions the managed pixel widths rendered through the `<colgroup>`.
test('showcase: a DataTable column resize handle widens its column', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Resizable is off by default; the settings-panel checkbox (its input is
  // screen-reader-only, so toggle from the keyboard) enables the splitters.
  await openShowcaseTab(page, 'Props')
  const resizableBox = page.getByRole('checkbox', { name: 'resizable value' })
  await resizableBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  const handles = demo.getByRole('separator', { name: /^Resize / })
  await expect(handles).toHaveCount(9)

  // The demo declares no storageKey, so the widths stay session-only.
  const handle = handles.first()
  await handle.scrollIntoViewIfNeeded()
  const box = (await handle.boundingBox())!
  // A splitter straddles its column's edge (translated by half its width), so
  // its outer half overlaps the next header: grab the inner half.
  const grabX = box.x + 1
  const grabY = box.y + box.height / 2
  await page.mouse.move(grabX, grabY)
  await page.mouse.down()

  // The drag captures every column into the managed pixel layout, which
  // renders a `<col>` per data column.
  const firstColumn = demo.locator('col').first()
  await expect.poll(async () => firstColumn.evaluate(el => el.style.width)).toMatch(/^\d+px$/)
  const startWidth = Number.parseFloat(await firstColumn.evaluate(el => el.style.width))

  await page.mouse.move(grabX + 40, grabY)
  await expect
    .poll(async () => Number.parseFloat(await firstColumn.evaluate(el => el.style.width)))
    .toBeGreaterThan(startWidth)
  await page.mouse.up()

  // The widened column keeps its width after the drag settles.
  const settled = Number.parseFloat(await firstColumn.evaluate(el => el.style.width))
  expect(settled).toBeGreaterThanOrEqual(startWidth + 30)
})

test('showcase: the DataTable variant Value cell switches to the docs layout', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const header = demo.getByRole('columnheader', { name: 'Name' })

  // Data viewer: a sticky header and separated borders.
  await expect(header).toHaveCSS('position', 'sticky')
  await expect(demo.getByRole('table')).toHaveCSS('border-collapse', 'separate')

  await openShowcaseTab(page, 'Props')
  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'docs' }).click()
  await openShowcaseTab(page, 'Demo')

  // Docs table: no sticky band, collapsed borders, no row hover.
  await expect(header).toHaveCSS('position', 'static')
  await expect(demo.getByRole('table')).toHaveCSS('border-collapse', 'collapse')
})

test('showcase: DataTable sticky columns pin to both edges while scrolling', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // The demo marks ID `sticky: 'left'` and Notes `sticky: 'right'`. Turn the
  // selection column on: it pins with the left run, so ID must sit after it.
  await openShowcaseTab(page, 'Props')
  const selectionBox = page.getByRole('checkbox', { name: 'selectable value' })
  await selectionBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')

  const firstRow = demo.getByRole('row').nth(1)
  const selectHeader = demo.getByRole('columnheader').first()
  const firstHeader = demo.getByRole('columnheader', { name: 'ID' })
  const secondHeader = demo.getByRole('columnheader', { name: 'Name' })
  const lastHeader = demo.getByRole('columnheader', { name: 'Notes' })
  const firstBodyCell = firstRow.getByRole('cell').nth(1)
  const lastBodyCell = firstRow.getByRole('cell').last()
  await expect(selectHeader).toHaveCSS('position', 'sticky')
  await expect(firstBodyCell).toHaveCSS('position', 'sticky')
  await expect(lastHeader).toHaveCSS('position', 'sticky')
  await expect(lastBodyCell).toHaveCSS('position', 'sticky')

  // Pinned headers sit above the whole sticky band, so a later column scrolling
  // underneath can never paint its header over them.
  await expect(selectHeader).toHaveCSS('z-index', '20')
  await expect(firstHeader).toHaveCSS('z-index', '20')
  await expect(lastHeader).toHaveCSS('z-index', '20')
  await expect(secondHeader).toHaveCSS('z-index', '10')

  // The pinned body cell keeps an opaque base under the hover tint: a
  // translucent background would let the next column's cell show through it.
  const baseBackground = await firstBodyCell.evaluate(el => getComputedStyle(el).backgroundColor)
  await firstBodyCell.hover()
  await expect
    .poll(async () => firstBodyCell.evaluate(el => getComputedStyle(el).backgroundImage))
    .toContain('linear-gradient')
  expect(await firstBodyCell.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(baseBackground)

  // The demo's columns carry enough min-width that the table already scrolls
  // horizontally out of the box.
  const scrollport = demo.locator('[data-table-scroll]').first()
  const table = scrollport.getByRole('table')
  await expect
    .poll(async () => (await table.boundingBox())!.width)
    .toBeGreaterThan((await scrollport.boundingBox())!.width)

  const viewportLeft = (await scrollport.boundingBox())!.x
  const viewportRight = viewportLeft + (await scrollport.evaluate(el => el.clientWidth))
  const selectWidth = (await selectHeader.boundingBox())!.width
  const idWidth = (await firstHeader.boundingBox())!.width
  const beforeScroll = (await secondHeader.boundingBox())!.x
  await scrollport.evaluate(el => {
    el.scrollLeft = 200
  })

  // The selection header stays at the scrollport's left edge (its border box
  // starts one pixel before the sticky edge), the ID header and body cell stay
  // right after it, and the next column moves out of view.
  await expect.poll(async () => Math.abs((await selectHeader.boundingBox())!.x - viewportLeft)).toBeLessThanOrEqual(2)
  await expect
    .poll(async () => Math.abs((await firstHeader.boundingBox())!.x - (viewportLeft + selectWidth)))
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () => Math.abs((await firstBodyCell.boundingBox())!.x - (viewportLeft + selectWidth)))
    .toBeLessThanOrEqual(2)
  await expect.poll(async () => (await secondHeader.boundingBox())!.x).toBeLessThan(beforeScroll)

  // The right-pinned Notes column stays at the scrollport's right edge.
  await expect
    .poll(async () => {
      const box = (await lastHeader.boundingBox())!
      return Math.abs(box.x + box.width - viewportRight)
    })
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () => {
      const box = (await lastBodyCell.boundingBox())!
      return Math.abs(box.x + box.width - viewportRight)
    })
    .toBeLessThanOrEqual(2)

  // The scrollport pads its scroll area by the pinned runs, so a control
  // scrolled into view (a focused header button, scrollIntoView) lands clear of
  // the pinned column instead of under it.
  const leftPad = await scrollport.evaluate(el => Number.parseFloat(getComputedStyle(el).scrollPaddingInlineStart))
  const rightPad = await scrollport.evaluate(el => Number.parseFloat(getComputedStyle(el).scrollPaddingInlineEnd))
  expect(leftPad).toBeGreaterThan(selectWidth + idWidth - 2)
  expect(rightPad).toBeGreaterThan(0)

  await scrollport.evaluate(el => {
    el.scrollLeft = el.scrollWidth
  })
  const nameSort = demo.getByRole('button', { name: 'Sort Name ascending' })
  await nameSort.evaluate(el => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
  await expect
    .poll(async () => Math.round((await nameSort.boundingBox())!.x - viewportLeft))
    .toBeGreaterThanOrEqual(Math.round(selectWidth + idWidth) - 2)
})

test('showcase: the DataTable scrollport is the size container for container-unit columns', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const scrollport = showcaseDemo(page).locator('[data-table-scroll]').first()
  await expect(scrollport).toBeVisible()
  // A column sized in container units measures the scrollport's content box, so
  // the shares are net of the card border and a classic scrollbar: a row of
  // `100/n cqw` columns fits the scrollport exactly instead of overflowing it by
  // its chrome, and added columns widen the table instead of re-shrinking them.
  expect(await scrollport.evaluate(el => getComputedStyle(el).containerType)).toBe('inline-size')
})

test('showcase: DataTable sticky columns pin in the docs layout', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  await openShowcaseTab(page, 'Props')
  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'docs' }).click()
  await openShowcaseTab(page, 'Demo')

  const scrollport = demo.locator('[data-table-scroll]').first()
  const firstRow = demo.getByRole('row').nth(1)
  const firstHeader = demo.getByRole('columnheader', { name: 'ID' })
  const lastHeader = demo.getByRole('columnheader', { name: 'Notes' })
  const firstBodyCell = firstRow.getByRole('cell').first()
  const lastBodyCell = firstRow.getByRole('cell').last()
  await expect(firstHeader).toHaveCSS('position', 'sticky')
  await expect(lastHeader).toHaveCSS('position', 'sticky')
  await expect(firstBodyCell).toHaveCSS('position', 'sticky')
  await expect(lastBodyCell).toHaveCSS('position', 'sticky')

  // A collapsed border is not painted on a sticky cell, so the docs chrome
  // draws the row rule as an inset shadow instead.
  await expect(firstHeader).toHaveCSS('box-shadow', /inset/)
  await expect(firstBodyCell).toHaveCSS('box-shadow', /inset/)

  const viewportLeft = (await scrollport.boundingBox())!.x
  const viewportRight = viewportLeft + (await scrollport.evaluate(el => el.clientWidth))
  await scrollport.evaluate(el => {
    el.scrollLeft = 200
  })
  await expect.poll(async () => Math.abs((await firstHeader.boundingBox())!.x - viewportLeft)).toBeLessThanOrEqual(2)
  await expect.poll(async () => Math.abs((await firstBodyCell.boundingBox())!.x - viewportLeft)).toBeLessThanOrEqual(2)
  await expect
    .poll(async () => {
      const box = (await lastHeader.boundingBox())!
      return Math.abs(box.x + box.width - viewportRight)
    })
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () => {
      const box = (await lastBodyCell.boundingBox())!
      return Math.abs(box.x + box.width - viewportRight)
    })
    .toBeLessThanOrEqual(2)
})

test('showcase: DataTable sticky columns hold in the fill layout scrollport', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Fill keeps the single-table sticky-header layout on the data variant, so
  // the header and body share one column template and the same auto-layout
  // column widths as flow and sticky.
  await selectLayout(page, 'fill')
  const tables = demo.getByRole('table')
  await expect(tables).toHaveCount(1)

  const table = tables.first()
  const bodyScrollport = demo.locator('[data-table-scroll]').first()
  const headerId = table.getByRole('columnheader', { name: 'ID' })
  const firstBodyRow = bodyRows(demo).first()
  const bodyId = firstBodyRow.getByRole('cell').first()
  const headerNotes = table.getByRole('columnheader', { name: 'Notes' })
  const bodyNotes = firstBodyRow.getByRole('cell').last()
  await expect(headerId).toHaveCSS('position', 'sticky')
  await expect(bodyId).toHaveCSS('position', 'sticky')
  await expect(headerNotes).toHaveCSS('position', 'sticky')
  await expect(headerNotes).toHaveCSS('z-index', '20')
  await expect(bodyNotes).toHaveCSS('position', 'sticky')

  const pinnedX = (await headerId.boundingBox())!.x
  const maxScroll = await bodyScrollport.evaluate(el => Math.floor(el.scrollWidth - el.clientWidth))
  expect(maxScroll).toBeGreaterThan(10)
  const bodyTarget = Math.floor(maxScroll / 2)
  await bodyScrollport.evaluate((el, left) => {
    el.scrollLeft = left
  }, bodyTarget)
  // Both pinned cells keep the scrollport's left edge while the table scrolls.
  await expect.poll(async () => Math.abs((await headerId.boundingBox())!.x - pinnedX)).toBeLessThanOrEqual(2)
  await expect.poll(async () => Math.abs((await bodyId.boundingBox())!.x - pinnedX)).toBeLessThanOrEqual(2)
})

test('showcase: the DataTable searchKeys cell narrows the searched columns', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const search = demo.getByRole('searchbox', { name: 'Search' })

  // Owner is searchable by default: ten rows carry this owner (one per
  // eight-row owner cycle across the 75-row demo).
  await search.fill('Avery')
  await expect(demo.getByRole('cell', { name: 'Avery Chen' })).toHaveCount(10)

  // Narrowing searchKeys to `name` removes the owner match for the same text.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit searchKeys' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit searchKeys' })
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '["name"]', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('cell', { name: 'Avery Chen' })).toHaveCount(0)
  await expect(demo.getByText('No rows')).toBeVisible()
  await search.fill('Catalog')
  await expect(demo.getByRole('cell', { name: 'Catalog' })).toHaveCount(1)
})

test('showcase: DataTable column filters open from the header and narrow the demo', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  const statusFilter = demo.getByRole('button', { name: 'Filter Status' })
  await expect(statusFilter).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Filter Name' })).toBeVisible()

  // The sort arrows stay visible without hovering.
  await expect(demo.getByRole('button', { name: 'Sort Name ascending' })).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Sort Name descending' })).toBeVisible()

  // The Status column is a multi-value filter: its panel uses TagInput and
  // fits its content without needing to scroll. Selected tags OR within the
  // column.
  await statusFilter.click()
  const statusPanel = page.getByRole('group', { name: 'Filter Status' })
  await expect(statusPanel).toBeVisible()
  const statusInput = statusPanel.getByRole('combobox', { name: 'Filter Status' })
  await expect(statusInput).toBeFocused()
  expect(await statusPanel.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
  await statusInput.fill('Active')
  await page.keyboard.press('Enter')
  await expect(demo.getByRole('navigation').getByText('50 rows')).toBeVisible()
  await expect(bodyRows(demo)).toHaveCount(20)
  await expect(statusPanel.getByRole('button', { name: 'Remove Active' })).toBeVisible()
  await statusInput.fill('Draft')
  await page.keyboard.press('Enter')
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  const draftChip = statusPanel.getByRole('button', { name: 'Remove Draft' })
  await expect(draftChip).toBeVisible()
  // The filter panel hugs the multi-value TagInput's own fixed width (it keeps
  // the component default, `TEXT_INPUT_RATIOS.width`).
  // The filter inherits TagInput's fixed entry width: once the tags fill the
  // line, the entry wraps without clipping or scrolling.
  const statusInputRect = (await statusInput.boundingBox())!
  const draftChipRect = (await draftChip.boundingBox())!
  const statusBoxRect = (await statusPanel.locator('[data-tag-input-box]').boundingBox())!
  expect(statusBoxRect.width).toBeCloseTo(178, 0)
  expect(statusInputRect.y).toBeGreaterThan(draftChipRect.y + draftChipRect.height)
  expect(await statusPanel.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
  await statusPanel.getByRole('button', { name: 'Clear Status' }).click()
  await expect(statusPanel.getByRole('button', { name: 'Remove Active' })).toHaveCount(0)

  // The Name column keeps the free-text filter: typing narrows the caller's
  // pipeline and its row total, and its suggestions sit below the field.
  await demo.getByRole('button', { name: 'Filter Name' }).click()
  const namePanel = page.getByRole('group', { name: 'Filter Name' })
  const nameInput = namePanel.getByRole('combobox', { name: 'Filter Name' })
  await expect(nameInput).toBeFocused()
  await nameInput.fill('Catalog')
  await expect(demo.getByRole('navigation').getByText('1 rows')).toBeVisible()
  const statusOptions = page.getByRole('listbox')
  await expect(statusOptions).toBeVisible()
  const [filterInputBox, optionsBox] = await Promise.all([nameInput.boundingBox(), statusOptions.boundingBox()])
  expect(Math.abs(optionsBox!.y - (filterInputBox!.y + filterInputBox!.height) - 2.4)).toBeLessThanOrEqual(1)

  // The Name column suggests its own values; picking one filters to it and
  // leaves the filter panel open.
  await page.getByRole('option', { name: 'Catalog', exact: true }).click()
  await expect(demo.getByRole('navigation').getByText('1 rows')).toBeVisible()
  await expect(bodyRows(demo).first()).toContainText('Catalog')

  // The per-column clear empties that filter only.
  await namePanel.getByRole('button', { name: 'Clear Name' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()

  // Clearing every filter restores the full set.
  await demo.getByRole('button', { name: 'Filter Status' }).click()
  const clearPanel = page.getByRole('group', { name: 'Filter Status' })
  const clearInput = clearPanel.getByRole('combobox', { name: 'Filter Status' })
  await clearInput.fill('Draft')
  await page.keyboard.press('Enter')
  await expect(demo.getByRole('navigation').getByText('25 rows')).toBeVisible()
  await demo.getByRole('button', { name: 'Filter Status' }).click()
  await demo.getByRole('button', { name: 'Clear filters' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()

  // Clearing removes the keys instead of leaving blank defaults in the map.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit filters' }).click()
  const filtersDialog = page.getByRole('dialog', { name: 'Edit filters' })
  await expect(snippetEditor(page, filtersDialog)).toBeVisible({ timeout: 15000 })
  await expect
    .poll(async () => ((await snippetEditor(page, filtersDialog).textContent()) ?? '').trim())
    .toBe('{}')
  await filtersDialog.getByRole('button', { name: 'Close', exact: true }).click()
})

test('showcase: DataTable Notes column filters free text without suggestions', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Notes' }).click()
  const panel = page.getByRole('group', { name: 'Filter Notes' })
  await expect(panel).toBeVisible()
  const input = panel.getByRole('combobox', { name: 'Filter Notes' })
  await expect(input).toBeFocused()

  await input.fill('ledger')
  await expect(demo.getByRole('navigation').getByText('13 rows')).toBeVisible()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(bodyRows(demo).first()).toContainText('Migrated from the legacy ledger')
  for (const row of await bodyRows(demo).all()) {
    await expect(row).toContainText('Migrated from the legacy ledger')
  }

  await panel.getByRole('button', { name: 'Clear Notes' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
})

test('showcase: hiding a filtered column drops its filter from the demo rows', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Status' }).click()
  const statusPanel = page.getByRole('group', { name: 'Filter Status' }).first()
  const statusInput = statusPanel.getByRole('combobox', { name: 'Filter Status' })
  await statusInput.fill('Active')
  await statusInput.press('Enter')
  await expect(demo.getByRole('navigation').getByText('50 rows')).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Clear filters' })).toBeEnabled()

  await demo.getByRole('button', { name: 'Choose columns' }).click()
  const chooser = page.getByRole('group', { name: 'Choose columns' })
  const statusToggle = chooser.getByRole('checkbox', { name: 'Status', exact: true })
  await statusToggle.focus()
  await page.keyboard.press('Space')
  await expect(demo.getByRole('columnheader', { name: 'Status' })).toHaveCount(0)
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Clear filters' })).toBeDisabled()

  // Restoring the column brings its still-set filter back into effect.
  await demo.getByRole('button', { name: 'Reset columns' }).click()
  await expect(demo.getByRole('navigation').getByText('50 rows')).toBeVisible()
})

test('showcase: turning the filters eye off omits filter wiring from demo and Show-code', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Unapply the filters prop; the eye resets the committed map and omits the
  // prop from the demo.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Unapply filters' }).click()
  await expect(page.getByRole('button', { name: 'Apply filters' })).toBeVisible()

  // With the prop omitted and no onFilter wiring, the table is a presenter:
  // typing a header filter leaves the caller's row total untouched. Before the
  // fix the live demo still emitted onFilter and narrowed the rows, while the
  // Show-code source omitted the wiring and did not.
  await openShowcaseTab(page, 'Demo')
  const statusFilter = demo.getByRole('button', { name: 'Filter Status' })
  await statusFilter.click()
  const panel = page.getByRole('group', { name: 'Filter Status' }).first()
  const input = panel.getByRole('combobox', { name: 'Filter Status' })
  await input.fill('Active')
  await input.press('Enter')
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  await expect(bodyRows(demo)).toHaveCount(20)

  // The generated source omits both the binding and the callback.
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'bind:filters')).toBe(false)
  expect(await editorContains(page, 'filters=')).toBe(false)
  expect(await editorContains(page, 'onFilter={handleFilter}')).toBe(false)
  await closeSnippet(page)
})

test('showcase: a DataTable multi-value filter panel hugs its default-width TagInput', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Region' }).click()
  const panel = page.getByRole('group', { name: 'Filter Region' })
  const input = panel.getByRole('combobox', { name: 'Filter Region' })
  for (const region of ['AMER', 'APAC', 'EMEA', 'LATAM']) {
    await input.fill(region)
    await input.press('Enter')
  }

  // The TagInput keeps its default width and the panel shrinks to fit it, with
  // no leftover space after the field.
  const panelRect = (await panel.boundingBox())!
  const boxRect = (await panel.locator('[data-tag-input-box]').boundingBox())!
  expect(boxRect.width).toBeCloseTo(178, 0)
  expect(boxRect.x + boxRect.width).toBeCloseTo(panelRect.x + panelRect.width - 7, 0)

  // With the filter-local gap/gutter tweak, EMEA and LATAM share row two while
  // AMER and APAC stay on row one.
  const chipRect = async (name: string) =>
    (await panel.getByRole('button', { name: `Remove ${name}`, exact: true }).boundingBox())!
  expect((await chipRect('LATAM')).y).toBeCloseTo((await chipRect('EMEA')).y, 0)
  expect((await chipRect('EMEA')).y).toBeGreaterThan((await chipRect('AMER')).y)
})

test('showcase: DataTable Amount column filters by a NumberRange panel', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Amount' }).click()
  const panel = page.getByRole('group', { name: 'Filter Amount' }).first()
  await expect(panel).toBeVisible()
  // The wider range panel centers under its narrow funnel trigger instead of
  // extending entirely to its right.
  const filterTrigger = demo.getByRole('button', { name: 'Filter Amount' })
  const [triggerBox, panelBox] = await Promise.all([
    filterTrigger.boundingBox(),
    panel.boundingBox(),
  ])
  expect(panelBox!.x + panelBox!.width / 2).toBeCloseTo(
    triggerBox!.x + triggerBox!.width / 2,
    0,
  )
  const minInput = panel.getByRole('textbox', { name: 'Filter Amount Min' })
  const maxInput = panel.getByRole('textbox', { name: 'Filter Amount Max' })
  await expect(minInput).toBeVisible()
  await expect(maxInput).toBeVisible()
  await expect(minInput).toBeFocused()
  await expect(panel.getByRole('slider')).toHaveCount(2)

  await minInput.fill('50000')
  await maxInput.fill('60000')
  await expect(demo.getByRole('navigation').getByText('8 rows')).toBeVisible()

  // Typing bounds refits the adaptive window so min lands at 25% and max at 75%.
  const minThumb = panel.getByRole('slider', { name: 'Filter Amount Min slider' })
  const maxThumb = panel.getByRole('slider', { name: 'Filter Amount Max slider' })
  await expect(minThumb).toHaveAttribute('aria-valuemin', '45000')
  await expect(maxThumb).toHaveAttribute('aria-valuemax', '65000')
  await expect(minThumb).toHaveAttribute('style', /left: 25%/)
  await expect(maxThumb).toHaveAttribute('style', /left: 75%/)

  // The slider's lower thumb can drag/keyboard the same bound into place.
  await minThumb.focus()
  await page.keyboard.press('Home')
  await expect(demo.getByRole('navigation').getByText('48 rows')).toBeVisible()

  await panel.getByRole('button', { name: 'Clear Amount' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Clear Amount' })).toHaveCount(0)
})

test('showcase: DataTable Due column filters by an inclusive date range panel', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Due' }).click()
  const panel = page.getByRole('group', { name: 'Filter Due' }).first()
  await expect(panel).toBeVisible()
  const initialPanelWidth = (await panel.boundingBox())!.width
  const fromInput = panel.getByRole('textbox', { name: 'From', exact: true })
  const toInput = panel.getByRole('textbox', { name: /^To/ })
  await expect(fromInput).toBeFocused()

  // Due and Updated render in the table's regular body font, matching the
  // other columns rather than a monospaced date style.
  const firstRow = demo.getByRole('row', { name: /Catalog/ })
  const fontIn = (locator: Locator) =>
    locator.evaluate(el => getComputedStyle(el).fontFamily)
  const statusFont = await fontIn(firstRow.getByText('Active', { exact: true }))
  const dueFont = await fontIn(firstRow.getByText('2026-01-01', { exact: true }))
  const updatedFont = await fontIn(firstRow.getByText('2026-01-01T00:00:00', { exact: true }))
  expect(dueFont).toBe(statusFont)
  expect(updatedFont).toBe(statusFont)

  await fromInput.fill('2026-12-01')
  await fromInput.press('Enter')
  await toInput.fill('2026-12-10')
  await toInput.press('Enter')
  await expect(demo.getByRole('navigation').getByText('2 rows')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Clear Due' })).toBeVisible()
  // The reserved clear slot keeps the panel width unchanged while clear mounts.
  expect((await panel.boundingBox())!.width).toBeCloseTo(initialPanelWidth, 0)

  // The calendar picker stays within the filter panel, and Escape closes only
  // the date dialog first.
  await panel.getByRole('button', { name: /^From:/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose a date' }).first()
  await expect(dialog).toBeVisible()
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(panel).toBeVisible()

  await panel.getByRole('button', { name: 'Clear Due' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Clear Due' })).toHaveCount(0)
})

test('showcase: DataTable Updated column filters by an inclusive date-time range panel', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Updated' }).click()
  const panel = page.getByRole('group', { name: 'Filter Updated' }).first()
  await expect(panel).toBeVisible()
  const fromInput = panel.getByRole('textbox', { name: 'From', exact: true })
  const toInput = panel.getByRole('textbox', { name: /^To/ })
  await expect(fromInput).toBeFocused()

  // The date-time range compares instants: March rows from 02:15 onward skip
  // the 02:14 row on the 3rd and include the other six March rows.
  await fromInput.fill('2026-03-03 02:15:00')
  await fromInput.press('Enter')
  await toInput.fill('2026-03-31 23:59:59')
  await toInput.press('Enter')
  await expect(demo.getByRole('navigation').getByText('6 rows')).toBeVisible()

  // The calendar picker stays within the filter panel, and Escape closes only
  // the date dialog first.
  await panel.getByRole('button', { name: /^From:/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose a date' }).first()
  await expect(dialog).toBeVisible()
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(panel).toBeVisible()

  await panel.getByRole('button', { name: 'Clear Updated' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Clear Updated' })).toHaveCount(0)
})

test('showcase: DataTable date calendar opened from the keyboard closes without the filter panel', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Due' }).click()
  const panel = page.getByRole('group', { name: 'Filter Due' }).first()
  await expect(panel).toBeVisible()
  const fromInput = panel.getByRole('textbox', { name: /^From/ })
  const toInput = panel.getByRole('textbox', { name: /^To/ })
  // Fill both ends so picking a day does not hand focus to an empty sibling.
  await fromInput.fill('2026-02-01')
  await fromInput.press('Enter')
  await toInput.fill('2026-02-28')
  await toInput.press('Enter')

  const calendarButton = panel.getByRole('button', { name: /^From:/ })
  await calendarButton.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Choose a date' }).first()
  await expect(dialog).toBeVisible()
  await expect(panel).toBeVisible()

  // A day pick closes only the dialog; the filter panel stays put.
  await dialog.getByRole('gridcell').getByRole('button').first().click()
  await expect(dialog).toHaveCount(0)
  await expect(panel).toBeVisible()

  // Escape from a keyboard-opened dialog closes only the dialog too.
  await calendarButton.focus()
  await page.keyboard.press('Enter')
  const reopened = page.getByRole('dialog', { name: 'Choose a date' }).first()
  await expect(reopened).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(reopened).toHaveCount(0)
  await expect(panel).toBeVisible()
})

test('showcase: DataTable filter Escape dismisses suggestions before the filter panel', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Name' }).click()
  const panel = page.getByRole('group', { name: 'Filter Name' }).first()
  const input = panel.getByRole('combobox', { name: 'Filter Name' })
  await expect(input).toBeFocused()
  await input.fill('Cat')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(panel).toBeVisible()
  await expect(input).toHaveValue('Cat')

  // The next Escape closes the panel itself.
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test('showcase: DataTable filter panel dismisses when focus tabs out', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Name' }).click()
  const panel = page.getByRole('group', { name: 'Filter Name' }).first()
  await expect(panel.getByRole('combobox', { name: 'Filter Name' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(panel).toHaveCount(0)
})

test('showcase: DataTable filter panel dismisses when focus tabs out of a nested date calendar', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Filter Due' }).click()
  const panel = page.getByRole('group', { name: 'Filter Due' }).first()
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: /^From:/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose a date' }).first()
  await expect(dialog).toBeVisible()
  const day = dialog
    .getByRole('gridcell')
    .getByRole('button')
    .and(dialog.getByRole('gridcell').locator('[tabindex="0"]'))
  await day.focus()
  await expect(day).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog).toHaveCount(0)
  await expect(panel).toHaveCount(0)
})

test('showcase: DataTable date-time filter panel fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  await dismissPicker(page)
  await openShowcaseTab(page, 'Demo')
  const demo = showcaseDemo(page)

  // At phone width the pinned ID and Notes columns cover the full scrollport,
  // so drive the Updated filter trigger from the keyboard.
  const updatedFilter = demo.getByRole('button', { name: 'Filter Updated' })
  await updatedFilter.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('group', { name: 'Filter Updated' }).first()
  await expect(panel).toBeVisible()
  const fromInput = panel.getByRole('textbox', { name: /^From/ })
  const toInput = panel.getByRole('textbox', { name: /^To/ })
  await expect(fromInput).toBeVisible()
  await expect(toInput).toBeVisible()
  const box = (await panel.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(7)
  expect(box.x + box.width).toBeLessThanOrEqual(390 - 7)
  for (const input of [fromInput, toInput]) {
    const inputBox = (await input.boundingBox())!
    expect(inputBox.x).toBeGreaterThanOrEqual(box.x - 1)
    expect(inputBox.x + inputBox.width).toBeLessThanOrEqual(box.x + box.width + 1)
  }
  const clearButton = panel.getByRole('button', { name: 'Clear Updated' })
  await expect(clearButton).toHaveCount(0)

  // Mounting the clear cross keeps the reserved slot and panel width stable.
  await fromInput.fill('2026-03-01 00:00:00')
  await fromInput.press('Enter')
  await expect(clearButton).toBeVisible()
  const clearBox = (await clearButton.boundingBox())!
  expect(clearBox.x + clearBox.width).toBeLessThanOrEqual(box.x + box.width + 1)
  const afterBox = (await panel.boundingBox())!
  expect(afterBox.width).toBeCloseTo(box.width, 0)
  expect(afterBox.x).toBeGreaterThanOrEqual(7)
  expect(afterBox.x + afterBox.width).toBeLessThanOrEqual(390 - 7)
})

test('showcase: the pagination footer stays on screen at a phone viewport', async ({ page }) => {
  // The shell lets the demo shrink under the page's flex layout on phones, so
  // the table body gives up height until the pagination footer fits the Demo
  // tab; the Props tab then takes the same full height on its own.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  // The layout's component picker is a floating drawer at phone width and
  // starts open, which makes the main column inert; close it before using the
  // page's own tabs.
  const picker = page.getByRole('button', { name: 'Toggle component picker' })
  if ((await picker.getAttribute('aria-expanded')) === 'true') await picker.click()
  const demo = showcaseDemo(page)
  const scrollport = demo.locator('[data-table-scroll]').first()
  const footer = demo.getByRole('navigation', { name: 'Pagination' })
  const props = showcaseProps(page)
  const bottomOf = (locator: typeof props) => locator.evaluate(el => Math.round(el.getBoundingClientRect().bottom))
  const bodyHeight = () => scrollport.evaluate(el => Math.round(el.getBoundingClientRect().height))
  const bodyScrolls = () => scrollport.evaluate(el => el.scrollHeight > el.clientHeight)

  await openShowcaseTab(page, 'Demo')
  await expect(footer).toBeVisible()
  await expect.poll(() => bottomOf(footer)).toBeLessThanOrEqual(844)
  // The body shrank below the component's 70vh default to make room, while
  // still scrolling its rows.
  await expect.poll(bodyHeight).toBeLessThan(0.7 * 844)
  await expect.poll(bodyScrolls).toBe(true)

  // The Props pane takes the whole height without pushing past the viewport.
  await openShowcaseTab(page, 'Props')
  await expect(props).toBeVisible()
  await expect.poll(() => bottomOf(props)).toBeLessThanOrEqual(844)

  // A shorter viewport reflows the same chain.
  await page.setViewportSize({ width: 390, height: 667 })
  await openShowcaseTab(page, 'Demo')
  await expect.poll(() => bottomOf(footer)).toBeLessThanOrEqual(667)
  await expect.poll(bodyHeight).toBeLessThan(0.7 * 667)
  await expect.poll(bodyScrolls).toBe(true)

  await openShowcaseTab(page, 'Props')
  await expect.poll(() => bottomOf(props)).toBeLessThanOrEqual(667)
})

function longTableSnippet(sticky: boolean): string {
  return [
    '<DataTable',
    "  rows={Array.from({ length: 60 }, (_, index) => ({ id: String(index), name: `Row ${index}`, amount: index }))}",
    "  columns={[{ key: 'name', header: 'Name' }, { key: 'amount', header: 'Amount' }]}",
    '  rowId={row => row.id}',
    '  pagination={{ total: 60, pageSize: 10, currentPage: 1, onPageChange: () => {} }}',
    ...(sticky ? ['  layout="sticky"'] : []),
    '/>',
  ].join('\n')
}

test('showcase: stickyPagination pins the footer while a long table scrolls', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // A short viewport keeps the page tabbed while leaving the pane shorter than
  // the long table, so the pane itself is the scrollport around the table.
  await page.setViewportSize({ width: 1200, height: 520 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const pane = showcaseDemoBody(page)
  const stickyBand = () => showcaseDemo(page).locator('[data-table-pagination]')
  const paneBottom = () => pane.evaluate(el => el.getBoundingClientRect().bottom)
  const bandBottom = () =>
    stickyBand().evaluate(el => el.getBoundingClientRect().bottom)
  const pinned = async () => Math.abs((await bandBottom()) - (await paneBottom())) <= 2

  await openSnippet(page)
  await replaceSnippet(page, longTableSnippet(true))
  await compileSnippet(page)
  await openShowcaseTab(page, 'Demo')
  const band = stickyBand()
  await expect(band).toHaveAttribute('data-table-pagination', 'sticky')
  await expect(band).toHaveCSS('position', 'sticky')
  await expect(band).toHaveCSS('padding-top', '8px')
  await expect(band).toHaveCSS('padding-bottom', '8px')
  expect(await band.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
  await expect.poll(() => pane.evaluate(el => el.scrollHeight > el.clientHeight + 4)).toBe(true)

  // At the top of the scrollport the sticky band is pinned at its bottom; it
  // stays pinned through the scroll.
  await pane.evaluate(el => {
    el.scrollTop = 0
  })
  await expect.poll(async () => ({ pinned: await pinned() })).toEqual({ pinned: true })
  await pane.evaluate(el => {
    el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) / 2)
  })
  await expect.poll(async () => ({ pinned: await pinned() })).toEqual({ pinned: true })

  // Disabling the prop returns the footer to normal flow below the table, so
  // at the top of the scrollport it sits past the pane's bottom edge.
  await openSnippet(page)
  await replaceSnippet(page, longTableSnippet(false))
  await compileSnippet(page)
  await openShowcaseTab(page, 'Demo')
  const flowBand = stickyBand()
  await expect(flowBand).toHaveAttribute('data-table-pagination', 'flow')
  await expect(flowBand).not.toHaveCSS('position', 'sticky')
  await pane.evaluate(el => {
    el.scrollTop = 0
  })
  await expect
    .poll(async () => {
      const bandBox = await flowBand.boundingBox()
      return bandBox ? bandBox.y - (await paneBottom()) : -Infinity
    })
    .toBeGreaterThan(0)
})
