import { expect, type Locator, type Page } from '@playwright/test'

// The showcase shell's own hooks (ShowcasePage.svelte). Anchor every shell
// locator on these rather than on the element nesting around them, so a layout
// restructure cannot silently match nothing.
const SHOWCASE_BLOCK = '[data-showcase-block]'
const SHOWCASE_DEMO = '[data-showcase-demo]'
const SHOWCASE_TITLEBAR = '[data-showcase-titlebar]'
const SHOWCASE_PROPS = '[data-showcase-props]'

export function showcaseBlock(page: Page): Locator {
  return page.locator(SHOWCASE_BLOCK)
}

// The live demo region. `section` scopes the query to a demo hook nested in a
// larger container; the shell renders exactly one demo per page.
export function showcaseDemo(page: Page, section?: Locator): Locator {
  return (section ?? page).locator(SHOWCASE_DEMO).first()
}

export function showcaseTitlebar(page: Page): Locator {
  return page.locator(SHOWCASE_TITLEBAR)
}

export function showcaseProps(page: Page): Locator {
  return page.locator(SHOWCASE_PROPS)
}

// The tab host's pane area. Its bottom edge is the visible pane's bottom edge,
// so a containment check can use the host hook instead of a parent > child >
// pane nesting chain.
export function showcaseTabHost(page: Page): Locator {
  return showcaseBlock(page).locator(':scope > [data-tabs-root]')
}

// The demo pane element itself, not its inner scrollport: the pane must not add
// an outer horizontal scrollbar while the table inside scrolls.
export function showcaseDemoPane(page: Page): Locator {
  return showcaseBlock(page).locator('[data-tabs-pane="demo"]')
}

// The demo pane's scrollport (the Demo tab's scrolling body).
export function showcaseDemoBody(page: Page): Locator {
  return showcaseDemoPane(page).locator('[data-showcase-pane-body]')
}

// A phone-width component picker floats over the page and makes the main column
// inert; close it before interacting with the demo or props table.
export async function dismissPicker(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Toggle component picker' })
  if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click()
}

// The tabbed showcase layout's Demo/Props switch. It is absent on stacked
// pages, so a helper call there is a no-op.
export function showcaseTab(page: Page, name: 'Demo' | 'Snippet' | 'Props' | 'Related'): Locator {
  return page.getByRole('button', { name, exact: true })
}

export async function openShowcaseTab(page: Page, name: 'Demo' | 'Snippet' | 'Props' | 'Related'): Promise<void> {
  const tab = showcaseTab(page, name)
  if ((await tab.count()) === 0) return
  if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click()
}

// Title-row code toggle; the shell renders it in the demo block's titlebar.
export function showCodeToggle(page: Page): Locator {
  return showcaseTitlebar(page).getByRole('button', { name: 'Show code', exact: true })
}

export function hideCodeToggle(page: Page): Locator {
  return showcaseTitlebar(page).getByRole('button', { name: 'Hide code', exact: true })
}

// Open the code view on either layout: the title-row toggle opens the editor
// (and lands on the Snippet tab while tabbed), whether or not the tab is already
// listed.
export async function openSnippet(page: Page): Promise<void> {
  const tab = page.getByRole('button', { name: 'Snippet', exact: true })
  if ((await tab.count()) > 0) {
    await openShowcaseTab(page, 'Snippet')
    return
  }
  // Already open, the title row offers Hide code instead, so the open call is a
  // no-op.
  if ((await hideCodeToggle(page).count()) > 0) return
  await showCodeToggle(page).click()
}

// Leave the code view: a tabbed page returns to Demo, a stacked page hides the
// editor with the title-row toggle.
export async function closeSnippet(page: Page): Promise<void> {
  const tab = page.getByRole('button', { name: 'Snippet', exact: true })
  if ((await tab.count()) > 0) {
    await openShowcaseTab(page, 'Demo')
    return
  }
  await hideCodeToggle(page).click()
}

// Title-row playground reset; distinct from the code region's draft reset and
// from any demo-owned reset.
export function headerReset(page: Page): Locator {
  return showcaseTitlebar(page).getByRole('button', { name: 'Reset', exact: true })
}

export function headerUndo(page: Page): Locator {
  return showcaseTitlebar(page).getByRole('button', { name: 'Undo', exact: true })
}

export function headerRedo(page: Page): Locator {
  return showcaseTitlebar(page).getByRole('button', { name: 'Redo', exact: true })
}

// The shell-owned code region; a portaled dialog hosts its own editor instead.
export function snippetRegion(page: Page): Locator {
  return page.getByRole('region', { name: 'Code' })
}

// The CodeMirror content of the shell's code region, or of a dialog passed as
// `section`. CodeMirror owns the contenteditable, so `.fill()` does not apply.
export function snippetEditor(page: Page, section?: Locator): Locator {
  return (section ?? snippetRegion(page)).locator('.cm-content')
}

// A compile error renders as an alert inside the demo block, above the editor.
export function snippetError(page: Page): Locator {
  return showcaseBlock(page).getByRole('alert')
}

// Replace the whole snippet buffer through the clipboard: CodeMirror owns the
// contenteditable, so `.fill()` does not apply, and a clipboard paste routes
// through the editor's own paste handling without per-key bracket auto-close.
// `section` selects a dialog's editor; the shell's code region is the default.
export async function replaceSnippet(page: Page, source: string, section?: Locator) {
  const editor = snippetEditor(page, section)
  await editor.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.evaluate(text => navigator.clipboard.writeText(text), source)
  await page.keyboard.press('ControlOrMeta+V')
}

// The page demo owns the panel until the editor text differs from the generated
// seed, so a reproduction check appends one inert newline to compile that seed.
// A failed compile keeps the page demo and shows its alert, so wait on either
// signal and surface the alert instead of timing out on the live marker alone.
export async function compileSnippet(page: Page): Promise<void> {
  const editor = snippetEditor(page)
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await expect
    .poll(
      async () =>
        (await page.locator('[data-showcase-live]').count()) > 0 ||
        (await snippetError(page).count()) > 0,
      { timeout: 15000 },
    )
    .toBe(true)
  await expect(snippetError(page)).toHaveCount(0)
  await expect(page.locator('[data-showcase-live]')).toHaveCount(1)
}

export function normalizeDemoText(text: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

// Wait for Web Animations API animations (Svelte transitions, CSS animations)
// on an element and its subtree to finish, so geometry reads a settled frame.
export async function waitForAnimations(locator: Locator): Promise<void> {
  await locator.evaluate(async element => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined)),
    )
  })
}

// CodeMirror virtualizes long buffers, so only the visible lines are in the
// DOM. Scroll the scroller in steps until the text is rendered, then report
// whether it was found. `section` selects a dialog's editor; the shell's code
// region is the default.
export async function editorContains(page: Page, text: string, section?: Locator): Promise<boolean> {
  const region = section ?? snippetRegion(page)
  const scroller = region.locator('.cm-scroller')
  const content = snippetEditor(page, section)
  // The editor renders only the lines near the viewport and skips work while it
  // is off screen, so bring it into view before scrolling through it.
  await content.scrollIntoViewIfNeeded()
  const steps = 30
  for (let index = 0; index <= steps; index += 1) {
    if (((await content.textContent()) ?? '').includes(text)) return true
    await scroller.evaluate(async (element, ratio) => {
      element.scrollTop = (element.scrollHeight - element.clientHeight) * ratio
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, index / steps)
  }
  return ((await content.textContent()) ?? '').includes(text)
}
