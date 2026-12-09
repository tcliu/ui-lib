import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './tabs-keep-mounted.harness.svelte'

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

function tabButton(name: string): HTMLButtonElement {
  const button = [...target.querySelectorAll('button')].find(
    candidate => candidate.textContent?.trim() === name,
  )
  if (!(button instanceof HTMLButtonElement)) throw new Error(`missing tab: ${name}`)
  return button
}

function pane(path: string): HTMLElement | null {
  return target.querySelector<HTMLElement>(`[data-tabs-pane="${path}"]`)
}

describe('Tabs keepMounted', () => {
  it('unmounts the inactive pane by default', async () => {
    instance = mount(Harness, { target, props: {} })
    flushSync()

    expect(pane('one')).not.toBeNull()
    tabButton('Two').click()
    flushSync()

    expect(pane('one')).toBeNull()
    expect(pane('two')).not.toBeNull()
  })

  it('keeps every pane mounted and hides the inactive one', async () => {
    instance = mount(Harness, { target, props: { keepMounted: true } })
    flushSync()

    const input = target.querySelector<HTMLInputElement>('[aria-label="one input"]')
    input!.value = 'draft'
    tabButton('Two').click()
    flushSync()

    // The inactive pane stays in the DOM, hidden by the display utility (so a
    // host can re-present it; the attribute's UA rule is !important), with its
    // DOM-only state intact.
    expect(pane('one')).not.toBeNull()
    expect(pane('one')!.classList.contains('hidden')).toBe(true)
    expect(pane('two')).not.toBeNull()
    expect(pane('two')!.classList.contains('hidden')).toBe(false)
    expect(target.querySelector<HTMLInputElement>('[aria-label="one input"]')!.value).toBe('draft')

    tabButton('One').click()
    flushSync()
    expect(pane('one')!.classList.contains('hidden')).toBe(false)
    expect(target.querySelector<HTMLInputElement>('[aria-label="one input"]')!.value).toBe('draft')
  })
})
