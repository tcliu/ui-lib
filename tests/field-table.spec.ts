import { expect, test } from '@playwright/test'
import {
  dismissPicker,
  editorContains,
  headerReset,
  openShowcaseTab,
  replaceSnippet,
  showcaseDemo,
  showcaseProps,
} from './helpers'

test('showcase: FieldTable demo edits sample values through built-in editors', async ({ page }) => {
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Each editor kind renders in the demo's Value column.
  await expect(demo.getByRole('textbox', { name: 'name value' })).toBeVisible()
  await expect(demo.getByRole('combobox', { name: 'role value' })).toBeVisible()
  await expect(demo.getByRole('checkbox', { name: 'active value' })).toBeVisible()

  // Typing in the sample text editor updates the row.
  await demo.getByRole('textbox', { name: 'name value' }).fill('Ada')
  await expect(demo.getByRole('textbox', { name: 'name value' })).toHaveValue('Ada')
})

test('showcase: the FieldTable headers cell edits JSON through a dialog', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const firstHeader = demo.getByRole('columnheader').first()
  await expect(firstHeader).toHaveText('Prop')

  // The `headers` prop is a plain object, so it edits through a JSON dialog
  // in the props table's Value column.
  await page.getByRole('button', { name: 'Edit headers' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit headers' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  const ok = dialog.getByRole('button', { name: 'OK', exact: true })

  // Invalid JSON blocks OK behind an inline error.
  await replaceSnippet(page, 'nope', dialog)
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(ok).toBeDisabled()

  // A valid object applies on OK and the demo follows it.
  await replaceSnippet(page, JSON.stringify(
      { prop: 'Field', type: 'Kind', default: 'Fallback', value: 'Entry', note: 'Remarks' },
      null,
      2,
    ), dialog)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await ok.click()
  await expect(dialog).toHaveCount(0)
  await expect(firstHeader).toHaveText('Field')

  await headerReset(page).click()
  await expect(firstHeader).toHaveText('Prop')
})

test('showcase: FieldTable dialog rows open and commit through the built-in editor', async ({ page }) => {
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  await demo.getByRole('button', { name: 'Edit notes' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('showcase: the FieldTable headers eye omits and the notes eye resets', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const firstHeader = demo.getByRole('columnheader').first()

  // Commit custom headers through the dialog.
  await page.getByRole('button', { name: 'Edit headers' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit headers' })
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, JSON.stringify(
      { prop: 'Field', type: 'Kind', default: 'Fallback', value: 'Entry', note: 'Remarks' },
      null,
      2,
    ), dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(firstHeader).toHaveText('Field')

  // Unapplying omits the object; the columns keep their default labels.
  await page.getByRole('button', { name: 'Unapply headers' }).click()
  await expect(firstHeader).toHaveText('Prop')

  // The notes eye resets the sample text instead of omitting: commit a note,
  // then unapply the eye and reopen the dialog. A reset reverts the seed to the
  // row default, while an omit-style eye would preserve the committed text.
  await page.getByRole('button', { name: 'Edit notes' }).click()
  const notesDialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit notes' }) })
  await expect(notesDialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, 'Note-123', notesDialog)
  await notesDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(notesDialog).toHaveCount(0)

  await page.getByRole('button', { name: 'Unapply notes' }).click()
  await page.getByRole('button', { name: 'Edit notes' }).click()
  const resetDialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit notes' }) })
  await expect(resetDialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  expect(await editorContains(page, 'Note-123', resetDialog)).toBe(false)
  await resetDialog.getByRole('button', { name: 'Close', exact: true }).click()

  // Re-applying the eye re-applies the required row with its reset default; it
  // does not resurrect the committed text.
  await page.getByRole('button', { name: 'Apply notes' }).click()
  await expect(page.getByRole('button', { name: 'Unapply notes' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit notes' }).click()
  const reappliedDialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit notes' }) })
  await expect(reappliedDialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  expect(await editorContains(page, 'Note-123', reappliedDialog)).toBe(false)
  await reappliedDialog.getByRole('button', { name: 'Close', exact: true }).click()
})

test('showcase: the props table filters by Prop, Type, and Default', async ({ page }) => {
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  const props = showcaseProps(page)
  const rows = props.getByRole('row').filter({ has: page.getByRole('cell') })

  await expect(props.getByRole('button', { name: 'Filter Prop' })).toBeVisible()
  await expect(props.getByRole('button', { name: 'Filter Type' })).toBeVisible()
  await expect(props.getByRole('button', { name: 'Filter Default' })).toBeVisible()
  await expect(props.getByRole('button', { name: 'Filter Notes' })).toHaveCount(0)
  await expect(props.getByRole('button', { name: 'Clear filters' })).toHaveCount(0)

  async function filterColumn(column: string, text: string, expected: string) {
    await props.getByRole('button', { name: `Filter ${column}` }).click()
    const panel = page.locator('[role="group"]', { has: page.getByRole('combobox', { name: `Filter ${column}` }) })
    await panel.getByRole('combobox', { name: `Filter ${column}` }).fill(text)
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText(expected)
    await panel.getByRole('button', { name: `Clear ${column}` }).click()
    await expect(rows).toHaveCount(6)
    await props.getByRole('button', { name: `Filter ${column}` }).click()
  }

  await filterColumn('Prop', 'headers', 'FieldTableHeaders?')
  await filterColumn('Type', 'FieldConfig[]', 'fields')
  // The Default column matches the row's `defaultValue`, not the column key.
  await filterColumn('Default', 'md', 'size')
})

test('showcase: the props table Value cell wraps its controls clear of the Note column on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')
  await dismissPicker(page)
  await openShowcaseTab(page, 'Props')

  const props = showcaseProps(page)
  const note = props.getByText('Editor and action scale; numbers are icon-scale pixels interpolated between the steps.')
  const trigger = props.getByRole('combobox', { name: 'size value' })
  const eye = props.getByRole('button', { name: 'Apply size' })
  const undo = props.getByRole('button', { name: 'Undo size' })
  const redo = props.getByRole('button', { name: 'Redo size' })
  const reset = props.getByRole('button', { name: 'Reset size' })
  await expect(trigger).toBeVisible()
  await expect(eye).toBeVisible()
  await expect(undo).toBeVisible()
  await expect(redo).toBeVisible()
  await expect(reset).toBeVisible()

  const [noteBox, triggerBox, eyeBox, undoBox, redoBox, resetBox] = await Promise.all([
    note.boundingBox(),
    trigger.boundingBox(),
    eye.boundingBox(),
    undo.boundingBox(),
    redo.boundingBox(),
    reset.boundingBox(),
  ])
  expect(noteBox).not.toBeNull()
  const boxes = [triggerBox, eyeBox, undoBox, redoBox, resetBox]
  for (const box of boxes) {
    expect(box).not.toBeNull()
    // The Note cell's text starts at its column edge, so every Value control
    // must end to its left instead of painting over the Note column.
    expect(box!.x + box!.width).toBeLessThanOrEqual(noteBox!.x + 0.5)
  }
  // Wrapped controls stack clear of each other too.
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!
      const b = boxes[j]!
      const overlaps = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
      expect(overlaps).toBe(false)
    }
  }
})

test('showcase: the FieldTable ratios row drives the rendered cell padding', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/field-table')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const cell = demo.getByRole('cell').first()
  // md = 16px dimension: cellPadX 0.75 / cellPadY 0.5 render 12/8px padding.
  await expect(cell).toHaveCSS('padding-right', '12px')
  await expect(cell).toHaveCSS('padding-top', '8px')

  await page.getByRole('button', { name: 'Edit ratios' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit ratios' })
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{"cellPadX":1.5,"cellPadY":1}', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()

  // Committing applies the eye and the demo cells take the overridden padding.
  await expect(cell).toHaveCSS('padding-right', '24px')
  await expect(cell).toHaveCSS('padding-top', '16px')

  await page.getByRole('button', { name: 'Unapply ratios' }).click()
  await expect(cell).toHaveCSS('padding-right', '12px')
  await expect(cell).toHaveCSS('padding-top', '8px')
})
