import { expect, test } from '@playwright/test'
import { showcaseDemo } from './helpers'

test('showcase: VolumeControl slider updates the value and the speaker toggles silence', async ({ page }) => {
  await page.goto('/components/volume-control')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const slider = demo.getByRole('slider', { name: 'Volume', exact: true })
  const speaker = demo.getByRole('button', { name: 'Mute', exact: true })
  await expect(slider).toHaveValue('0.6')

  await slider.hover()
  await expect(demo.getByRole('tooltip')).toBeVisible()
  await expect(demo.getByRole('tooltip')).toHaveText('60%')

  await speaker.click()
  await expect(slider).toHaveValue('0')
  await expect(demo).toContainText('value: 0')
  await demo.getByRole('button', { name: 'Unmute', exact: true }).click()
  await expect(slider).toHaveValue('0.6')

  // Keyboard moves on the slider update both its value and the live readout.
  await slider.focus()
  await expect(slider).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveValue('0.61')
  await expect(demo).toContainText('value: 0.61')
  await page.keyboard.press('End')
  await expect(slider).toHaveValue('1')
  await expect(demo).toContainText('value: 1')
  await page.keyboard.press('Home')
  await expect(slider).toHaveValue('0')
  await expect(demo).toContainText('value: 0')
})
