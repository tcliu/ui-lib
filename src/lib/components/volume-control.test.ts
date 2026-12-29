import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import VolumeControl, { VOLUME_CONTROL_RATIOS } from './VolumeControl.svelte'
import Harness from './volume-control.harness.svelte'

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

function mountControl(component: unknown, props: Record<string, unknown> = {}) {
  instance = mount(component as Parameters<typeof mount>[0], { target, props })
  flushSync()
  return instance as { getValue?: () => number }
}

function button(): HTMLButtonElement {
  const element = target.querySelector('button')
  if (!element) {
    throw new Error('speaker button not found')
  }
  return element
}

function range(): HTMLInputElement {
  const element = target.querySelector<HTMLInputElement>('input[type="range"]')
  if (!element) {
    throw new Error('volume slider not found')
  }
  return element
}

describe('VolumeControl', () => {
  it('renders the speaker toggle and normalized slider with the shared gap and width metrics', () => {
    mountControl(VolumeControl, { value: 0.4, ariaLabel: 'Volume', onValueChange: () => {} })
    expect(button().getAttribute('aria-label')).toBe('Mute')
    expect(range().value).toBe('0.4')
    const style = target.firstElementChild?.getAttribute('style') ?? ''
    expect(style).toContain(`--volume-gap: ${16 * VOLUME_CONTROL_RATIOS.gap}px`)
    expect(style).toContain(`--volume-slider-width: ${16 * VOLUME_CONTROL_RATIOS.sliderWidth}px`)
  })

  it('honors ratio and size overrides', () => {
    mountControl(VolumeControl, {
      value: 0.4,
      ariaLabel: 'Volume',
      size: 'lg',
      ratios: { gap: 1, sliderWidth: 4 },
      onValueChange: () => {},
    })
    const style = target.firstElementChild?.getAttribute('style') ?? ''
    expect(style).toContain('--volume-gap: 18px')
    expect(style).toContain('--volume-slider-width: 72px')
  })

  it('toggles silent mode and restores the previous audible value', () => {
    const harness = mountControl(Harness, { initial: 0.4 })
    expect(button().getAttribute('aria-label')).toBe('Mute')
    button().click()
    flushSync()
    expect(harness.getValue!()).toBe(0)
    expect(button().getAttribute('aria-label')).toBe('Unmute')
    button().click()
    flushSync()
    expect(harness.getValue!()).toBe(0.4)
    expect(button().getAttribute('aria-label')).toBe('Mute')
  })

  it('restores the last audible level after the slider is dragged to zero', () => {
    const harness = mountControl(Harness, { initial: 0.35 })
    const input = range()
    input.value = '0'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(harness.getValue!()).toBe(0)
    expect(input.value).toBe('0')
    expect(button().getAttribute('aria-label')).toBe('Unmute')
    button().click()
    flushSync()
    expect(harness.getValue!()).toBe(0.35)
  })

  it('reports slider changes through onValueChange', () => {
    const onValueChange = vi.fn()
    mountControl(VolumeControl, { value: 0.4, ariaLabel: 'Volume', onValueChange })
    const input = range()
    input.value = '0.65'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(onValueChange).toHaveBeenLastCalledWith(0.65)
  })

  it('disables both controls and ignores toggles while disabled', () => {
    const harness = mountControl(Harness, { initial: 0.4, disabled: true })
    expect(button().disabled).toBe(true)
    expect(range().disabled).toBe(true)
    button().click()
    flushSync()
    expect(harness.getValue!()).toBe(0.4)
  })
})
