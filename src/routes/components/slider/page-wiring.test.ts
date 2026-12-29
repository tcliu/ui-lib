import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SliderPage from './+page.svelte'

vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/components/slider') },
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

function rangeInput(): HTMLInputElement {
  const input = demo().querySelector<HTMLInputElement>('input[type="range"]')
  if (!input) {
    throw new Error('slider input not found')
  }
  return input
}

function thumbs(): HTMLElement[] {
  return [...demo().querySelectorAll<HTMLElement>('[role="slider"]')]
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

describe('Slider showcase demo eye wiring', () => {
  it('omits the optional values prop and readout while its eye is off', () => {
    instance = mount(SliderPage, { target })
    flushSync()
    expect(thumbs().map(thumb => thumb.getAttribute('aria-valuenow'))).toEqual(['25', '50', '75'])
    expect(demo().textContent).toContain('values: 25, 50, 75')

    toggleButton('Unapply values').click()
    flushSync()
    expect(thumbs()).toHaveLength(0)
    expect(rangeInput().value).toBe('0')
    expect(demo().textContent).not.toContain('values:')

    toggleButton('Apply values').click()
    flushSync()
    expect(thumbs().map(thumb => thumb.getAttribute('aria-valuenow'))).toEqual(['25', '50', '75'])
    expect(demo().textContent).toContain('values: 25, 50, 75')
  })

  it('resets required min/max to their defaults when their eye turns off', () => {
    instance = mount(SliderPage, { target })
    flushSync()
    const minInput = target.querySelector<HTMLInputElement>('input[aria-label="min value"]')!
    minInput.value = '25'
    minInput.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(thumbs()[0]!.getAttribute('aria-valuemin')).toBe('25')

    toggleButton('Unapply min').click()
    flushSync()
    expect(minInput.value).toBe('0')
    expect(thumbs()[0]!.getAttribute('aria-valuemin')).toBe('0')
    expect(toggleButton('Apply min')).toBeTruthy()

    const maxInput = target.querySelector<HTMLInputElement>('input[aria-label="max value"]')!
    maxInput.value = '80'
    maxInput.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(thumbs()[2]!.getAttribute('aria-valuemax')).toBe('80')

    toggleButton('Unapply max').click()
    flushSync()
    expect(maxInput.value).toBe('100')
    expect(thumbs()[2]!.getAttribute('aria-valuemax')).toBe('100')
    expect(toggleButton('Apply max')).toBeTruthy()
  })
})
