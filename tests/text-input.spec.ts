import { expect, test } from '@playwright/test'
import { editorContains, openShowcaseTab, replaceSnippet, showcaseDemo, showCodeToggle, snippetEditor } from './helpers'

// TextInput follows the converted showcase layout: the code toggle sits beside
// the component title, the props table appends an editable Value column, and a
// `clearable` field overlays a size-scaled clear cross on the field's own edge.
test('showcase: typing in the TextInput demo updates the open snippet', async ({ page }) => {
  await page.goto('/components/text-input')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const field = demo.getByRole('textbox', { name: 'Apply' })
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()
  await openShowcaseTab(page, 'Demo')

  // The page demo owns the panel and its bound value is script-local state, so
  // the typed value lands in the generated seed.
  await expect(page.locator('[data-showcase-live]')).toHaveCount(0)
  await field.fill('Ada')
  await expect
    .poll(() => editorContains(page, 'let value = $state("Ada")'), { timeout: 10000 })
    .toBe(true)
  await expect(page.locator('[data-showcase-live]')).toHaveCount(0)
})

test('showcase: the TextInput clearable cell adds a clear cross that empties the field', async ({ page }) => {
  await page.goto('/components/text-input')
  // Hydration binds the toggle and compile handlers; wait before interacting.
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const field = demo.getByRole('textbox', { name: 'Apply' })
  const clear = demo.getByRole('button', { name: 'Clear' })

  // Off by default, and an empty field shows no cross even once enabled.
  await expect(clear).toHaveCount(0)
  // Keyboard-toggle the Value checkbox from the keyboard.
  const clearableBox = page.getByRole('checkbox', { name: 'clearable value', exact: true })
  await clearableBox.focus()
  await page.keyboard.press('Space')
  await expect(clearableBox).toBeChecked()
  await expect(clear).toHaveCount(0)

  // The inside clear reserves its gutter up front, so the text area is the same
  // width empty and filled — no reflow when the first character is typed.
  const contentWidth = () =>
    field.evaluate(
      element =>
        element.clientWidth -
        parseFloat(getComputedStyle(element).paddingLeft) -
        parseFloat(getComputedStyle(element).paddingRight),
    )
  const emptyWidth = await contentWidth()

  // A value brings the cross in; the field keeps the typed text.
  await field.fill('hello')
  await expect(clear).toBeVisible()
  await expect(field).toHaveValue('hello')
  expect(await contentWidth()).toBeCloseTo(emptyWidth, 0)

  // Clicking the cross empties the bound value, removes the cross, and returns
  // focus to the field so the caret is ready for the next entry. The press must
  // not take focus first: on touch that would close and reopen the keyboard.
  await field.evaluate(element => {
    const tracked = element as HTMLInputElement & { blurs: number }
    tracked.blurs = 0
    element.addEventListener('focusout', () => {
      tracked.blurs += 1
    })
  })
  await clear.click()
  await expect(field).toHaveValue('')
  await expect(clear).toHaveCount(0)
  await expect(field).toBeFocused()
  expect(await field.evaluate(element => (element as HTMLInputElement & { blurs: number }).blurs)).toBe(0)
})

test('showcase: the TextInput trailer cell adds content outside the field', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/text-input')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)

  // A trailer cell adds content outside the field area.
  await page.getByRole('button', { name: 'Edit trailer' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit trailer' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.cm-content')).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, 'USD', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(demo.getByText('USD')).toBeVisible()
})

test.describe('touch pointers', () => {
  // `hasTouch` makes Chromium report `pointer: coarse`. The field used to bump
  // its own font to 16px there, so a phone rendered larger text and a smaller
  // clear cross than desktop; both now keep the size step's font.
  test.use({ hasTouch: true, viewport: { width: 640, height: 900 } })

  test('showcase: a text field keeps its desktop font on a touch pointer', async ({ page }) => {
    await page.goto('/components/text-input')
    await page.waitForLoadState('networkidle')
    await expect(showcaseDemo(page).getByRole('textbox', { name: 'Apply' })).toHaveCSS('font-size', '14px')
  })
})
