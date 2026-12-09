import { expect, test } from '@playwright/test'
import { SHOWCASE_COMPONENTS } from '../src/app/showcase/index/showcase-components'

for (const { slug, name } of SHOWCASE_COMPONENTS) {
  test(`showcase: ${name} page renders its demo`, async ({ page }) => {
    await page.goto(`/components/${slug}`)
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
    // The demo row is the shell's demo region. Asserting it is visible and
    // carries rendered content fails a route that renders only shared chrome,
    // without depending on which control a demo uses: a chart, a code editor,
    // and a chip row have no button between them.
    const demoRow = page.locator('[data-showcase-demo]').first()
    await expect(demoRow).toBeVisible()
    expect(await demoRow.evaluate(el => el.querySelectorAll('*').length)).toBeGreaterThan(0)
  })
}
