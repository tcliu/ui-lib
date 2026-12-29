import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NumberRangePage from './+page.svelte'

vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/components/number-range') },
}))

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

function demo(): HTMLElement {
  const element = target.querySelector<HTMLElement>('[data-showcase-demo]')
  if (!element) {
    throw new Error('demo block not found')
  }
  return element
}

function toggleButton(label: string): HTMLButtonElement {
  const button = target.querySelector<HTMLButtonElement>(
    `[data-showcase-props] button[aria-label="${label}"]`,
  )
  if (!button) {
    throw new Error(`toggle "${label}" not found`)
  }
  return button
}

describe('NumberRange showcase demo eye wiring', () => {
  it('omits an eye-off bound seed, prop, callback, and readout while keeping data parked', () => {
    instance = mount(NumberRangePage, { target })
    flushSync()
    const minInput = demo().querySelector<HTMLInputElement>('input[aria-label="Amount range Min"]')!
    const maxInput = demo().querySelector<HTMLInputElement>('input[aria-label="Amount range Max"]')!
    expect(minInput.value).toBe('25')
    expect(maxInput.value).toBe('75')
    expect(demo().textContent).toContain('from: 25 · to: 75')

    toggleButton('Unapply from').click()
    flushSync()
    expect(minInput.value).toBe('')
    expect(maxInput.value).toBe('75')
    expect(demo().textContent).toContain('to: 75')
    expect(demo().textContent).not.toContain('from:')

    toggleButton('Apply from').click()
    flushSync()
    expect(minInput.value).toBe('25')
    expect(demo().textContent).toContain('from: 25 · to: 75')
  })
})
