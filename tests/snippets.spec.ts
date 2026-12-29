import { expect, test } from '@playwright/test'
import { SHOWCASE_COMPONENTS } from '../src/app/showcase/index/showcase-components'
import {
  closeSnippet,
  compileSnippet,
  normalizeDemoText,
  openShowcaseTab,
  openSnippet,
  showcaseBlock,
  showcaseDemo,
  showcaseProps,
  snippetEditor,
  snippetError,
  snippetRegion,
} from './helpers'

// Every registered page is a converted page: opening the shell's title-row
// code toggle keeps the page demo mounted and seeds the editor from it; an
// inert edit then compiles that seed, which must reproduce the page demo with
// no error. Closing restores the static demo and tears the editor down. Anchor
// on the shell's stable hooks (`data-showcase-block`, `data-showcase-titlebar`,
// `data-showcase-demo`) rather than DOM nesting, so a layout restructure cannot
// silently match nothing.
for (const { slug, name } of SHOWCASE_COMPONENTS) {
  test(`showcase: ${name} snippets reproduce their static demos`, async ({ page }) => {
    await page.goto(`/components/${slug}`)
    // Hydration binds the toggle and compile handlers; wait before interacting.
    await page.waitForLoadState('networkidle')

    const block = showcaseBlock(page)
    await expect(block).toHaveCount(1)
    const demo = showcaseDemo(page, block)
    await expect(demo).toBeVisible()

    // The props table appends a Value column (scoped: a docs demo like
    // FieldTable may render its own Value column in the demo region), and the
    // title row hosts the code toggle. A tabbed page keeps the table in its
    // Props pane, so reveal it for the check and return to the demo.
    await openShowcaseTab(page, 'Props')
    await expect(
      showcaseProps(page).getByRole('columnheader', { name: 'Value' }),
    ).toBeVisible()
    await openShowcaseTab(page, 'Demo')
    // Opening the code view keeps the interactive page demo and seeds the
    // editor from it. A stacked page opens it from the title-row toggle; a
    // tabbed page selects its Snippet tab. Compile the seed with an inert edit:
    // the live marker then proves the swap landed, and the text must match the
    // demo.
    const before = normalizeDemoText(await demo.textContent())
    await openSnippet(page)
    await expect(snippetEditor(page)).toBeVisible()
    await expect(block.locator('[data-showcase-live]')).toHaveCount(0)
    await compileSnippet(page)
    await expect.poll(async () => normalizeDemoText(await demo.textContent()), { timeout: 15000 }).toBe(before)
    await expect(snippetError(page)).toHaveCount(0)

    // Closing restores the static demo on a stacked page; a tabbed page keeps
    // the live pane and its editor mounted behind the Demo tab. Scope to the
    // shell's Code region: a code-editor demo renders its own `.cm-content`
    // inside the demo and would defeat a page-wide count. Poll the restored
    // text: a lazy demo remounts its editor asynchronously.
    await closeSnippet(page)
    if ((await page.getByRole('button', { name: 'Snippet', exact: true }).count()) > 0) {
      await expect(snippetRegion(page)).toBeHidden()
    } else {
      await expect(snippetRegion(page)).toHaveCount(0)
    }
    await expect.poll(async () => normalizeDemoText(await demo.textContent()), { timeout: 15000 }).toBe(before)
  })
}

// Converted showcase pages own a `SnippetPreview` and hand their `fields` to
// the shell, which hosts the code toggle in the demo block titlebar. The
// parameterized loop above drives the registry directly; this static list is
// the guard that a page added without a Value-column preview is caught rather
// than silently losing its snippet coverage. Keep it in step with the pages
// that pass a preview plus a Value column.
const CONVERTED_PAGE_SLUGS = [
  'app-shell',
  'autocomplete',
  'bar-chart',
  'base-dialog',
  'button',
  'buttons',
  'checkbox',
  'chip',
  'chip-dropdown',
  'clear-button',
  'code-editor',
  'column-chooser',
  'confirm-dialog',
  'copyable',
  'data-grid',
  'data-table',
  'date-input',
  'date-range',
  'form-dialog',
  'editable-text',
  'field-table',
  'form-field',
  'icons',
  'lazy-code-editor',
  'menu',
  'number-input',
  'number-range',
  'pagination',
  'password-input',
  'resizable',
  'search-input',
  'select-dropdown',
  'slider',
  'spinner',
  'splitter',
  'structure-tree',
  'tabs',
  'tag-input',
  'textarea',
  'text-input',
  'toast',
  'tooltip',
  'volume-control',
]

// The converted-page list is the registry's snippet set; guard that a page
// added to one is added to the other, or its snippet coverage silently drops.
test('showcase: the converted-page list matches the component registry', () => {
  expect([...CONVERTED_PAGE_SLUGS].sort()).toEqual(
    SHOWCASE_COMPONENTS.map(component => component.slug).sort(),
  )
})
