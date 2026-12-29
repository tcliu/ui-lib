import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './tabs-size.harness.svelte'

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

const AXIS = { xs: 12, sm: 14, md: 16, lg: 18, xl: 20 } as const
// Every --tabs-* metric rides the root div's inline style.
const styleOf = (): string => target.firstElementChild?.getAttribute('style') ?? ''
const num = (style: string, key: string): number => Number(new RegExp(`--tabs-${key}:\\s*([\\d.]+)`).exec(style)?.[1])

describe('Tabs dimension ratios', () => {
  it('keeps font, tab padding/radius, and nav chrome a constant ratio of the size', async () => {
    for (const name of Object.keys(AXIS) as (keyof typeof AXIS)[]) {
      const px = AXIS[name]
      if (instance) {
        await unmount(instance)
        instance = null
      }
      instance = mount(Harness, { target, props: { size: name } })
      flushSync()
      const style = styleOf()
      expect(num(style, 'font') / px).toBeCloseTo(0.875)
      expect(num(style, 'pad-x') / px).toBeCloseTo(0.75)
      expect(num(style, 'pad-y') / px).toBeCloseTo(0.5)
      expect(num(style, 'radius') / px).toBeCloseTo(0.5)
      expect(num(style, 'nav-pad') / px).toBeCloseTo(0.25)
      expect(num(style, 'nav-radius') / px).toBeCloseTo(0.75)
      expect(num(style, 'header-margin') / px).toBeCloseTo(0.5)
      expect(num(style, 'stack-gap') / px).toBeCloseTo(0.75)
      expect(num(style, 'icon-slot') / px).toBeCloseTo(1)
      expect(num(style, 'icon') / px).toBeCloseTo(0.8125)
      expect(num(style, 'icon-gap') / px).toBeCloseTo(0.46875)
    }
  })

  it('keeps the segmented and footer bars on their own fixed ratios', async () => {
    for (const [variant, ratios] of [
      [
        'segmented',
        {
          font: 0.875,
          'pad-x': 0.625,
          'pad-y': 0.375,
          radius: 0.375,
          'nav-pad': 0.125,
          'nav-radius': 0.5,
          'nav-gap': 0.125,
          'icon-gap': 0.46875,
          'icon-slot': 1,
          icon: 0.8125,
        },
      ],
      [
        'footer',
        { font: 0.625, 'pad-x': 0.75, 'pad-y': 0.375, 'icon-gap': 0.14375, 'icon-slot': 1, icon: 0.8125 },
      ],
    ] as const) {
      for (const name of Object.keys(AXIS) as (keyof typeof AXIS)[]) {
        if (instance) {
          await unmount(instance)
          instance = null
        }
        instance = mount(Harness, { target, props: { size: name, variant } })
        flushSync()
        const style = styleOf()
        const px = AXIS[name]
        for (const [key, ratio] of Object.entries(ratios)) {
          expect(num(style, key) / px).toBeCloseTo(ratio)
        }
      }
    }
  })

  it('scales continuously for a custom numeric size', () => {
    instance = mount(Harness, { target, props: { size: 20 } })
    flushSync()
    expect(num(styleOf(), 'font')).toBeCloseTo(17.5)
  })
})
