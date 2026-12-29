import { expect, test } from '@playwright/test'
import { headerRedo, headerReset, headerUndo, showcaseDemo, showcaseProps, showcaseTitlebar } from './helpers'

test('showcase: the title row orders Undo, Redo, Reset after Show code and restores prop edits', async ({ page }) => {
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')

  const labels = await showcaseTitlebar(page)
    .getByRole('button')
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))
  expect(labels).toEqual(['Show code', 'Undo', 'Redo', 'Reset'])

  const undo = headerUndo(page)
  const redo = headerRedo(page)
  const reset = headerReset(page)
  await expect(undo).toBeDisabled()
  await expect(redo).toBeDisabled()
  await expect(reset).toBeEnabled()

  await page.getByRole('checkbox', { name: 'disabled value', exact: true }).check({ force: true })
  const demoButton = showcaseDemo(page).getByRole('button', { name: /^Apply/ })
  await expect(demoButton).toBeDisabled()
  await expect(undo).toBeEnabled()

  await undo.click()
  await expect(demoButton).toBeEnabled()
  await expect(undo).toBeDisabled()
  await expect(redo).toBeEnabled()

  await redo.click()
  await expect(demoButton).toBeDisabled()
  await expect(redo).toBeDisabled()
})

test('showcase: Reset is an undoable step and a no-op Reset leaves history untouched', async ({ page }) => {
  await page.goto('/components/checkbox')
  await page.waitForLoadState('networkidle')

  const demoCheckbox = showcaseDemo(page).getByRole('checkbox', { name: 'Apply', exact: true })
  await page.getByRole('checkbox', { name: 'disabled value', exact: true }).check({ force: true })
  await expect(demoCheckbox).toBeDisabled()

  await headerReset(page).click()
  await expect(demoCheckbox).toBeEnabled()
  // A second Reset changes nothing, so the pending Undo still reverts the edit.
  await headerReset(page).click()
  await expect(demoCheckbox).toBeEnabled()

  await headerUndo(page).click()
  await expect(demoCheckbox).toBeDisabled()
  await headerRedo(page).click()
  await expect(demoCheckbox).toBeEnabled()
})

test('showcase: per-prop actions undo, redo, and reset one row without touching other props', async ({ page }) => {
  await page.goto('/components/checkbox')
  await page.waitForLoadState('networkidle')

  const props = showcaseProps(page)
  const demoCheckbox = showcaseDemo(page).getByRole('checkbox').first()
  const disabledValue = page.getByRole('checkbox', { name: 'disabled value', exact: true })
  const nameValue = page.getByRole('textbox', { name: 'name value', exact: true })
  const undoDisabled = props.getByRole('button', { name: 'Undo disabled', exact: true })
  const redoDisabled = props.getByRole('button', { name: 'Redo disabled', exact: true })
  const resetDisabled = props.getByRole('button', { name: 'Reset disabled', exact: true })

  await expect(undoDisabled).toBeDisabled()
  await expect(redoDisabled).toBeDisabled()
  await expect(resetDisabled).toBeDisabled()

  await disabledValue.check({ force: true })
  await expect(demoCheckbox).toBeDisabled()
  await expect(undoDisabled).toBeEnabled()
  await expect(redoDisabled).toBeDisabled()
  await expect(resetDisabled).toBeEnabled()

  // A later edit to another prop stays out of this prop's stack.
  await nameValue.fill('renamed')
  await undoDisabled.click()
  await expect(demoCheckbox).toBeEnabled()
  await expect(nameValue).toHaveValue('renamed')
  await expect(undoDisabled).toBeDisabled()
  await expect(redoDisabled).toBeEnabled()
  await expect(resetDisabled).toBeDisabled()

  await redoDisabled.click()
  await expect(demoCheckbox).toBeDisabled()
  await resetDisabled.click()
  await expect(demoCheckbox).toBeEnabled()
  await expect(nameValue).toHaveValue('renamed')
  await expect(resetDisabled).toBeDisabled()
  // Reset is itself an undoable step on the prop stack.
  await expect(undoDisabled).toBeEnabled()
  await undoDisabled.click()
  await expect(demoCheckbox).toBeDisabled()
})

test('showcase: keyboard shortcuts undo/redo outside inputs and skip focused text fields', async ({ page }) => {
  await page.goto('/components/checkbox')
  await page.waitForLoadState('networkidle')

  const demoCheckbox = showcaseDemo(page).getByRole('checkbox').first()
  const disabledBox = page.getByRole('checkbox', { name: 'disabled value', exact: true })
  await disabledBox.check({ force: true })
  await expect(demoCheckbox).toBeDisabled()

  // Non-text controls keep page shortcuts: undo/redo work while the checkbox
  // itself holds focus.
  await disabledBox.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(demoCheckbox).toBeEnabled()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(demoCheckbox).toBeDisabled()

  // A focused text field keeps its own undo: the page history stays put.
  const nameValue = page.getByRole('textbox', { name: 'name value', exact: true })
  await nameValue.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(demoCheckbox).toBeDisabled()

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.keyboard.press('ControlOrMeta+z')
  await expect(demoCheckbox).toBeEnabled()
  await page.keyboard.press('Control+y')
  await expect(demoCheckbox).toBeDisabled()
})

test('showcase: history restores separate page state on the Splitter page', async ({ page }) => {
  await page.goto('/components/splitter')
  await page.waitForLoadState('networkidle')

  const separator = showcaseDemo(page).getByRole('separator', { name: 'Resize', exact: true })
  await expect(separator).toHaveAttribute('aria-valuenow', '160')

  const value = page.getByRole('textbox', { name: 'value value', exact: true })
  await value.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('200')
  await expect(separator).toHaveAttribute('aria-valuenow', '200')

  await headerUndo(page).click()
  await expect(separator).toHaveAttribute('aria-valuenow', '160')
  await headerRedo(page).click()
  await expect(separator).toHaveAttribute('aria-valuenow', '200')
})

test('showcase: history restores Set-backed DataTable state', async ({ page }) => {
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')

  const section = showcaseDemo(page)
  const activeStatusCells = section.getByRole('cell', { name: 'Active', exact: true })
  const statusCell = activeStatusCells.first()
  await expect(statusCell).toBeVisible()

  await section.getByRole('button', { name: 'Choose columns', exact: true }).click()
  const panel = page.getByRole('group', { name: 'Choose columns', exact: true })
  await expect(panel).toBeVisible()
  const statusToggle = panel.getByRole('checkbox', { name: 'Status', exact: true })
  await statusToggle.focus()
  await page.keyboard.press('Space')
  await expect(activeStatusCells).toHaveCount(0)
  await page.keyboard.press('Escape')

  await headerUndo(page).click()
  await expect(statusCell).toBeVisible()
  await headerRedo(page).click()
  await expect(activeStatusCells).toHaveCount(0)

  // Reset restores the hidden-column set too and is itself undoable.
  await headerReset(page).click()
  await expect(statusCell).toBeVisible()
  await headerUndo(page).click()
  await expect(activeStatusCells).toHaveCount(0)
  await headerRedo(page).click()
  await expect(statusCell).toBeVisible()
})
