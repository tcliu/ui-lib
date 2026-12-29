import { expect, test } from '@playwright/test'
import { openShowcaseTab, showcaseDemo, showcaseProps } from './helpers'

// Every text field that owns a root box stretches it when the row's
// `fullWidth` value is applied. The prop is a flex/grid-row flag, so each demo
// places the field as a direct item of the shell's demo row; set the boolean
// value through its Value cell (which also applies the row's eye) and read the
// rendered control back.
const CASES = [
  { slug: 'text-input', name: 'TextInput' },
  { slug: 'number-input', name: 'NumberInput' },
  { slug: 'search-input', name: 'SearchInput' },
  { slug: 'password-input', name: 'PasswordInput' },
  { slug: 'autocomplete', name: 'AutoComplete' },
  { slug: 'select-dropdown', name: 'SelectDropdown', control: 'button' },
  { slug: 'date-input', name: 'DateInput' },
  { slug: 'date-range', name: 'DateRange' },
  { slug: 'tag-input', name: 'TagInput' },
] as const

for (const { slug, name, control } of CASES) {
  test(`fullWidth stretches the ${name} demo field`, async ({ page }) => {
    await page.goto(`/components/${slug}`)
    await page.waitForLoadState('networkidle')

    const demo = showcaseDemo(page)
    await openShowcaseTab(page, 'Demo')
    const field = demo.locator(control ?? 'input').first()
    const before = (await field.boundingBox())?.width ?? 0
    expect(before).toBeGreaterThan(0)

    await openShowcaseTab(page, 'Props')
    await showcaseProps(page)
      .getByRole('checkbox', { name: 'fullWidth value', exact: true })
      .check({ force: true })
    await openShowcaseTab(page, 'Demo')

    await expect.poll(async () => (await field.boundingBox())?.width ?? 0).toBeGreaterThan(before + 100)
  })
}
