import { expect, test } from '@playwright/test'
import {
  editorContains,
  openShowcaseTab,
  showCodeToggle,
  showcaseDemo,
  showcaseProps,
} from './helpers'

// A stepper press must not move focus off the field. The stepper is a
// pointer-only raw-button pair; without cancelling the press it takes focus,
// and on a touch device that blurs the input (closing the on-screen keyboard)
// before `adjust` re-focuses it — two viewport resizes per click, enough to
// blink a container-height-driven layout on every step.
test('showcase: a stepper press keeps the field focused', async ({ page }) => {
  await page.goto('/components/number-input')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const input = demo.getByRole('textbox')
  await input.click()
  await expect(input).toBeFocused()
  await input.evaluate(element => {
    const tracked = element as HTMLInputElement & { blurs: number }
    tracked.blurs = 0
    element.addEventListener('focusout', () => {
      tracked.blurs += 1
    })
  })

  await demo.getByRole('button', { name: 'Increment', exact: true }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('6')
  expect(await input.evaluate(element => (element as HTMLInputElement & { blurs: number }).blurs)).toBe(0)
})

// The Steppers preset overrides only `showControls` and `hideOutline`: the
// field keeps its box and metrics but loses the stepper overlay and the
// outline, so the page needs no className workaround.
test('showcase: the NumberInput steppers preset hides the steppers and outline', async ({ page }) => {
  await page.goto('/components/number-input')
  await page.waitForLoadState('networkidle')

  const demo = showcaseDemo(page)
  const input = demo.getByRole('textbox')
  await expect(demo.getByRole('button', { name: 'Increment', exact: true })).toHaveCount(1)
  await expect(input).toHaveCSS('border-top-width', '1px')

  await page.getByRole('combobox', { name: 'Steppers', exact: true }).click()
  await page.getByRole('option', { name: 'Hide steppers', exact: true }).click()

  await expect(demo.getByRole('button', { name: 'Increment', exact: true })).toHaveCount(0)
  await expect(input).toHaveCSS('border-top-width', '0px')
  // The box stays: the field keeps the bordered chrome's padding and metrics.
  const padding = await input.evaluate(element => getComputedStyle(element).paddingLeft)
  expect(padding).not.toBe('0px')

  // Show-code carries the two prop overrides and no className.
  await showCodeToggle(page).click()
  expect(await editorContains(page, 'showControls={false}')).toBe(true)
  expect(await editorContains(page, 'hideOutline')).toBe(true)
  expect(await editorContains(page, 'className')).toBe(false)
})

// An off-grid snapBase must sample the native range continuously: a numeric
// step would quantize the pointer to the min grid (58 -> 60) before the field
// snaps it to the snapBase grid (65 instead of 55).
test('showcase: an off-grid snapBase slider snaps the pointer sample before quantizing', async ({
  page,
}) => {
  await page.goto('/components/number-input')
  await page.waitForLoadState('networkidle')
  await openShowcaseTab(page, 'Props')
  const props = showcaseProps(page)
  const fillNumber = async (name: string, value: string) => {
    const input = props.getByRole('textbox', { name: `${name} value`, exact: true })
    await input.fill(value)
    await input.blur()
  }
  await fillNumber('min', '0')
  await fillNumber('max', '100')
  await fillNumber('step', '10')
  await fillNumber('snapBase', '5')
  await props.getByRole('checkbox', { name: 'slider value', exact: true }).check({ force: true })
  await openShowcaseTab(page, 'Demo')

  const demo = showcaseDemo(page)
  const slider = demo.locator('input[type="range"]')
  await expect(slider).toHaveAttribute('step', 'any')
  await slider.scrollIntoViewIfNeeded()
  const box = await slider.boundingBox()
  if (!box) {
    throw new Error('slider box not found')
  }
  const x = box.x + box.width * 0.58
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y)
  await page.mouse.up()
  await expect(demo.getByRole('textbox')).toHaveValue('55')
})
