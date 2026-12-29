import { expect, test } from '@playwright/test'
import { showcaseDemo } from './helpers'

test('showcase: DateRange renders two fields and hands focus to the empty end', async ({ page }) => {
  await page.goto('/components/date-range')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await expect(demo.getByRole('textbox')).toHaveCount(2)
  // Clear the seeded end so the first filled end hands focus over.
  await page.getByRole('textbox', { name: 'to value', exact: true }).fill('')
  const from = demo.getByRole('textbox').first()
  await from.fill('2026-09-10')
  await from.press('Enter')
  await expect(demo.getByRole('textbox').nth(1)).toBeFocused()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(demo).toContainText('from: 2026-09-10 · to: —')
})

test('showcase: a DateRange pick before the start becomes the start', async ({ page }) => {
  await page.goto('/components/date-range')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  // Start with only the start filled so the pick lands in the empty end.
  await page.getByRole('textbox', { name: 'to value', exact: true }).fill('')
  const from = demo.getByRole('textbox').first()
  await from.fill('2026-09-19')
  await from.press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: /September 5, 2026/ }).click()
  await expect(demo).toContainText('from: 2026-09-05 · to: 2026-09-19')
})

test('showcase: a DateRange clock stepped past the other end swaps the ends', async ({ page }) => {
  await page.goto('/components/date-range')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('checkbox', { name: 'time value', exact: true }).check({ force: true })
  await page.getByRole('textbox', { name: 'from value', exact: true }).fill('2026-10-14T00:00:00')
  await page.getByRole('textbox', { name: 'to value', exact: true }).fill('2026-10-14T00:05:00')

  await demo.getByRole('button', { name: 'From: Choose a date' }).click()
  // The start's clock steps past the end's, so the two ends exchange.
  const hour = page.getByRole('dialog').getByRole('textbox', { name: 'Hour' })
  await hour.focus()
  await hour.press('ArrowUp')
  await expect(demo).toContainText('from: 2026-10-14T00:05:00 · to: 2026-10-14T01:00:00')
})

test('showcase: the DateRange highlight paints the days between the ends', async ({ page }) => {
  await page.goto('/components/date-range')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('checkbox', { name: 'highlightRange value', exact: true }).check({ force: true })
  await page.getByRole('textbox', { name: 'from value', exact: true }).fill('2026-09-01')
  await page.getByRole('textbox', { name: 'to value', exact: true }).fill('2026-09-19')

  await demo.getByRole('button', { name: 'From: Choose a date' }).click()
  // The panel is portalled to document.body, so it is asserted page-wide.
  const panel = page.getByRole('dialog')
  await expect(panel).toContainText('September 2026')
  // The days between the ends read as one highlighted span.
  await expect(panel.getByRole('button', { name: /September 10, 2026/ })).toHaveClass(/bg-cyan-500\/15/)
  await expect(panel.getByRole('button', { name: /September 25, 2026/ })).not.toHaveClass(/bg-cyan-500\/15/)
})

test('showcase: opening DateRange slider exposes two thumbs and moves a date', async ({ page }) => {
  await page.goto('/components/date-range')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  await page.getByRole('checkbox', { name: 'slider value', exact: true }).check({ force: true })
  const thumbs = demo.getByRole('slider')
  await expect(thumbs).toHaveCount(2)
  const start = demo.getByRole('textbox').first()
  await start.fill('2026-09-10')
  await start.press('Enter')
  const lower = demo.getByRole('slider', { name: 'Date range Min slider' })
  await lower.focus()
  await page.keyboard.press('ArrowRight')
  await expect(start).toHaveValue('2026-09-11')
})
