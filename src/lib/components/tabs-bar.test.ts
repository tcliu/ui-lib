import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './tabs-bar.harness.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

function mountWith(props: Record<string, unknown>): void {
  instance = mount(Harness, { target, props })
  flushSync()
}

describe('Tabs segmented navigation and footer bars', () => {
  it('renders nav-only segmented links with icons and caller classes on the bar', () => {
    mountWith({ variant: 'segmented', pathname: '/portfolios/preview', matchPath: 'prefix', className: 'max-sm:hidden' })

    const root = target.querySelector<HTMLElement>('[data-tabs-root]')
    expect(root?.classList.contains('contents')).toBe(true)
    const nav = target.querySelector<HTMLElement>('nav[data-tabs-header]')
    expect(nav).not.toBeNull()
    expect(nav?.classList.contains('max-sm:hidden')).toBe(true)
    const links = [...target.querySelectorAll<HTMLAnchorElement>('a')]
    expect(links).toHaveLength(2)
    // A prefix match names the current section, not the current page.
    expect(links[0].getAttribute('aria-current')).toBe('true')
    expect(links[1].getAttribute('aria-current')).toBeNull()
    // No content snippets: the nav-only bar emits no pane wrappers.
    expect(target.querySelector('[data-tabs-pane]')).toBeNull()
  })

  it('scales the icon slot from the size dimension while the glyph keeps its ratio', () => {
    mountWith({ variant: 'segmented', size: 'lg', pathname: '/portfolios' })

    const root = target.querySelector<HTMLElement>('[data-tabs-root]')
    expect(root?.style.getPropertyValue('--tabs-icon-slot')).toBe('18px')
    expect(root?.style.getPropertyValue('--tabs-icon')).toBe('14.625px')
  })

  it('keeps exact matching as the default for route mode', () => {
    mountWith({ variant: 'segmented', pathname: '/portfolios/preview' })

    const links = [...target.querySelectorAll<HTMLAnchorElement>('a')]
    expect(links.every(link => link.getAttribute('aria-current') === null)).toBe(true)
  })

  it('marks an exact prefix match as the current page', () => {
    mountWith({ variant: 'segmented', pathname: '/portfolios', matchPath: 'prefix' })
    expect(target.querySelector<HTMLAnchorElement>('a')?.getAttribute('aria-current')).toBe('page')
  })

  it('marks no tab current when a prefix route matches nothing', () => {
    mountWith({ variant: 'segmented', pathname: '/elsewhere', matchPath: 'prefix' })
    expect(target.querySelector('[aria-current]')).toBeNull()
  })

  it('resolves one longest matching tab and its pane for nested prefix paths', () => {
    mountWith({
      variant: 'segmented',
      pathname: '/portfolios/detail',
      matchPath: 'prefix',
      paths: 'nested',
      withContent: true,
    })

    const links = [...target.querySelectorAll<HTMLAnchorElement>('a')]
    expect(links[0].getAttribute('aria-current')).toBe('true')
    expect(links[1].getAttribute('aria-current')).toBe('page')
    expect(target.querySelectorAll('[aria-current]')).toHaveLength(2)
    const panes = [...target.querySelectorAll<HTMLElement>('[data-tabs-pane]')]
    expect(panes).toHaveLength(1)
    expect(panes[0].getAttribute('data-tabs-pane')).toBe('/portfolios/detail')
    expect(panes[0].textContent).toContain('Detail pane')
  })

  it('keeps the header-row wrapper when a segmented bar carries content or a toolbar', () => {
    mountWith({
      variant: 'segmented',
      pathname: '/portfolios',
      withContent: true,
      withToolbar: true,
    })

    const root = target.querySelector<HTMLElement>('[data-tabs-root]')
    expect(root?.classList.contains('contents')).toBe(false)
    const header = target.querySelector<HTMLElement>('[data-tabs-header]')
    expect(header?.tagName).toBe('DIV')
    expect(header?.parentElement).toBe(root)
    expect(target.querySelector('[data-tabs-pane="/portfolios"]')?.textContent).toContain('Portfolios pane')
    expect(target.textContent).toContain('Toolbar')
  })

  it('renders the footer bar below its content as equal column cells', () => {
    mountWith({
      variant: 'footer',
      pathname: '/option-simulator',
      className: 'sm:hidden',
      withContent: true,
    })

    const nav = target.querySelector<HTMLElement>('nav[data-tabs-header]')
    expect(nav?.classList.contains('sm:hidden')).toBe(true)
    const root = target.querySelector<HTMLElement>('[data-tabs-root]')
    expect(root?.lastElementChild).toBe(nav)
    const links = [...target.querySelectorAll<HTMLAnchorElement>('a')]
    expect(links).toHaveLength(2)
    expect(links.every(link => link.querySelector('svg') !== null)).toBe(true)
    expect(links.map(link => link.textContent?.trim())).toEqual(['Portfolios', 'Options'])
    expect(links[1].getAttribute('aria-current')).toBe('page')
  })

  it('keeps the icon out of the accessible name', () => {
    mountWith({ variant: 'segmented', pathname: '/portfolios' })

    const link = target.querySelector<HTMLAnchorElement>('a')
    expect(link?.textContent?.trim()).toBe('Portfolios')
    expect(link?.querySelector('span[aria-hidden="true"]')).not.toBeNull()
  })

  it('uses the selection group in state-driven bar mode', () => {
    mountWith({ variant: 'segmented', activePath: '/option-simulator' })

    expect(target.querySelector('nav')).toBeNull()
    const group = target.querySelector('[role="group"]')
    expect(group).not.toBeNull()
    const buttons = [...target.querySelectorAll<HTMLButtonElement>('button')]
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true')
  })
})
