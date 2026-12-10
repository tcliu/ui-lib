import { expect, test } from '@playwright/test'
import { compileSnippet, editorContains, showcaseDemo, showCodeToggle, snippetEditor } from './helpers'

test('showcase: the Tabs ariaLabel Value cell renames the nav', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await expect(demo.getByRole('navigation')).toBeVisible()

  await page.getByRole('textbox', { name: 'ariaLabel value', exact: true }).fill('Custom tabs')
  await expect(demo.getByRole('navigation', { name: 'Custom tabs' })).toBeVisible()

  await page.getByRole('textbox', { name: 'ariaLabel value', exact: true }).fill('')
  await expect(demo.getByRole('navigation', { name: 'Custom tabs' })).toHaveCount(0)
})

test('showcase: the Tabs pathname Value cell switches the tabs to links', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await expect(demo.getByRole('link')).toHaveCount(0)

  await page.getByRole('textbox', { name: 'pathname value', exact: true }).fill('details')
  await expect(demo.getByRole('link')).toHaveCount(2)
  await expect(demo.locator('a[aria-current="page"]')).toHaveCount(1)

  await page.getByRole('textbox', { name: 'pathname value', exact: true }).fill('')
  await expect(demo.getByRole('link')).toHaveCount(0)
  await expect(demo.getByRole('button').first()).toBeVisible()
})

test('showcase: the Tabs size Value cell scales the tab bar', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('combobox', { name: 'size value' }).click()
  await page.getByRole('option', { name: 'lg' }).click()

  // lg = 18px dimension → a 15.75px label on the tab root.
  await expect(demo.locator('[style*="--tabs-font"]').first()).toHaveAttribute('style', /--tabs-font:\s*15\.75px/)
})

test('showcase: a wrapped toolbar drops below the strip, which keeps its padded baseline', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const nav = demo.getByRole('navigation', { name: 'Components' })
  const toolbar = demo.getByText('toolbar: shared state', { exact: true })

  // The baseline is a content-box background line on the full-width header row,
  // so a padded row keeps its horizontal insets and the toolbar above cannot
  // clip it.
  const headerRow = demo.locator('[data-tabs-header]')
  await expect(headerRow).toHaveCSS('background-clip', 'content-box')
  await expect(headerRow).toHaveCSS('background-size', '100% 1px')
  await expect(headerRow).toHaveCSS('background-image', /linear-gradient/)
  await expect(nav).toHaveCSS('border-bottom-width', '0px')

  const wideNav = await nav.boundingBox()
  const wideToolbar = await toolbar.boundingBox()
  expect(wideNav).not.toBeNull()
  expect(wideToolbar).not.toBeNull()
  // Wide: the toolbar shares the row and clears the baseline.
  expect(wideToolbar!.y + wideToolbar!.height).toBeLessThan(wideNav!.y + wideNav!.height - 2)

  // Narrow: the toolbar takes its own row instead of squeezing the tabs into a
  // stack, and it aligns to the strip's left edge when it wraps.
  await page.setViewportSize({ width: 340, height: 900 })
  const pickerToggle = page.getByRole('button', { name: 'Toggle component picker' })
  if ((await pickerToggle.getAttribute('aria-expanded')) === 'true') {
    await pickerToggle.click()
  }

  await expect
    .poll(async () => {
      const navBox = await nav.boundingBox()
      const toolbarBox = await toolbar.boundingBox()
      return !!navBox && !!toolbarBox && toolbarBox.y >= navBox.y + navBox.height - 1
    })
    .toBe(true)

  const narrowNav = await nav.boundingBox()
  const narrowToolbar = await toolbar.boundingBox()
  expect(narrowNav).not.toBeNull()
  expect(narrowToolbar).not.toBeNull()
  // The tabs stay on one line at the width where the toolbar wraps.
  expect(narrowNav!.height).toBeLessThanOrEqual(wideNav!.height + 1)
  expect(Math.abs(narrowToolbar!.x - narrowNav!.x)).toBeLessThanOrEqual(1)
})

test('showcase: the activePath Value cell controls the selection', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const pathField = page.getByRole('textbox', { name: 'activePath value', exact: true })

  // A compiled seed that omits the unapplied prop must keep the eye off instead
  // of staging an empty path back into the row.
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()
  await compileSnippet(page)
  await expect(page.getByRole('button', { name: 'Apply activePath', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Hide code', exact: true }).click()

  await pathField.fill('details')
  await expect(demo.getByRole('button', { name: 'Customized' })).toHaveAttribute('aria-pressed', 'true')
  await expect(demo.getByText('details content — shared state')).toBeVisible()

  // A click reports through onSelect, which writes the staged path back.
  await demo.getByRole('button', { name: 'Default' }).click()
  await expect(pathField).toHaveValue('overview')
  await expect(demo.getByRole('button', { name: 'Default' })).toHaveAttribute('aria-pressed', 'true')
})

test('showcase: the Tabs variant Value cell switches to the segmented pill row', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const activeTab = demo.getByRole('button', { name: 'Default', exact: true })

  // The default is the underline strip: a bottom accent on the active tab.
  await expect(activeTab).toHaveCSS('border-bottom-width', '2px')

  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'segmented' }).click()
  await expect(activeTab).toHaveCSS('border-bottom-width', '0px')
})

test('showcase: the Tabs variant Value cell stacks every pane without a strip', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('combobox', { name: 'variant value', exact: true }).click()
  await page.getByRole('option', { name: 'stacked' }).click()

  // No strip: the header row and its tab buttons disappear, and every pane
  // renders in one column instead of only the active one.
  await expect(demo.locator('[data-tabs-header]')).toHaveCount(0)
  await expect(demo.getByRole('button', { name: 'Default', exact: true })).toHaveCount(0)
  await expect(demo.getByText(/overview content/)).toBeVisible()
  await expect(demo.getByText(/details content/)).toBeVisible()
})

test('showcase: the Tabs keepMounted Value cell keeps the inactive pane mounted', async ({ page }) => {
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const overview = demo.getByText(/overview content/)
  const customized = demo.getByRole('button', { name: 'Customized', exact: true })
  const defaultTab = demo.getByRole('button', { name: 'Default', exact: true })

  // Default: switching away unmounts the first pane.
  await expect(overview).toBeVisible()
  await customized.click()
  await expect(overview).toHaveCount(0)
  await defaultTab.click()

  // Applying keepMounted renders both panes and hides the inactive one.
  const keepMounted = page.getByRole('checkbox', { name: 'keepMounted value' })
  await keepMounted.focus()
  await page.keyboard.press('Space')
  await customized.click()
  await expect(overview).toHaveCount(1)
  await expect(overview).toBeHidden()

  // The regenerated snippet carries the applied attribute.
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'keepMounted')).toBe(true)
})
