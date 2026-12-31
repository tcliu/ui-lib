import { expect, test } from '@playwright/test'
import { compileSnippet, editorContains, headerReset, normalizeDemoText, openShowcaseTab, openSnippet, replaceSnippet, showcaseBlock, showcaseDemo, snippetEditor, snippetError, waitForAnimations } from './helpers'

// AppShell follows the shared presentation rule: the page tabs once the demo
// leaves the props table less than its floor, and stacks otherwise. This case
// pins a short container so the tab strip itself is under test. The scalar
// props edit through the props table's Value column; the class-name map and the
// pane configs edit as JSON through their own Value-cell dialogs with an apply
// eye. The page has no settings panel.
test('showcase: AppShell hosts its Snippet tab beside the props table', async ({ page }) => {
  // Clearly short of the room the props table's 14rem floor needs, so the tab
  // strip itself is under test rather than a boundary coordinate.
  await page.setViewportSize({ width: 1024, height: 560 })
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')

  const snippetTab = page.getByRole('button', { name: 'Snippet', exact: true })

  await expect(showcaseBlock(page)).toHaveAttribute('data-showcase-layout', 'tabs')
  await expect(page.getByRole('heading', { level: 2, name: 'AppShell' })).toBeVisible()
  // A closed editor has no Snippet tab on a tabbed page; the title-row toggle
  // opens it.
  await expect(snippetTab).toHaveCount(0)
  await openShowcaseTab(page, 'Props')
  await expect(page.getByRole('region', { name: 'Props' }).getByRole('columnheader', { name: 'Value' })).toBeVisible()

  // Opening the Snippet tab keeps the page demo; an inert edit compiles the
  // stage snippet, which reproduces the demo.
  await openShowcaseTab(page, 'Demo')
  const demo = showcaseDemo(page)
  const before = normalizeDemoText(await demo.textContent())
  const handle = await demo.elementHandle()
  await openSnippet(page)
  await expect(snippetTab).toHaveAttribute('aria-pressed', 'true')
  await expect(snippetEditor(page)).toBeVisible()
  await compileSnippet(page)
  // The compile swaps the static demo node for the live instance, so the
  // assertions below run after `onCompiled` fired (not merely at open time).
  await expect
    .poll(
      async () => (handle ? await handle.evaluate(element => !element.isConnected) : false),
      { timeout: 15000 },
    )
    .toBe(true)
  await expect(snippetError(page)).toHaveCount(0)
  expect(normalizeDemoText(await showcaseDemo(page).textContent())).toBe(before)

  // Opening the editor must not write the emitted default class back into the
  // Value column: the cleared className stays empty with its eye off.
  await openShowcaseTab(page, 'Props')
  const props = page.getByRole('region', { name: 'Props' })
  const classNameValue = props.getByRole('textbox', { name: 'className value', exact: true })
  await expect(classNameValue).toHaveValue('')
  await expect(props.getByRole('button', { name: 'Apply className', exact: true })).toBeVisible()
})

test('showcase: the AppShell content Value edits the shared main column width', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const main = demo.getByRole('main')
  const column = main.locator(':scope > p')
  const props = page.getByRole('region', { name: 'Props' })

  // The seeded demo uses the component default (3xl = 1920px) with the eye
  // off; the main scrollport stays full width and only the content column
  // carries the cap, with no horizontal padding from the token.
  await expect(main).toHaveAttribute('data-shell-content', '3xl')
  expect(await main.evaluate(el => getComputedStyle(el).maxWidth)).toBe('none')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1920px')
  expect(await main.evaluate(el => getComputedStyle(el).paddingLeft)).toBe('0px')

  await openShowcaseTab(page, 'Props')
  await props.getByRole('combobox', { name: 'content value', exact: true }).click()
  await page.getByRole('option', { name: 'lg', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', 'lg')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1024px')
  await openSnippet(page)
  expect(await editorContains(page, 'content="lg"')).toBe(true)

  // Unapplying the eye omits the prop and restores the 1920px default;
  // re-applying brings the committed lg width back.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply content', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', '3xl')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1920px')
  await openSnippet(page)
  expect(await editorContains(page, 'content=')).toBe(false)
  // Compiling an edited snippet that still omits content leaves the parked lg
  // value and its eye off: the demo stays at the default 3xl.
  await compileSnippet(page)
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', '3xl')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1920px')
  await openShowcaseTab(page, 'Props')
  await expect(props.getByRole('button', { name: 'Apply content', exact: true })).toBeVisible()
  await props.getByRole('button', { name: 'Apply content', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', 'lg')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1024px')

  // Full drops the cap; the 4K step reaches 3840px.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('combobox', { name: 'content value', exact: true }).click()
  await page.getByRole('option', { name: 'full', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', 'full')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('none')
  await openSnippet(page)
  expect(await editorContains(page, 'content="full"')).toBe(true)

  await openShowcaseTab(page, 'Props')
  await props.getByRole('combobox', { name: 'content value', exact: true }).click()
  await page.getByRole('option', { name: '5xl', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', '5xl')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('3840px')
  await openSnippet(page)
  expect(await editorContains(page, 'content="5xl"')).toBe(true)

  // Turn pane motion off so Reset must restore both its value and its eye.
  // The checkbox is screen-reader-only, so toggle it through the keyboard.
  await openShowcaseTab(page, 'Props')
  const motionBox = props.getByRole('checkbox', { name: 'motion value', exact: true })
  await expect(motionBox).toBeChecked()
  await motionBox.focus()
  await page.keyboard.press('Space')
  await expect(motionBox).not.toBeChecked()
  await openSnippet(page)
  expect(await editorContains(page, 'motion={false}')).toBe(true)

  // Reset restores the component default (3xl) and turns the content eye off,
  // and restores motion to its default value with its eye off too, so the
  // Show-code seed omits both attributes again.
  await headerReset(page).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveAttribute('data-shell-content', '3xl')
  expect(await column.evaluate(el => getComputedStyle(el).maxWidth)).toBe('1920px')
  await openShowcaseTab(page, 'Props')
  await expect(props.getByRole('button', { name: 'Apply content', exact: true })).toBeVisible()
  await expect(props.getByRole('button', { name: 'Apply motion', exact: true })).toBeVisible()
  await expect(motionBox).toBeChecked()
  await openSnippet(page)
  expect(await editorContains(page, 'content=')).toBe(false)
  expect(await editorContains(page, 'motion=')).toBe(false)
})

// The slide animates the pane wrapper's width. The body must keep one width
// throughout, so the clip reveals the pane instead of squeezing it: a body
// that followed the wrapper would rewrap its text and flip its container
// queries mid-slide, then snap back when the slide ends.
test('showcase: the AppShell slide clips the pane body instead of squeezing it', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const toggle = demo.getByRole('button', { name: /^(Hide|Show) pane$/ })

  interface Sample {
    body: number
    wrapper: number
  }

  // Arm a frame sampler first, then toggle, so the run covers the whole slide;
  // each frame records the wrapper (the animated box) and the pane body. The
  // sampler resolves once the drawer's slide animation has finished.
  const sampleToggle = async (): Promise<Sample[]> => {
    await page.evaluate(() => {
      const state: {
        samples: { body: number; wrapper: number }[]
        sawAnimation: boolean
        done: boolean
      } = { samples: [], sawAnimation: false, done: false }
      ;(window as unknown as { __slideSamples?: typeof state }).__slideSamples = state
      const tick = () => {
        const wrapper = document.querySelector('[data-showcase-demo] [data-drawer-presentation]')
        const body = wrapper instanceof HTMLElement ? wrapper.querySelector('aside') : null
        if (wrapper instanceof HTMLElement && body instanceof HTMLElement) {
          state.samples.push({
            body: Math.round(body.getBoundingClientRect().width),
            wrapper: Math.round(wrapper.getBoundingClientRect().width),
          })
        }
        const animations = wrapper instanceof HTMLElement ? wrapper.getAnimations() : []
        if (animations.some(animation => animation.playState === 'running')) {
          state.sawAnimation = true
        }
        const animating = animations.some(
          animation => animation.playState === 'running' || animation.playState === 'pending',
        )
        if (state.sawAnimation && !animating) {
          state.done = true
          return
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await toggle.click()
    await page.waitForFunction(
      () => (window as unknown as { __slideSamples?: { done: boolean } }).__slideSamples?.done === true,
    )
    return page.evaluate(
      () =>
        (window as unknown as { __slideSamples?: { samples: Sample[] } }).__slideSamples?.samples ?? [],
    )
  }

  const sliding = (samples: Sample[]) => {
    // The wrapper genuinely changed width, so the slide ran rather than
    // snapping (a snapped slide would make the body check vacuous).
    const wrappers = samples.map(sample => sample.wrapper)
    expect(samples.length).toBeGreaterThan(1)
    expect(Math.min(...wrappers)).toBeLessThan(Math.max(...wrappers) - 8)
    // Every frame kept the body at one width.
    expect(new Set(samples.map(sample => sample.body)).size).toBe(1)
  }

  sliding(await sampleToggle())
  sliding(await sampleToggle())
})

test('showcase: the AppShell demo opens a floating right drawer', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  await expect(demo.getByText('Components', { exact: true })).toBeVisible()
  const rightPane = () => demo.getByRole('complementary', { name: 'Right pane' })

  // Enabling the right pane docks it beside the demo content (desktop): the
  // right config edits as JSON through its Value-cell dialog.
  await openShowcaseTab(page, 'Props')
  const props = page.getByRole('region', { name: 'Props' })
  await props.getByRole('button', { name: 'Edit right', exact: true }).click()
  const rightDialog = page.getByRole('dialog', { name: 'Edit right', exact: true })
  await expect(snippetEditor(page, rightDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "open": true\n}', rightDialog)
  await rightDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(rightPane()).toBeVisible()
  await expect(demo.locator('[data-drawer-presentation="docked"]')).toHaveCount(2)

  // Wait for the docked pane's slide-in to finish so every measurement below
  // is the settled layout, not a mid-transition frame.
  const rightWrapper = demo.locator('[data-drawer-presentation="docked"]').last()
  await waitForAnimations(rightWrapper)

  // The right pane is anchored to the row's right edge, so its splitter sits
  // on the pane's left edge and drags the width the opposite way from a left
  // pane. Dragging left must widen the pane (move its left edge left) so the
  // handle stays under the cursor. The dialog close returns focus to its
  // trigger down the page, so scroll the handle back into view first —
  // otherwise the synthetic mouse events land outside the viewport and the
  // drag never starts.
  const rightHandle = rightWrapper.getByRole('separator')
  await rightHandle.scrollIntoViewIfNeeded()
  await expect(rightHandle).toBeVisible()
  const paneLeft = async () => (await rightPane().boundingBox())!.x
  const beforeLeft = await paneLeft()
  const handleBox = await rightHandle.boundingBox()
  expect(handleBox).not.toBeNull()
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x - 80, handleBox!.y + handleBox!.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(paneLeft).toBeLessThan(beforeLeft - 40)
  const widenedLeft = await paneLeft()

  // Arrow keys move the handle the way the key points, not merely the value.
  await rightHandle.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(paneLeft).toBeGreaterThan(widenedLeft + 5)

  // Home/End jump to the track's ends: for the right pane Home widens it (the
  // handle moves to the row's left edge) and End narrows it, mirroring the
  // pointer instead of running the handle the wrong way.
  await rightHandle.focus()
  const beforeHome = await paneLeft()
  await page.keyboard.press('Home')
  await expect.poll(paneLeft).toBeLessThan(beforeHome - 5)
  const homeLeft = await paneLeft()
  await page.keyboard.press('End')
  await expect.poll(paneLeft).toBeGreaterThan(homeLeft + 5)

  // Pinning floating mode overlays both drawers behind one backdrop.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('combobox', { name: 'mode value', exact: true }).click()
  await page.getByRole('option', { name: 'floating', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('button', { name: 'Close pane' })).toBeVisible()
  // The docked panes slide out (200ms); wait until they detach so later
  // assertions never catch a mid-transition duplicate.
  await expect(demo.locator('[data-drawer-presentation="docked"]')).toHaveCount(0)

  // Both floating panes paint above the shared backdrop: a point inside a pane
  // resolves into that pane, never into the backdrop layered over it.
  const floatingPanes = demo.locator('[data-drawer-presentation="floating"]')
  await expect(floatingPanes).toHaveCount(2)
  for (const floatingPane of await floatingPanes.all()) {
    const box = await floatingPane.boundingBox()
    expect(box).not.toBeNull()
    const aboveBackdrop = await floatingPane.evaluate(
      (pane, point) => Boolean(pane.contains(document.elementFromPoint(point.x, point.y))),
      { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
    )
    expect(aboveBackdrop, 'floating pane must sit above its backdrop').toBe(true)
  }

  // A pointer press inside the right drawer reaches the drawer, so it stays
  // open; with the backdrop painted on top this click would dismiss it instead.
  const rightBox = await rightPane().boundingBox()
  expect(rightBox).not.toBeNull()
  await page.mouse.click(rightBox!.x + rightBox!.width / 2, rightBox!.y + rightBox!.height / 2)
  await expect(rightPane()).toBeVisible()

  // Escape closes the right drawer first, then the left one.
  await page.keyboard.press('Escape')
  await expect(rightPane()).toBeHidden()
  await expect(demo.getByText('Components', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(demo.getByRole('button', { name: 'Close pane' })).toHaveCount(0)
  await expect(demo.getByText('Components', { exact: true })).toHaveCount(0)
})

test('showcase: the AppShell Value column edits the live demo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // The eye toggle applies the footer snippet, which renders the footer row;
  // toggling it off removes the row again.
  await openShowcaseTab(page, 'Props')
  const props = page.getByRole('region', { name: 'Props' })
  await props.getByRole('button', { name: 'Apply footer' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('footer')).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply footer' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('footer')).toHaveCount(0)
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Apply footer' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('footer')).toBeVisible()

  // Closing the left pane through its JSON dialog hides the pane.
  // The footer shown above reuses the same "Components" text, so assert on
  // the pane landmark instead of the text.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Edit left', exact: true }).click()
  const leftDialog = page.getByRole('dialog', { name: 'Edit left', exact: true })
  await expect(snippetEditor(page, leftDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "open": false\n}', leftDialog)
  await leftDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Left pane' })).toBeHidden()
})

test('showcase: the AppShell content-snippet Value cells edit the demo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // The children block edits through its markup dialog; the left and right
  // pane texts edit through their own markup dialogs.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('region', { name: 'Props' }).getByRole('button', { name: 'Edit children' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit children' })
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '<p class="p-4 text-sm text-slate-300">Main copy</p>', dialog)
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Main copy', { exact: true })).toBeVisible()

  await openShowcaseTab(page, 'Props')
  await page.getByRole('region', { name: 'Props' }).getByRole('button', { name: 'Edit leftPane' }).click()
  const leftDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit leftPane' }) })
  await expect(snippetEditor(page, leftDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(
    page,
    [
      '<span class="flex items-center gap-2 px-3 py-2 text-sm text-slate-300">',
      '  <MenuIcon className="shrink-0" />',
      '  <span class="min-w-0 truncate @max-[8rem]:hidden">Nav</span>',
      '</span>',
    ].join('\n'),
    leftDialog,
  )
  await leftDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Nav', { exact: true })).toBeVisible()

  await openShowcaseTab(page, 'Props')
  const props = page.getByRole('region', { name: 'Props' })
  await props.getByRole('button', { name: 'Edit right', exact: true }).click()
  // The dialog node is reused across opens with a stale accessible name, so
  // anchor on its heading like the pane dialogs above.
  const rightOpenDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit right', exact: true }) })
  await expect(snippetEditor(page, rightOpenDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "open": true\n}', rightOpenDialog)
  await rightOpenDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Right pane' })).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Edit rightPane' }).click()
  const rightDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit rightPane' }) })
  await expect(snippetEditor(page, rightDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '<p class="px-3 py-2 text-sm text-slate-300">Aside copy</p>', rightDialog)
  await rightDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Aside copy', { exact: true })).toBeVisible()
})

test('showcase: the AppShell header eye omits and restores the header', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // The fixed header shape documents itself through the edit dialog.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('region', { name: 'Props' }).getByRole('button', { name: 'Edit header' }).click()
  const dialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit header' }) })
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  await expect(dialog.getByRole('button', { name: 'OK', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()

  // Unapplying omits the header snippet, removing the whole header element
  // (not a blank bar); re-applying restores it.
  const headerToggle = () => demo.getByRole('button', { name: 'Hide pane' })
  await openShowcaseTab(page, 'Demo')
  await expect(headerToggle()).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Unapply header', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(headerToggle()).toHaveCount(0)
  await expect(demo.locator('header')).toHaveCount(0)
  await openShowcaseTab(page, 'Props')
  await page.getByRole('button', { name: 'Apply header', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.locator('header')).toBeVisible()
  await expect(headerToggle()).toBeVisible()
})

test('showcase: the AppShell size row scales the top bar, not the panes', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const header = demo.locator('header')
  const aside = demo.locator('aside')
  const toggle = header.getByRole('button', { name: 'Hide pane' })
  const title = header.getByText('UI Library', { exact: true })

  // md = 16px dimension → 12px band padding and an 18px title.
  await expect(header).toHaveCSS('padding-left', '12px')
  await expect(title).toHaveCSS('font-size', '18px')
  const mdBand = await header.boundingBox()
  const mdToggle = await toggle.boundingBox()

  const size = page.getByRole('region', { name: 'Props' }).getByRole('combobox', { name: 'size value', exact: true })
  await openShowcaseTab(page, 'Props')
  await size.click()
  await page.getByRole('option', { name: 'lg', exact: true }).click()
  await openShowcaseTab(page, 'Demo')

  // lg = 18px → 13.5px padding, a 20.25px title, and a taller toggle and band.
  await expect(header).toHaveCSS('padding-left', '13.5px')
  await expect(title).toHaveCSS('font-size', '20.25px')
  const lgBand = await header.boundingBox()
  const lgToggle = await toggle.boundingBox()
  expect(lgBand!.height).toBeGreaterThan(mdBand!.height)
  expect(lgToggle!.height).toBeGreaterThan(mdToggle!.height)

  // The panes keep their own spacing: the shell step never reaches them.
  await expect(aside).toHaveCSS('row-gap', '8px')

  // The seed carries the step on the shell tag.
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'size="lg"')).toBe(true)
})

test('showcase: the AppShell rail pane shows a compact rail variant', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)

  // Rail collapse with a closed pane narrows the drawer to the rail strip:
  // the left config edits as JSON through its Value-cell dialog.
  await openShowcaseTab(page, 'Props')
  await page.getByRole('region', { name: 'Props' }).getByRole('button', { name: 'Edit left', exact: true }).click()
  const leftDialog = page.getByRole('dialog', { name: 'Edit left', exact: true })
  await expect(snippetEditor(page, leftDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "collapseMode": "rail",\n  "open": false\n}', leftDialog)
  await leftDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')

  // The closed rail keeps its strip width instead of shrinking to the content.
  const pane = demo.getByRole('complementary', { name: 'Left pane' })
  await expect(pane).toBeVisible()
  await expect
    .poll(async () => Math.round((await pane.boundingBox())?.width ?? 0), { timeout: 5000 })
    .toBe(64)
  // The rail variant drops the label and keeps the icon, so nothing spills
  // across the splitter; overflow stays as the containment backstop.
  await expect(pane.getByText('Components', { exact: true })).toBeHidden()
  await expect(pane.locator('[data-icon]').first()).toBeVisible()
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const aside = document.querySelector('[data-showcase-demo] [aria-label="Left pane"]')
          if (!(aside instanceof HTMLElement)) return null
          return { overflow: getComputedStyle(aside).overflow, fits: aside.scrollWidth <= aside.clientWidth }
        }),
      { timeout: 5000 },
    )
    .toEqual({ overflow: 'hidden', fits: true })
})

// The left JSON dialog round-trips every facet it presents: committing an
// override shows it in the demo and the snippet, while a function entry (which
// rides the demo object internally) rejects the commit instead of applying it.
test('showcase: the AppShell left editor updates the demo and snippet', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const editLeft = page.getByRole('region', { name: 'Props' }).getByRole('button', { name: 'Edit left', exact: true })

  // Dialog -> demo + snippet: a size override lands verbatim in the editor.
  await openShowcaseTab(page, 'Props')
  await editLeft.click()
  const dialog = page.getByRole('dialog', { name: 'Edit left', exact: true })
  await expect(snippetEditor(page, dialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "size": 320\n}', dialog)
  await expect(snippetEditor(page, dialog)).toContainText('320')
  await dialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'size: 320')).toBe(true)
  expect(await editorContains(page, 'left={{')).toBe(true)

  // A function entry never survives the JSON editor: OK disables with
  // guidance, and Reset restores the committable draft.
  await openShowcaseTab(page, 'Props')
  await editLeft.click()
  await expect(snippetEditor(page, dialog)).toBeVisible()
  await replaceSnippet(page, '{\n  "open": true,\n  "onOpenChange": true\n}', dialog)
  await expect(dialog.getByRole('button', { name: 'OK', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'OK', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Left pane' })).toBeVisible()
})

// The pane eye toggles apply and unapply the object props without touching
// the committed JSON: unapplying the right config closes the drawer, and
// unapplying the left config drops the prop from the seed while the JSON
// stays intact for re-applying.
test('showcase: the AppShell pane eyes apply and unapply the configs', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const main = demo.getByRole('main')
  const props = page.getByRole('region', { name: 'Props' })

  // Open the right pane through its JSON dialog, then unapply the config.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Edit right', exact: true }).click()
  const rightDialog = page.getByRole('dialog', { name: 'Edit right', exact: true })
  await expect(snippetEditor(page, rightDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "open": true,\n  "size": 320\n}', rightDialog)
  await rightDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Right pane' })).toBeVisible()

  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply right', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Right pane' })).toBeHidden()
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Apply right', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByRole('complementary', { name: 'Right pane' })).toBeVisible()

  // Unapplying the left config drops the prop from the seed while the right
  // config (and its size entry) stays.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply left', exact: true }).click()
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, 'left={{')).toBe(false)
  expect(await editorContains(page, 'size: 320')).toBe(true)

  // The class-names map edits the same way: committing an override lands it
  // in the demo and the seed, and the eye drops the prop while keeping the
  // JSON for re-applying.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Edit classNames', exact: true }).click()
  const namesDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit classNames', exact: true }) })
  await expect(snippetEditor(page, namesDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "main": "custom-main"\n}', namesDialog)
  await namesDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveClass(/custom-main/)
  await openSnippet(page)
  expect(await editorContains(page, 'main: "custom-main"')).toBe(true)
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply classNames', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).not.toHaveClass(/custom-main/)
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Apply classNames', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(main).toHaveClass(/custom-main/)
  await openSnippet(page)
  expect(await editorContains(page, 'main: "custom-main"')).toBe(true)
})

// The left-pane content eye omits the pane while keeping the label text: the
// drawer stays open but renders empty, and re-applying restores the label.
test('showcase: the AppShell leftPane eye omits and restores the pane', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const props = page.getByRole('region', { name: 'Props' })

  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Components', { exact: true })).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply leftPane' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Components', { exact: true })).toHaveCount(0)
  await expect(demo.getByRole('complementary', { name: 'Left pane' })).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Apply leftPane' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Components', { exact: true })).toBeVisible()
})

// The right-pane content eye composes with the right config eye: the drawer
// shows only while both apply. Unapplying the content eye empties the open
// drawer; the config eye still owns open/close.
test('showcase: the AppShell rightPane eye empties and restores the drawer', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const props = page.getByRole('region', { name: 'Props' })

  // Open the right drawer through its JSON dialog.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Edit right', exact: true }).click()
  const rightDialog = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Edit right', exact: true }) })
  await expect(snippetEditor(page, rightDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '{\n  "open": true\n}', rightDialog)
  await rightDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  const rightPane = demo.getByRole('complementary', { name: 'Right pane' })
  await expect(rightPane).toBeVisible()
  await expect(rightPane).toContainText('Canonical shared UI primitives')

  // Unapplying the content eye empties the drawer without closing it.
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Unapply rightPane' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(rightPane).toBeVisible()
  await expect(rightPane).not.toContainText('Canonical shared UI primitives')
  await openShowcaseTab(page, 'Props')
  await props.getByRole('button', { name: 'Apply rightPane' }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(rightPane).toContainText('Canonical shared UI primitives')
})

// The children/footer snippet dialogs commit only a shape the static demo
// reproduces exactly: valid markup updates the demo and the seed, while an
// unreproducible draft disables OK behind the inline alert.
test('showcase: the AppShell children and footer dialogs round-trip markup', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  const demo = showcaseDemo(page)
  const props = page.getByRole('region', { name: 'Props' })

  // Footer: the eye toggle applies the seeded markup; committing edited labels
  // renders the footer with those labels.
  await openShowcaseTab(page, 'Props')
  const editFooter = props.getByRole('button', { name: 'Edit footer' })
  const footerMarkup = (nav: string, title: string) =>
    [
      '<div class="flex min-w-0 flex-1 items-center justify-between gap-4">',
      `  <span class="text-xs text-slate-400">${nav}</span>`,
      `  <span class="text-xs text-slate-400">${title}</span>`,
      '</div>',
    ].join('\n')
  await props.getByRole('button', { name: 'Apply footer' }).click()
  await openShowcaseTab(page, 'Demo')
  const footer = demo.locator('footer')
  await expect(footer).toBeVisible()
  await openShowcaseTab(page, 'Props')
  await editFooter.click()
  const footerDialog = page.getByRole('dialog', { name: 'Edit footer' })
  await expect(snippetEditor(page, footerDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, footerMarkup('Nav X', 'Title Y'), footerDialog)
  await footerDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(footer.getByText('Nav X', { exact: true })).toBeVisible()
  await expect(footer.getByText('Title Y', { exact: true })).toBeVisible()

  // The canonical row plus trailing markup is unreproducible: OK disables and
  // the alert shows; Reset restores the seed, and the dialog detaches on Close.
  await openShowcaseTab(page, 'Props')
  await editFooter.click()
  await expect(snippetEditor(page, footerDialog)).toBeVisible()
  await replaceSnippet(page, `${footerMarkup('Nav X', 'Title Y')}\n<div>EXTRA</div>`, footerDialog)
  await expect(footerDialog.getByRole('alert')).toBeVisible()
  await expect(footerDialog.getByRole('button', { name: 'OK', exact: true })).toBeDisabled()
  await footerDialog.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(footerDialog.getByRole('button', { name: 'OK', exact: true })).toBeEnabled()
  await footerDialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(footerDialog).toHaveCount(0)

  // Children: free-form HTML commits verbatim, while an unreproducible draft (an
  // unclosed tag) disables OK behind the alert.
  await props.getByRole('button', { name: 'Edit children' }).click()
  const childrenDialog = page.getByRole('dialog')
  await expect(childrenDialog.getByRole('heading', { name: 'Edit children' })).toBeVisible()
  await expect(snippetEditor(page, childrenDialog)).toBeVisible({ timeout: 15000 })
  await replaceSnippet(page, '<div><p>Nope</p>', childrenDialog)
  await expect(childrenDialog.getByRole('alert')).toBeVisible()
  await expect(childrenDialog.getByRole('button', { name: 'OK', exact: true })).toBeDisabled()
  await replaceSnippet(page, '<div class="grid gap-2"><p class="p-4 text-sm text-slate-300">Round trip</p><p class="p-4 text-sm text-slate-300">Second copy</p></div>', childrenDialog)
  await expect(childrenDialog.getByRole('alert')).toHaveCount(0)
  await childrenDialog.getByRole('button', { name: 'OK', exact: true }).click()
  await openShowcaseTab(page, 'Demo')
  await expect(demo.getByText('Round trip', { exact: true })).toBeVisible()
  await expect(demo.getByText('Second copy', { exact: true })).toBeVisible()

  // The committed footer labels land in the Show-code seed.
  await openSnippet(page)
  await expect(snippetEditor(page)).toBeVisible()
  expect(await editorContains(page, '{#snippet footer()}')).toBe(true)
  expect(await editorContains(page, 'Nav X')).toBe(true)
  expect(await editorContains(page, 'Title Y')).toBe(true)
  // The committed children markup lands in the Show-code seed too.
  expect(await editorContains(page, 'Second copy')).toBe(true)
})

// The className row is a long text value, so it edits through a textarea
// beside its apply eye: the area stretches to the row height instead of
// leaving a gap, and the eye stays inside the Value cell.
test('showcase: the AppShell className area fills its Value cell', async ({ page }) => {
  await page.goto('/components/app-shell')
  await page.waitForLoadState('networkidle')
  await openShowcaseTab(page, 'Props')
  const props = page.getByRole('region', { name: 'Props' })
  const area = props.getByRole('textbox', { name: 'className value', exact: true })
  await expect(area).toBeVisible()

  const geom = await area.evaluate(el => {
    const td = el.closest('td')!
    const box = el.getBoundingClientRect()
    const cell = td.getBoundingClientRect()
    return {
      top: Math.round(box.top - cell.top),
      bottom: Math.round(cell.bottom - box.bottom),
      right: Math.round(cell.right - box.right),
    }
  })
  // The area spans the padded cell: 8px off the top and bottom edges
  // (allow one pixel of subpixel rounding from the fractional row offset).
  expect(Math.abs(geom.top - 8)).toBeLessThanOrEqual(1)
  expect(Math.abs(geom.bottom - 8)).toBeLessThanOrEqual(1)

  // Its right edge clears the eye zone (cell padding + row gap + eye width),
  // and leaves room for the per-prop history buttons when the page supplies them.
  const eye = props.getByRole('button', { name: 'Apply className', exact: true })
  const eyeWidth = Math.round((await eye.boundingBox())!.width)
  expect(geom.right).toBeGreaterThanOrEqual(eyeWidth + 8 + 12)

  // The eye sits inside the Value cell instead of spilling into Notes.
  const contained = await eye.evaluate(el => {
    const td = el.closest('td')!
    const box = el.getBoundingClientRect()
    return box.right <= td.getBoundingClientRect().right + 1
  })
  expect(contained).toBe(true)

  // className starts cleared and unapplied: the live shell renders the
  // component's default borderless frame.
  await expect(area).toHaveValue('')
  const shell = showcaseDemo(page).locator('[data-shell-measured]')
  await expect(shell).not.toHaveClass(/border-cyan-400/)
  expect(await shell.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('0px')

  // Committing custom text stages it and applies the eye: the live shell takes
  // the override, and turning the eye off restores the default frame.
  await area.fill('flex h-full min-h-0 flex-col border-2 border-cyan-400')
  await expect(shell).toHaveClass(/border-cyan-400/)
  expect(await shell.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('2px')
  await props.getByRole('button', { name: 'Unapply className', exact: true }).click()
  await expect(shell).not.toHaveClass(/border-cyan-400/)
  expect(await shell.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('0px')

  // Reset clears the committed value and restores the eye off, so the default
  // frame stays and the row offers Apply again.
  await headerReset(page).click()
  await expect(area).toHaveValue('')
  await expect(shell).not.toHaveClass(/border-cyan-400/)
  await expect(props.getByRole('button', { name: 'Apply className', exact: true })).toBeVisible()
})
