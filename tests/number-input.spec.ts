import { expect, test } from '@playwright/test'
import { editorContains, showCodeToggle, showcaseDemo } from './helpers'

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
