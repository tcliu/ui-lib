import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './tabs-stacked.harness.svelte'
import SwitchHarness from './tabs-variant-switch.harness.svelte'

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

function pane(path: string): HTMLElement {
  const element = target.querySelector<HTMLElement>(`[data-tabs-pane="${path}"]`)
  if (!element) throw new Error(`missing pane: ${path}`)
  return element
}

function mountWith(props: Record<string, unknown>): void {
  instance = mount(Harness, { target, props })
  flushSync()
}

describe('Tabs stacked variant', () => {
  it('drops the strip and lays every pane in one column', () => {
    mountWith({})

    expect(target.querySelector('[data-tabs-header]')).toBeNull()
    expect(target.querySelectorAll('button')).toHaveLength(0)
    // A pane can carry a floor and the column's leftover as its own data.
    expect(pane('one').classList.contains('flex')).toBe(true)
    expect(pane('one').getAttribute('style')).toContain('min-height: 7rem')
    expect(pane('one').classList.contains('flex-1')).toBe(true)
    // A hidden pane stays mounted but out of the column.
    expect(pane('two').classList.contains('hidden')).toBe(true)
    // The column gap rides the size axis rather than a local literal.
    expect(target.firstElementChild?.getAttribute('style')).toContain('--tabs-stack-gap: 12px')
  })

  it('ignores the pane data while tabbed', () => {
    mountWith({ variant: 'underline', activePath: 'two' })

    expect(target.querySelector('[data-tabs-header]')).not.toBeNull()
    // `pane.hidden` is stacked-only: the active pane shows even when marked.
    expect(pane('two').classList.contains('hidden')).toBe(false)
    expect(pane('two').textContent).toContain('two')
    expect(pane('one').classList.contains('hidden')).toBe(true)
    // The stacked floor never leaks into the tabbed pane.
    expect(pane('one').getAttribute('style')).toBeNull()
  })

  it('keeps the pane element across a presentation switch', () => {
    instance = mount(SwitchHarness, { target })
    flushSync()

    // A caller mounts live content into the pane element it was handed (a
    // compiled demo); moving between presentations must not replace it.
    const before = pane('one')
    before.append('kept')

    const toggle = target.querySelector<HTMLButtonElement>('[data-toggle-variant]')
    if (!toggle) throw new Error('missing variant toggle')
    toggle.click()
    flushSync()

    expect(target.querySelector('[data-tabs-header]')).not.toBeNull()
    expect(pane('one')).toBe(before)
    expect(pane('one').textContent).toContain('kept')
  })
})
