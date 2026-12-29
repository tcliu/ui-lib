import { expect, test } from '@playwright/test'
import { compileSnippet, editorContains, replaceSnippet, showCodeToggle, showcaseDemo, snippetEditor } from './helpers'

test('showcase: the Pagination trailing cell edits text through a dialog applied by the eye', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)

  // The dialog commits text and re-applies the eye, so the demo pins it.
  await page.getByRole('button', { name: 'Edit trailing' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit trailing' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '1–200 of 200', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(demo).toContainText('1–200 of 200')

  // Unapplying removes it again.
  await page.getByRole('button', { name: 'Unapply trailing' }).click()
  await expect(demo).not.toContainText('1–200 of 200')
})

test('showcase: the Pagination total Value cell edits the page count', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)

  await expect(demo.getByRole('button', { name: '20', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'total value', exact: true }).fill('35')
  await expect(demo.getByRole('button', { name: '20', exact: true })).toHaveCount(0)
  await expect(demo.getByRole('button', { name: '4', exact: true })).toBeVisible()
})

test('showcase: the Pagination currentPage Value cell jumps the demo', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const jump = demo.getByRole('textbox')

  await expect(jump).toHaveValue('3')
  const currentPageCell = page.getByRole('textbox', { name: 'currentPage value', exact: true })
  await currentPageCell.click()
  await currentPageCell.fill('7')
  await expect(jump).toHaveValue('7')
})

// The active page cell is the jump field: it must be the same box as a page
// button holding the same text — square at one digit, wider only when its own
// label needs the room — with the accent color as the only styling difference.
test('showcase: pagination page cells are square and grow only for wider text', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const jump = demo.getByRole('textbox')
  const oneDigit = demo.getByRole('button', { name: '1', exact: true })
  const twoDigits = demo.getByRole('button', { name: '20', exact: true })

  const square = await jump.boundingBox()
  const oneBox = await oneDigit.boundingBox()
  expect(square).not.toBeNull()
  expect(square!.width).toBe(square!.height)
  expect(square!.width).toBeCloseTo(oneBox!.width, 0)

  // Same box metrics as a page button; only the accent (and the caret) differ.
  const metrics = await Promise.all(
    [jump, oneDigit].map(locator =>
      locator.evaluate(node => {
        const style = getComputedStyle(node)
        return [
          style.height,
          style.paddingLeft,
          style.paddingRight,
          style.borderRadius,
          style.borderWidth,
          style.fontSize,
          style.fontWeight,
        ].join('|')
      }),
    ),
  )
  expect(metrics[0]).toBe(metrics[1])

  // Typing a second digit widens the cell to a two-digit page button's box.
  const twoBox = await twoDigits.boundingBox()
  await jump.fill('12')
  await expect.poll(async () => (await jump.boundingBox())?.width ?? 0).toBeGreaterThan(square!.width)
  expect(Math.abs((await jump.boundingBox())!.width - twoBox!.width)).toBeLessThanOrEqual(1)
})

test('showcase: clicking the active page field puts the caret at the end', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  // Two digits, so the clicked position (the start) differs from the end.
  const currentPageCell = page.getByRole('textbox', { name: 'currentPage value', exact: true })
  await currentPageCell.click()
  await currentPageCell.fill('12')
  const jump = demo.getByRole('textbox')
  await expect(jump).toHaveValue('12')

  // Focus, then click inside the left padding: the browser would put the caret
  // at the start, the field moves it after the value.
  await jump.click()
  await jump.click({ position: { x: 3, y: 8 } })
  await expect
    .poll(() => jump.evaluate(element => (element as HTMLInputElement).selectionStart))
    .toBe(2)
})

test('showcase: the Pagination pageSize Value cell resizes the demo pages', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)

  await expect(demo.getByRole('button', { name: '20', exact: true })).toBeVisible()
  await expect(demo.getByRole('textbox', { name: 'Current page' })).toHaveValue('3')
  const pageSizeCell = page.getByRole('textbox', { name: 'pageSize value', exact: true })
  await pageSizeCell.click()
  await pageSizeCell.fill('25')
  await expect(demo.getByRole('button', { name: '20', exact: true })).toHaveCount(0)
  await expect(demo.getByRole('button', { name: '8', exact: true })).toBeVisible()
  // A pageSize commit resets the active page to 1.
  await expect(demo.getByRole('textbox', { name: 'Current page' })).toHaveValue('1')
  await expect(page.getByRole('textbox', { name: 'currentPage value', exact: true })).toHaveValue('1')
})

test('showcase: selecting All updates the pageSize row and resets to page 1', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const pageSizeCell = page.getByRole('textbox', { name: 'pageSize value', exact: true })
  const currentPageCell = page.getByRole('textbox', { name: 'currentPage value', exact: true })
  const pageSize = demo.getByRole('combobox', { name: 'Page size' })
  const jump = demo.getByRole('textbox', { name: 'Current page' })

  await expect(jump).toHaveValue('3')
  await pageSize.click()
  await page.getByRole('option', { name: 'All', exact: true }).click()
  await expect(pageSize).toHaveText('All')
  await expect(pageSizeCell).toHaveValue('all')
  await expect(currentPageCell).toHaveValue('1')
  await expect(jump).toHaveValue('1')
  await expect(demo.getByRole('button', { name: 'Next page' })).toBeDisabled()

  // Editing the row back to numbers still works and resets the page again.
  await pageSizeCell.click()
  await pageSizeCell.fill('25')
  await expect(pageSize).toHaveText('25')
  await expect(demo.getByRole('button', { name: '8', exact: true })).toBeVisible()
  await currentPageCell.click()
  await currentPageCell.fill('7')
  await expect(jump).toHaveValue('7')
  await pageSizeCell.click()
  await pageSizeCell.fill('50')
  await expect(jump).toHaveValue('1')
  await expect(currentPageCell).toHaveValue('1')

  // Invalid inputs (wrong case, non-integer, zero) leave the last valid size.
  await pageSizeCell.fill('ALL')
  await pageSizeCell.fill('2.5')
  await pageSizeCell.fill('0')
  await expect(pageSize).toHaveText('50')
})

test('showcase: the live Show-code preview follows an All selection', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const pageSizeCell = page.getByRole('textbox', { name: 'pageSize value', exact: true })
  const currentPageCell = page.getByRole('textbox', { name: 'currentPage value', exact: true })
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible({ timeout: 15000 })
  await compileSnippet(page)

  const pageSize = demo.getByRole('combobox', { name: 'Page size' })
  await expect(pageSize).toHaveText('10')
  await pageSize.click()
  await page.getByRole('option', { name: 'All', exact: true }).click()

  // Selecting All in the live snippet updates page state, and the scope refresh
  // recompiles the live preview with pageSize 'all' and currentPage 1.
  await expect(pageSize).toHaveText('All')
  await expect(demo.getByRole('textbox', { name: 'Current page' })).toHaveValue('1')
  await expect(pageSizeCell).toHaveValue('all')
  await expect(currentPageCell).toHaveValue('1')
})

// A WebKit click does not focus a button, so the panel must take the arrow keys
// itself: a click that leaves focus on the document still moves the highlight
// instead of scrolling the page behind the open list.
test('showcase: a mouse-opened page-size panel owns the arrow keys', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const pageSize = demo.getByRole('combobox', { name: 'Page size' })

  // Dispatch a click without the browser's focus side effect (the WebKit
  // behavior), then assert the control took focus and the arrow moved the row.
  await pageSize.dispatchEvent('click')
  await expect(pageSize).toHaveAttribute('aria-expanded', 'true')
  await expect(pageSize).toBeFocused()
  const before = await pageSize.getAttribute('aria-activedescendant')
  expect(before).not.toBeNull()

  await page.keyboard.press('ArrowDown')
  await expect
    .poll(() => pageSize.getAttribute('aria-activedescendant'))
    .not.toBe(before)
  await expect(pageSize).toHaveAttribute('aria-expanded', 'true')
})

// The labels JSON dialog round-trips every facet it presents: committing an
// override shows it in the demo and the snippet, and malformed JSON rejects
// the commit instead of applying it.
test('showcase: the Pagination labels editor updates the demo and snippet', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const editLabels = page.getByRole('button', { name: 'Edit labels' })

  // Dialog -> demo + snippet: a previous-label override renames the button
  // and lands verbatim in the editor.
  await editLabels.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.cm-content')).toBeVisible()
  await replaceSnippet(page, '{\n  "previous": "Back-123"\n}', dialog)
  await expect(dialog.locator('.cm-content')).toContainText('Back-123')
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Back-123' })).toBeVisible()
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'previous: "Back-123"')).toBe(true)

  // Malformed JSON rejects the commit: OK disables with guidance, and Reset
  // restores the committable draft.
  await editLabels.click()
  await expect(dialog.locator('.cm-content')).toBeVisible()
  await replaceSnippet(page, 'not json', dialog)
  await expect(dialog.getByRole('button', { name: 'OK', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'OK', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

// The compact variant replaces the numbered blocks with a previous/next pair
// around one "Page X of Y" summary and drops the page-size selector.
test('showcase: the Pagination variant Value cell switches to the compact summary', async ({ page }) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'compact' }).click()

  await expect(demo).toContainText('Page 3 of 20')
  await expect(demo.getByRole('button', { name: '20', exact: true })).toHaveCount(0)
  await expect(demo.getByRole('combobox', { name: 'Page size' })).toHaveCount(0)

  // Back to the default numbered blocks restores the page buttons and selector.
  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'numbered' }).click()
  await expect(demo.getByRole('button', { name: '20', exact: true })).toBeVisible()
  await expect(demo.getByRole('combobox', { name: 'Page size' })).toBeVisible()
})

test('showcase: pagination page controls distinguish keyboard focus from hover', async ({
  page,
}) => {
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')
  // Compare settled computed colors without waiting out the transition.
  await page.addStyleTag({ content: '* { transition-duration: 0s !important; }' })
  const demo = showcaseDemo(page)
  const pageButton = demo.getByRole('button', { name: '1', exact: true })
  const jump = demo.getByRole('textbox', { name: 'Current page' })
  const previous = demo.getByRole('button', { name: 'Previous page' })
  const next = demo.getByRole('button', { name: 'Next page' })
  const pageSize = demo.getByRole('combobox', { name: 'Page size' })
  const colors = (locator: typeof pageButton) =>
    locator.evaluate(element => {
      const style = getComputedStyle(element)
      return {
        border: style.borderTopColor,
        background: style.backgroundColor,
        text: style.color,
      }
    })

  const controls = [pageButton, jump, previous, next, pageSize]
  const rest = await colors(pageButton)
  for (const control of controls) {
    const controlRest = await colors(control)
    expect(controlRest.border).toBe(rest.border)
    expect(controlRest.background).toBe(rest.background)
    // The active jump field carries the cyan accent at rest; the page blocks
    // and page-size select share the neutral slate label.
    if (control === jump) {
      expect(controlRest.text).not.toBe(rest.text)
    } else {
      expect(controlRest.text).toBe(rest.text)
    }
  }

  for (const control of controls) {
    const controlRest = await colors(control)
    await control.hover()
    const hover = await colors(control)
    expect(hover.border).not.toBe(controlRest.border)
    expect(hover.background).not.toBe(controlRest.background)
    // Hover stays neutral: it never borrows the cyan focus text treatment.
    expect(hover.text).toBe(controlRest.text)

    await page.mouse.move(0, 0)
    await expect.poll(async () => (await colors(control)).border).toBe(controlRest.border)

    // Programmatic focus plus a Tab round-trip puts the control into keyboard
    // focus-visible modality.
    await control.evaluate(element => (element as HTMLElement).focus())
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(control).toBeFocused()
    await expect.poll(() => control.evaluate(element => element.matches(':focus-visible'))).toBe(true)
    const focused = await colors(control)
    expect(focused.border).not.toBe(controlRest.border)
    expect(focused.border).not.toBe(hover.border)
    // The page blocks and arrows also shift their label to cyan on focus;
    // the jump field and page-size select keep their resting text color.
    if (control === pageButton || control === previous || control === next) {
      expect(focused.text).not.toBe(controlRest.text)
    }
  }
})

test('showcase: the Pagination labels eye applies and unapplies the map', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/pagination')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Commit a previous-label override through the dialog.
  await page.getByRole('button', { name: 'Edit labels' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.cm-content')).toBeVisible()
  await replaceSnippet(page, '{\n  "previous": "Back-123"\n}', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Back-123' })).toBeVisible()

  // Unapplying drops the map (the i18n label renders); re-applying restores it.
  await page.getByRole('button', { name: 'Unapply labels' }).click()
  await expect(demo.getByRole('button', { name: 'Back-123' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Apply labels' }).click()
  await expect(demo.getByRole('button', { name: 'Back-123' })).toBeVisible()
})
