import { expect, test } from '@playwright/test'
import { showcaseDemo } from './helpers'

test('showcase: NumberRange fields and slider drive the bound ends', async ({ page }) => {
  await page.goto('/components/number-range')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const minInput = demo.getByRole('textbox', { name: 'Amount range Min' })
  const maxInput = demo.getByRole('textbox', { name: 'Amount range Max' })
  await expect(minInput).toHaveValue('25')
  await expect(maxInput).toHaveValue('75')
  await expect(demo.getByText('from: 25 · to: 75')).toBeVisible()

  await minInput.click()
  await minInput.fill('40')
  await expect(demo.getByText('from: 40 · to: 75')).toBeVisible()

  const maxThumb = demo.getByRole('slider', { name: 'Amount range Max slider' })
  await maxThumb.focus()
  await page.keyboard.press('ArrowRight')
  await expect(demo.getByText('from: 40 · to: 76')).toBeVisible()
  await expect(maxThumb).toHaveAttribute('aria-valuenow', '76')

  // Omitted min/max bounds do not cap the value at a default 100; the open
  // slider window grows to contain the typed upper bound.
  await maxInput.click()
  await maxInput.fill('150')
  await expect(demo.getByText('from: 40 · to: 150')).toBeVisible()
  await expect(maxThumb).toHaveAttribute('aria-valuenow', '150')
  expect(Number(await maxThumb.getAttribute('aria-valuemax'))).toBeGreaterThan(150)
})
