import { expect, test } from '@playwright/test'
import {
  closeSnippet,
  editorContains,
  openShowcaseTab,
  openSnippet,
  replaceSnippet,
  showcaseDemo,
  showcaseProps,
  snippetEditor,
} from './helpers'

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
  const statusCell = section.locator('tbody td', { hasText: 'Active' }).first()
  await search.fill('Viewer')
  await expect(section.locator('tbody tr')).toHaveCount(1)
  await search.fill('')
  await expect(section.locator('tbody tr')).toHaveCount(20)
  await section.getByRole('button', { name: 'Choose columns' }).click()
  // The panel is portaled to the body by positionPanel, so it is no longer a
  // descendant of the section; select it by role instead.
  const panel = page.locator('.panel[role="group"]')
  await expect(panel).toBeVisible()
  // The panel drops below the trigger, fully inside the viewport.
  const inViewport = await panel.evaluate(el => {
    const r = el.getBoundingClientRect()
    return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
  })
  expect(inViewport).toBe(true)
  await panel.locator('label', { hasText: 'Status' }).click()
  await expect(statusCell).toHaveCount(0)
  await section.getByRole('button', { name: 'Reset columns' }).click()
  await expect(section.locator('tbody td', { hasText: 'Active' }).first()).toBeVisible()

  // Resizable columns are off by default; the settings panel enables them.
  await expect(section.getByRole('button', { name: /^Resize / })).toHaveCount(0)

  // The row total rides at the pagination row's right edge.
  await expect(section.getByRole('navigation').getByText('75 rows')).toBeVisible()
})

test('showcase: DataTable Value cells drive the demo table', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  // The converted page drives every override through the props table's Value
  // cells; the demo lives in the `[data-showcase-demo]` hook.
  const demo = showcaseDemo(page)

  // Pristine: search visible, no selection column.
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toBeVisible()
  await expect(demo.locator('tbody input[type="checkbox"]')).toHaveCount(0)

  // The selectable Value cell (default off) adds the row checkboxes. Its input
  // is clipped, so toggle from the keyboard like a keyboard user would.
  await openShowcaseTab(page, 'Props')
  const selectableBox = page.getByRole('checkbox', { name: 'selectable value' })
  await selectableBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody input[type="checkbox"]')).toHaveCount(20)

  // Clearing it back restores the pristine table.
  await openShowcaseTab(page, 'Props')
  await selectableBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody input[type="checkbox"]')).toHaveCount(0)

  // Placeholder text flows into the demo and the regenerated snippet source.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('textbox', { name: 'searchPlaceholder value', exact: true }).fill('Find rows')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toHaveAttribute(
    'placeholder',
    'Find rows',
  )
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'searchPlaceholder="Find rows"')).toBe(true)
  await closeSnippet(page)

  // Reset returns every field to unset (the localized search placeholder).
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(demo.getByRole('searchbox', { name: 'Search' })).toHaveAttribute(
    'placeholder',
    'Search...',
  )
})

test('showcase: the data-table demo stage has no resize handle', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  await expect(demo).toBeVisible()
  await expect(demo.locator('[role="separator"]')).toHaveCount(0)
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
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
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

  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')

  // Invalid JSON blocks OK behind an inline error.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit rows' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit rows' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  const ok = dialog.getByRole('button', { name: 'OK', exact: true })
  await replaceSnippet(page, 'nope', dialog)
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(ok).toBeDisabled()

  // A valid list applies on OK and the demo follows it.
  await replaceSnippet(page, '[{"id": "t1", "name": "Test row", "status": "Active", "owner": "Avery Chen", "region": "EMEA", "updated": "2026-01-01", "amount": "$1.00", "notes": "Ready"}]', dialog)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await ok.click()
  await expect(dialog).toHaveCount(0)
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr')).toHaveCount(1)
  await expect(demo.locator('tbody tr').first()).toContainText('Test row')

  // Reset restores the default rows.
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')
})

test('showcase: the DataTable chooserColumns dialog drives column visibility', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit chooserColumns' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit chooserColumns' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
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

test('showcase: the DataTable sortKey and sortDirection Value cells drive sorting', async ({
  page,
}) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Unset renders insertion order (Catalog first).
  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')

  // sortKey=name sorts ascending (Access first); desc flips it (Workflows first).
  await openShowcaseTab(page, 'Props')
  await page.getByRole('textbox', { name: 'sortKey value', exact: true }).fill('name')
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr').first()).toContainText('Access')
  await openShowcaseTab(page, 'Props')
  const direction = page.getByRole('combobox', { name: 'sortDirection value' })
  await direction.press('ArrowDown')
  await page.getByRole('option', { name: 'desc' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr').first()).toContainText('Workflows')

  // Clearing sortKey restores insertion order.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Clear sortKey' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')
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
  await expect(rowsDialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '[{"id": "t1", "name": "Test row", "status": "Active", "owner": "Avery Chen", "region": "EMEA", "updated": "2026-01-01", "amount": "$1.00", "notes": "Ready"}]', rowsDialog)
  await rowsDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr').first()).toContainText('Test row')

  // Unapplying resets to the default rows.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Unapply rows' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')

  // Committing searchKeys applies the eye; unapplying omits the prop.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Edit searchKeys' }).click()
  const keysDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit searchKeys' }) })
  await expect(keysDialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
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
  const handles = demo.getByRole('button', { name: /^Resize / })
  await expect(handles).toHaveCount(8)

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
  await expect
    .poll(async () => Math.abs((await selectHeader.boundingBox())!.x - viewportLeft))
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () =>
      Math.abs((await firstHeader.boundingBox())!.x - (viewportLeft + selectWidth)),
    )
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () =>
      Math.abs((await firstBodyCell.boundingBox())!.x - (viewportLeft + selectWidth)),
    )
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
  const leftPad = await scrollport.evaluate(el =>
    Number.parseFloat(getComputedStyle(el).scrollPaddingInlineStart),
  )
  const rightPad = await scrollport.evaluate(el =>
    Number.parseFloat(getComputedStyle(el).scrollPaddingInlineEnd),
  )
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

test('showcase: the DataTable scrollport is the size container for container-unit columns', async ({
  page,
}) => {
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
  await expect
    .poll(async () => Math.abs((await firstHeader.boundingBox())!.x - viewportLeft))
    .toBeLessThanOrEqual(2)
  await expect
    .poll(async () => Math.abs((await firstBodyCell.boundingBox())!.x - viewportLeft))
    .toBeLessThanOrEqual(2)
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

test('showcase: DataTable sticky columns hold in the split header band', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Fill height implies the fixed header band: the header lives in its own
  // table outside the body scrollport, and the band mirrors its scroll.
  await openShowcaseTab(page, 'Props')
  const fillHeightBox = page.getByRole('checkbox', { name: 'fillHeight value' })
  await fillHeightBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  const tables = demo.getByRole('table')
  await expect(tables).toHaveCount(2)

  const headerTable = tables.first()
  const bodyTable = tables.nth(1)
  const bodyScrollport = demo.locator('[data-table-scroll]').first()
  const headerId = headerTable.getByRole('columnheader', { name: 'ID' })
  const bodyId = bodyTable.getByRole('row').first().getByRole('cell').first()
  const headerNotes = headerTable.getByRole('columnheader', { name: 'Notes' })
  const bodyNotes = bodyTable.getByRole('row').first().getByRole('cell').last()
  await expect(headerId).toHaveCSS('position', 'sticky')
  await expect(bodyId).toHaveCSS('position', 'sticky')
  await expect(headerNotes).toHaveCSS('position', 'sticky')
  await expect(headerNotes).toHaveCSS('z-index', '20')
  await expect(bodyNotes).toHaveCSS('position', 'sticky')

  const pinnedX = (await headerId.boundingBox())!.x
  await bodyScrollport.evaluate(el => {
    el.scrollLeft = 200
  })
  // The header band mirrors the body's scroll, so both pinned cells keep the
  // band's left edge.
  await expect.poll(async () => Math.abs((await headerId.boundingBox())!.x - pinnedX)).toBeLessThanOrEqual(2)
  await expect.poll(async () => Math.abs((await bodyId.boundingBox())!.x - pinnedX)).toBeLessThanOrEqual(2)
})

test('showcase: the DataTable searchKeys cell narrows the searched columns', async ({
  page,
  context,
}) => {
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
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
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

  // Off by default: the demo declares filterable columns but no triggers.
  await expect(demo.getByRole('button', { name: 'Filter Status' })).toHaveCount(0)

  // The columnFilters Value cell (its input is clipped, so toggle from the
  // keyboard) turns the triggers on.
  await openShowcaseTab(page, 'Props')
  const columnFiltersBox = page.getByRole('checkbox', { name: 'columnFilters value' })
  await columnFiltersBox.focus()
  await page.keyboard.press('Space')
  await openShowcaseTab(page, 'Demo')
  const statusFilter = demo.getByRole('button', { name: 'Filter Status' })
  await expect(statusFilter).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Filter Name' })).toBeVisible()

  // The sort arrows stay visible without hovering.
  await expect(demo.getByRole('button', { name: 'Sort Name ascending' })).toBeVisible()
  await expect(demo.getByRole('button', { name: 'Sort Name descending' })).toBeVisible()

  // The trigger opens a portalled panel whose input takes focus.
  await statusFilter.click()
  const panel = page.locator('[role="group"]', { has: page.getByRole('combobox', { name: 'Filter Status' }) })
  await expect(panel).toBeVisible()
  const input = panel.getByRole('combobox', { name: 'Filter Status' })
  await expect(input).toBeFocused()

  // A custom typed value narrows the caller's pipeline and its row total.
  await input.fill('Active')
  await expect(demo.getByRole('navigation').getByText('50 rows')).toBeVisible()
  await expect(demo.locator('tbody tr')).toHaveCount(20)

  // Clearing every filter restores the full set.
  await demo.getByRole('button', { name: 'Clear filters' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()

  // The Name column suggests its own values; picking one filters to it and
  // leaves the filter panel open.
  await demo.getByRole('button', { name: 'Filter Name' }).click()
  const nameInput = page.locator('[role="group"]').getByRole('combobox', { name: 'Filter Name' })
  await nameInput.click()
  await page.getByRole('option', { name: 'Catalog', exact: true }).click()
  await expect(demo.getByRole('navigation').getByText('1 rows')).toBeVisible()
  await expect(demo.locator('tbody tr').first()).toContainText('Catalog')

  // The per-column clear empties that filter only.
  await page.locator('[role="group"]').getByRole('button', { name: 'Clear Name' }).click()
  await expect(demo.getByRole('navigation').getByText('75 rows')).toBeVisible()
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
  const bottomOf = (locator: typeof props) =>
    locator.evaluate(el => Math.round(el.getBoundingClientRect().bottom))
  const bodyHeight = () =>
    scrollport.evaluate(el => Math.round(el.getBoundingClientRect().height))
  const bodyScrolls = () =>
    scrollport.evaluate(el => el.scrollHeight > el.clientHeight)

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
