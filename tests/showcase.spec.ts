import { expect, test } from '@playwright/test'
import {
  dismissPicker,
  headerReset,
  hideCodeToggle,
  normalizeDemoText,
  replaceSnippet,
  showCodeToggle,
  showcaseBlock,
  showcaseDemo,
  showcaseTab,
  showcaseTitlebar,
  snippetEditor,
  snippetError,
  snippetRegion,
} from './helpers'

test('showcase: index redirects to the two-pane component browser', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/components\/base-dialog$/)
  await expect(page.getByRole('searchbox', { name: 'Search components' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'BaseDialog' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'SelectDropdown' })).toBeVisible()
})

test('showcase: the left-pane search filters the component list', async ({ page }) => {
  await page.goto('/components/base-dialog')
  // Hydration binds the search input; wait for it before interacting.
  await page.waitForLoadState('networkidle')
  await page.getByRole('searchbox', { name: 'Search components' }).fill('spin')
  await expect(page.getByRole('link', { name: 'Spinner' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'BaseDialog' })).toHaveCount(0)
})

test('showcase: the theme icon menu changes the document theme', async ({ page }) => {
  await page.goto('/components/base-dialog')
  // Hydration attaches the menu trigger handler; wait for it before clicking.
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('menuitemradio', { name: 'Light' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('showcase: a deep link selects its component in the picker', async ({ page }) => {
  await page.goto('/components/tabs')
  await expect(page.getByRole('heading', { level: 2, name: 'Tabs' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tabs' })).toHaveAttribute('aria-current', 'page')
})

// A phone picker floats over the page, so picking a component has to dismiss
// the overlay to reveal the page it opened (desktop keeps the docked pane).
test('showcase: picking a component on a phone dismisses the floating picker', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/base-dialog')
  // Hydration binds the drawer handlers; wait before interacting.
  await page.waitForLoadState('networkidle')
  const toggle = page.getByRole('button', { name: 'Toggle component picker' })
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await page.getByRole('navigation', { name: 'Components' }).getByRole('link', { name: 'Tabs' }).click()
  await expect(page).toHaveURL(/\/components\/tabs$/)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('searchbox', { name: 'Search components' })).toBeHidden()
  await expect(page.getByRole('heading', { level: 2, name: 'Tabs' })).toBeVisible()

  // Re-picking the page already on screen leaves the route unchanged, so the
  // overlay still has to close; otherwise it keeps covering the page it names.
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('navigation', { name: 'Components' }).getByRole('link', { name: 'Tabs' }).click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('heading', { level: 2, name: 'Tabs' })).toBeVisible()
})

test('showcase: picking a component on desktop keeps the docked picker open', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/components/base-dialog')
  await page.waitForLoadState('networkidle')
  const toggle = page.getByRole('button', { name: 'Toggle component picker' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await page.getByRole('navigation', { name: 'Components' }).getByRole('link', { name: 'Tabs' }).click()
  await expect(page).toHaveURL(/\/components\/tabs$/)
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('searchbox', { name: 'Search components' })).toBeVisible()
})

test('showcase: an unknown slug renders the localized not-found state', async ({ page }) => {
  await page.goto('/components/nope')
  await expect(page.getByRole('heading', { level: 2, name: 'Component not found' })).toBeVisible()
})

test('showcase: a component page links to related components as chips', async ({ page }) => {
  await page.goto('/components/select-dropdown')
  const related = page.getByRole('navigation', { name: 'Related' })
  await expect(related).toBeVisible()
  await expect(related.getByRole('link', { name: 'ChipDropdown' })).toBeVisible()
  await expect(related.getByRole('link', { name: 'SelectDropdown' })).toHaveCount(0)
  await related.getByRole('link', { name: 'Menu' }).click()
  await expect(page).toHaveURL(/\/components\/menu$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Menu' })).toBeVisible()
})

test('showcase: the reset button restores a snippet demo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/button')
  // Hydration binds the toggle, reset, and compile handlers; wait before interacting.
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const before = normalizeDemoText(await demo.textContent())
  await showCodeToggle(page).click()
  await expect(snippetEditor(page)).toBeVisible()

  // Editing the snippet recompiles it and updates the section demo in place.
  await replaceSnippet(page, '<Button variant="primary">Live demo</Button>')
  await expect(page.getByRole('button', { name: 'Live demo' })).toBeVisible({ timeout: 10000 })

  // Reset restores the seed source; a draft equal to the seed keeps the page
  // demo mounted, so the initial demo returns without a recompile. The header
  // hosts its own Reset beside the toggle, so scope to the editor's
  // draft-reset inside the code region.
  await snippetRegion(page).getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Apply (0)' })).toBeVisible({
    timeout: 10000,
  })
  await expect(page.getByRole('button', { name: 'Live demo' })).toHaveCount(0)
  expect(normalizeDemoText(await demo.textContent())).toBe(before)
})

test('showcase: a code snippet edits its section demo in place', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/button')
  // Hydration binds the toggle, copy, and compile handlers; wait before interacting.
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  // The static demo paints before any compilation runs.
  await expect(page.getByRole('button', { name: 'Apply (0)' })).toBeVisible()
  await showCodeToggle(page).click()

  // The editor opens below the demo row.
  await expect(snippetEditor(page)).toBeVisible()

  // Editing the snippet recompiles it and updates the section demo in place.
  await replaceSnippet(page, '<Button variant="primary">Live demo</Button>')
  await expect(page.getByRole('button', { name: 'Live demo' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('button', { name: 'Apply (0)' })).toHaveCount(0)

  // The copy button still copies the edited source.
  await page.getByRole('button', { name: 'Copy code' }).click()
  await expect(page.getByRole('status')).toHaveText('Copied')
  await expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '<Button variant="primary">Live demo</Button>',
  )

  // Invalid source shows an inline error and keeps the current demo on screen.
  await replaceSnippet(page, '<Button variant="primary">Broken')
  await expect(snippetError(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Live demo' })).toBeVisible()

  // Closing the toggle restores the static demo and clears the error.
  await hideCodeToggle(page).click()
  await expect(page.getByRole('button', { name: 'Apply (0)' })).toBeVisible()
  await expect(snippetError(page)).toHaveCount(0)
  await expect(snippetEditor(page)).toHaveCount(0)
  expect(normalizeDemoText(await demo.textContent())).toBe('Apply (0)')
})

// A page whose demo cannot fit above the table presents the tab strip in place
// of the title-row actions, and both the strip and Reset stay inside the page
// block.
test('showcase: the phone tab strip and Reset stay inside the page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 })
  await page.goto('/components/data-table')
  await page.waitForLoadState('networkidle')
  await dismissPicker(page)
  const block = showcaseBlock(page)
  await expect(block).toHaveAttribute('data-showcase-layout', 'tabs')

  const blockBox = (await block.boundingBox())!
  for (const control of [showcaseTab(page, 'Demo'), showcaseTab(page, 'Props'), headerReset(page)]) {
    await expect(control).toBeVisible()
    const box = (await control.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(blockBox.x + blockBox.width + 1)
  }
})

// The titlebar actions are a content-sized group, so the stacked page chrome
// never overflows its container (the default `w-full` row used to resolve
// against the group's content width and spill past the pane).
test('showcase: the stacked titlebar actions stay inside the page', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/components/tabs')
  await page.waitForLoadState('networkidle')
  const block = showcaseBlock(page)
  await expect(block).toHaveAttribute('data-showcase-layout', 'stacked')
  const titlebar = showcaseTitlebar(page)
  const blockBox = (await block.boundingBox())!
  const buttons = titlebar.getByRole('button')
  const count = await buttons.count()
  expect(count).toBeGreaterThan(1)
  for (let index = 0; index < count; index++) {
    const box = (await buttons.nth(index).boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(blockBox.x + blockBox.width + 1)
  }
})

// The right pane follows the app content width through AppShell's content
// policy: the main scrollport stays full width so its scrollbar sits at the
// shell edge, while the `APP_SHELL_CONTENT_CLASS` column caps and centers at
// 1920px once the pane allows it, owns the px-4/sm:px-7 gutter, and shrinks
// with the pane on narrow screens. The showcase page fills that column.
test('showcase: the page column uses the app content width and shrinks on small screens', async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 900 })
  await page.goto('/components/button')
  await page.waitForLoadState('networkidle')
  const block = showcaseBlock(page)
  await expect(block).toHaveAttribute('data-showcase-layout', 'stacked')
  const main = page.getByRole('main')
  const column = main.locator(':scope > div')
  await expect(main).toHaveAttribute('data-shell-content', '3xl')
  expect(await main.evaluate(el => getComputedStyle(el).maxWidth)).toBe('none')
  const wide = (await main.boundingBox())!
  expect(wide.width).toBeGreaterThan(1920)
  const wideColumn = (await column.boundingBox())!
  expect(wideColumn.width).toBeCloseTo(1920, 0)
  // The 1920px column sits centered in the row remaining beside the docked
  // picker: symmetric auto margins on both sides rather than a fixed offset.
  const margins = await column.evaluate(el => {
    const style = getComputedStyle(el)
    return { left: parseFloat(style.marginLeft), right: parseFloat(style.marginRight) }
  })
  expect(margins.left).toBeGreaterThan(0)
  expect(Math.abs(margins.left - margins.right)).toBeLessThanOrEqual(1)
  expect(await column.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('28px')
  expect(await column.evaluate(el => getComputedStyle(el).paddingRight)).toBe('28px')
  const wideBlock = (await block.boundingBox())!
  expect(wideBlock.width).toBeCloseTo(1920 - 56, 0)
  expect(wideBlock.x).toBeCloseTo(wideColumn.x + 28, 0)
  expect(await block.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('0px')
  expect(await block.evaluate(el => getComputedStyle(el).paddingRight)).toBe('0px')

  await page.setViewportSize({ width: 390, height: 844 })
  await dismissPicker(page)
  const small = (await main.boundingBox())!
  expect(small.width).toBeCloseTo(390, 0)
  expect(await main.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('0px')
  const smallColumn = (await column.boundingBox())!
  expect(smallColumn.width).toBeCloseTo(390, 0)
  expect(await column.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('16px')
  expect(await column.evaluate(el => getComputedStyle(el).paddingRight)).toBe('16px')
  const smallBlock = (await block.boundingBox())!
  expect(smallBlock.width).toBeCloseTo(390 - 32, 0)
  expect(smallBlock.x).toBeCloseTo(smallColumn.x + 16, 0)
  expect(await block.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('0px')
  expect(await block.evaluate(el => getComputedStyle(el).paddingRight)).toBe('0px')
})
