import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Slider, { SLIDER_RATIOS, resolveSliderRatios } from './Slider.svelte'
import Harness from './slider.harness.svelte'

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
  vi.unstubAllGlobals()
})

async function mountComponent(component: unknown, props: Record<string, unknown> = {}) {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  instance = mount(component as Parameters<typeof mount>[0], { target, props })
  flushSync()
  return instance
}

function rect(left: number, width: number): DOMRect {
  return {
    x: left,
    y: 0,
    left,
    top: 0,
    right: left + width,
    bottom: 1,
    width,
    height: 1,
    toJSON: () => ({}),
  } as DOMRect
}

function rangeInput(): HTMLInputElement {
  return target.querySelector<HTMLInputElement>('input[type="range"]')!
}

function thumbs(): HTMLElement[] {
  return [...target.querySelectorAll<HTMLElement>('[role="slider"]')]
}

function track(): HTMLElement {
  return target.querySelector<HTMLElement>('[role="presentation"]')!
}

describe('Slider single mode', () => {
  it('renders a native range with the shared track and thumb chrome', async () => {
    expect(resolveSliderRatios().trackArea).toBe(SLIDER_RATIOS.thumb)
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      step: 5,
      values: [40],
      ariaLabel: 'Volume',
      ariaValueText: (value: number) => `${value}%`,
    })
    const input = rangeInput()
    expect(input.getAttribute('aria-label')).toBe('Volume')
    expect(input.getAttribute('aria-valuetext')).toBe('40%')
    expect(input.min).toBe('0')
    expect(input.max).toBe('100')
    expect(input.step).toBe('5')
    expect(input.value).toBe('40')
    expect(target.querySelector('.bg-slate-700')).not.toBeNull()
    const fill = target.querySelector<HTMLElement>('.bg-cyan-500')!
    expect(fill.getAttribute('style')).toContain('* 0.4')
    const thumb = target.querySelector<HTMLElement>('.bg-cyan-400')!
    expect(thumb.getAttribute('style')).toContain('* 0.4')
    expect(thumb.className).toContain('peer-focus-visible:ring-2')
  })

  it('falls back to a single floor thumb when values are omitted', async () => {
    await mountComponent(Slider, { min: 10, max: 100, ariaLabel: 'Volume' })
    expect(rangeInput().value).toBe('10')
    expect(thumbs()).toHaveLength(0)
  })

  it('reports single input values through onValuesChange', async () => {
    const onValuesChange = vi.fn()
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [40],
      ariaLabel: 'Volume',
      onValuesChange,
    })
    const input = rangeInput()
    input.value = '65'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([65], 0)
  })

  it('forwards interaction hooks and keydown for caller-owned windows', async () => {
    const onInteractionStart = vi.fn()
    const onInteractionEnd = vi.fn()
    const onKeydown = vi.fn()
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [40],
      ariaLabel: 'Volume',
      onInteractionStart,
      onInteractionEnd,
      onKeydown,
    })
    const input = rangeInput()
    input.dispatchEvent(new Event('focus', { bubbles: true }))
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    input.dispatchEvent(new Event('blur', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(onInteractionStart).toHaveBeenCalledTimes(2)
    expect(onInteractionEnd).toHaveBeenCalledTimes(1)
    expect(onKeydown).toHaveBeenCalledTimes(1)
  })

  it('dims and disables the input while disabled or read-only', async () => {
    for (const flag of ['disabled', 'readonly'] as const) {
      const onValuesChange = vi.fn()
      await mountComponent(Slider, {
        min: 0,
        max: 100,
        values: [40],
        ariaLabel: 'Volume',
        [flag]: true,
        onValuesChange,
      })
      const input = rangeInput()
      expect(input.disabled).toBe(true)
      expect(input.parentElement!.className).toContain('opacity-40')
      input.value = '80'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      expect(onValuesChange).not.toHaveBeenCalled()
    }
  })

  it('accepts ratio overrides and size scaling', async () => {
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [40],
      ariaLabel: 'Volume',
      size: 20,
      ratios: { trackHeight: 1, thumb: 0.5 },
    })
    const style = rangeInput().parentElement!.getAttribute('style') ?? ''
    // The track area follows the overridden thumb rather than staying at the
    // default 0.875 height.
    expect(style).toMatch(/--slider-track-area:\s*10px/)
    expect(style).toMatch(/--slider-track-height:\s*20px/)
    expect(style).toMatch(/--slider-thumb:\s*10px/)
  })

  it('scales the custom tooltip chrome and gap from its own ratios', async () => {
    expect('tooltipLine' in SLIDER_RATIOS).toBe(false)
    expect(resolveSliderRatios({ tooltipFont: 0.5 }).tooltipLine).toBeCloseTo(0.5 * (4 / 3))

    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [40],
      ariaLabel: 'Volume',
      valueTooltip: (value: number) => `${value}%`,
      size: 20,
      ratios: { tooltipGap: 0.5, tooltipFont: 0.5, tooltipPadX: 1, tooltipPadY: 0.5, tooltipRadius: 0.5 },
    })
    rangeInput().dispatchEvent(new MouseEvent('pointerenter'))
    flushSync()
    const tip = target.querySelector<HTMLElement>('[role="tooltip"]')!
    const style = tip.getAttribute('style') ?? ''
    const metric = (key: string) =>
      Number(new RegExp(`--tip-${key}:\\s*([\\d.]+)`).exec(style)?.[1])
    expect(metric('gap')).toBe(10)
    expect(metric('font')).toBe(10)
    expect(metric('line')).toBeCloseTo(10 * (4 / 3))
    expect(metric('pad-x')).toBe(20)
    expect(metric('pad-y')).toBe(10)
    expect(metric('radius')).toBe(10)
    expect(style).toMatch(/bottom:\s*calc\(100% \+ var\(--tip-gap\)\)/)

    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [40],
      ariaLabel: 'Volume',
      valueTooltip: (value: number) => `${value}%`,
    })
    rangeInput().dispatchEvent(new MouseEvent('pointerenter'))
    flushSync()
    const defaultStyle = target.querySelector<HTMLElement>('[role="tooltip"]')!.getAttribute('style') ?? ''
    const defaultMetric = (key: string) =>
      Number(new RegExp(`--tip-${key}:\\s*([\\d.]+)`).exec(defaultStyle)?.[1])
    expect(defaultMetric('gap')).toBe(6)
    expect(defaultMetric('font')).toBe(12)
    expect(defaultMetric('line')).toBe(16)
    expect(defaultMetric('pad-x')).toBe(8)
    expect(defaultMetric('pad-y')).toBe(4)
    expect(defaultMetric('radius')).toBe(4)
  })

  it('shows a custom value tooltip while the whole single slider is hovered or dragged', async () => {
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      step: 1,
      values: [40],
      ariaLabel: 'Volume',
      valueTooltip: (value: number) => `${Math.round(value)}%`,
    })
    const input = rangeInput()
    input.dispatchEvent(new MouseEvent('pointerenter'))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')?.textContent).toBe('40%')
    // Any hover over the track keeps the value tooltip visible, not only the
    // thumb's own hit area.
    input.dispatchEvent(new MouseEvent('pointermove', { clientX: 160, bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')?.textContent).toBe('40%')
    input.dispatchEvent(new MouseEvent('pointerleave', { bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')).toBeNull()
    input.dispatchEvent(new MouseEvent('pointerdown', { clientX: 150, bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')?.textContent).toBe('40%')
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')).toBeNull()
  })

  it('shows a custom tooltip for the hovered or focused multi thumb', async () => {
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [25, 75],
      ariaLabel: 'Amount',
      valueTooltip: (value: number, index: number) => `${index + 1}: ${value}%`,
    })
    const [lower, upper] = thumbs()
    lower.dispatchEvent(new MouseEvent('pointerenter', { bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')?.textContent).toBe('1: 25%')
    lower.dispatchEvent(new MouseEvent('pointerleave', { bubbles: true }))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')).toBeNull()
    upper.dispatchEvent(new FocusEvent('focus'))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')?.textContent).toBe('2: 75%')
    upper.dispatchEvent(new FocusEvent('blur'))
    flushSync()
    expect(target.querySelector('[role="tooltip"]')).toBeNull()
  })

  it('renders a continuous range and snaps in JS when snapBase is off the min grid', async () => {
    const onValuesChange = vi.fn()
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      step: 10,
      snapBase: 5,
      values: [25],
      ariaLabel: 'Volume',
      onValuesChange,
    })
    const input = rangeInput()
    expect(input.getAttribute('step')).toBe('any')
    input.value = '58'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([55], 0)

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([35], 0)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([100], 0)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([0], 0)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    expect(onValuesChange).toHaveBeenLastCalledWith([100], 0)
  })
})

describe('Slider multi-thumb mode', () => {
  it('renders two labeled thumbs and projects the ends', async () => {
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [25, 75],
      ariaLabel: 'Amount',
    })
    const [lower, upper] = thumbs()
    expect(lower.getAttribute('aria-label')).toBe('Amount Min slider')
    expect(upper.getAttribute('aria-label')).toBe('Amount Max slider')
    expect(lower.getAttribute('aria-valuenow')).toBe('25')
    expect(upper.getAttribute('aria-valuenow')).toBe('75')
    expect(lower.getAttribute('style')).toContain('left: 25%')
    expect(upper.getAttribute('style')).toContain('left: 75%')
    expect(target.querySelector('input[type="range"]')).toBeNull()
    const rootTrack = track()
    expect(rootTrack.className).toContain('touch-none')
    expect(rootTrack.className).toContain('select-none')
  })

  it('renders three or more ordered thumbs with neighbor bounds and one outer fill', async () => {
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      values: [80, 20, 50],
      ariaLabel: 'Breakpoints',
    })
    const rendered = thumbs()
    expect(rendered.map(thumb => thumb.getAttribute('aria-label'))).toEqual([
      'Breakpoints Min slider',
      'Breakpoints slider 2',
      'Breakpoints Max slider',
    ])
    expect(rendered.map(thumb => thumb.getAttribute('aria-valuenow'))).toEqual(['20', '50', '80'])
    expect(rendered.map(thumb => thumb.getAttribute('aria-valuemin'))).toEqual(['0', '20', '50'])
    expect(rendered.map(thumb => thumb.getAttribute('aria-valuemax'))).toEqual(['50', '80', '100'])
    expect(rendered.map(thumb => thumb.getAttribute('style'))).toEqual([
      expect.stringContaining('left: 20%'),
      expect.stringContaining('left: 50%'),
      expect.stringContaining('left: 80%'),
    ])
    const fill = target.querySelector<HTMLElement>('.bg-cyan-500')!
    expect(fill.getAttribute('style')).toContain('left: 20%')
    expect(fill.getAttribute('style')).toContain('width: 60%')
  })

  it('drags the nearer thumb and updates both ends', async () => {
    const api = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 10,
      initial: [20, 70],
    })) as { getValues: () => number[] }
    const rootTrack = track()
    vi.spyOn(rootTrack, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    rootTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 75, bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 80])
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 50, bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 50])
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    flushSync()

    rootTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([0, 50])
  })

  it('drags interior thumbs without crossing neighbors and reports the changed index', async () => {
    const onValuesChange = vi.fn()
    await mountComponent(Slider, {
      min: 0,
      max: 100,
      step: 10,
      values: [10, 30, 60, 90],
      ariaLabel: 'Amount',
      onValuesChange,
    })
    const rootTrack = track()
    vi.spyOn(rootTrack, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    rootTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 43, bubbles: true }))
    flushSync()
    expect(onValuesChange).toHaveBeenLastCalledWith([10, 40, 60, 90], 1)

    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 95, bubbles: true }))
    flushSync()
    expect(onValuesChange).toHaveBeenLastCalledWith([10, 60, 60, 90], 1)

    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 0, bubbles: true }))
    flushSync()
    expect(onValuesChange).toHaveBeenLastCalledWith([10, 10, 60, 90], 1)
    window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  })

  it('steps thumbs by keyboard with modifier acceleration and Home/End', async () => {
    const api = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 1,
      initial: [20, 80],
    })) as { getValues: () => number[] }
    const [lower, upper] = thumbs()
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([21, 80])
    lower.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()
    expect(api.getValues()).toEqual([31, 80])
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([31, 70])
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([31, 100])
  })

  it('allows equal neighbors but blocks crossing on keyboard moves', async () => {
    const api = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 10,
      initial: [20, 50, 80],
    })) as { getValues: () => number[] }
    const middle = thumbs()[1]!
    middle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 20, 80])
    middle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 20, 80])
    middle.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 80, 80])
    middle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([20, 80, 80])
  })

  it('snaps pointer and keyboard values on snapBase', async () => {
    const api = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 10,
      snapBase: 5,
      initial: [25, 75],
    })) as { getValues: () => number[] }
    const rootTrack = track()
    vi.spyOn(rootTrack, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
    rootTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 33, bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([35, 75])
    thumbs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(api.getValues()).toEqual([45, 75])
  })

  it('snaps inward when an opposite end sits off-grid', async () => {
    const upperApi = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 10,
      initial: [34, 75],
    })) as { getValues: () => number[] }
    const upper = thumbs()[1]!
    // Upper dragged down below the off-grid lower end snaps up to 40, not 34.
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    flushSync()
    expect(upperApi.getValues()).toEqual([34, 40])

    const lowerApi = (await mountComponent(Harness, {
      min: 0,
      max: 100,
      step: 10,
      initial: [34, 75],
    })) as { getValues: () => number[] }
    const lower = thumbs()[0]!
    // Lower dragged above the off-grid upper end snaps down to 70, not 75.
    lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    flushSync()
    expect(lowerApi.getValues()).toEqual([70, 75])
  })

  it('ignores input while disabled or read-only', async () => {
    for (const flag of ['disabled', 'readonly'] as const) {
      const api = (await mountComponent(Harness, {
        min: 0,
        max: 100,
        step: 10,
        initial: [20, 80],
        [flag]: true,
      })) as { getValues: () => number[] }
      const rootTrack = track()
      expect(rootTrack.className).toContain('opacity-40')
      const lower = thumbs()[0]!
      expect(lower.getAttribute('tabindex')).toBe('-1')
      vi.spyOn(rootTrack, 'getBoundingClientRect').mockReturnValue(rect(0, 100))
      rootTrack.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, bubbles: true }))
      lower.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      flushSync()
      expect(api.getValues()).toEqual([20, 80])
    }
  })
})
