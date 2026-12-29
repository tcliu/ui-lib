import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import { INPUT_RATIOS } from './input-chrome'
import { CLEAR_RATIOS, TEXT_INPUT_RATIOS } from './text-input-metrics'
import TagInput from './TagInput.svelte'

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
// Every --tag-* metric rides the container's inline style, so read it there.
const styleOf = (): string => target.firstElementChild?.getAttribute('style') ?? ''
const num = (style: string, name: string): number => Number(new RegExp(`--${name}:\\s*([\\d.]+)`).exec(style)?.[1])

describe('TagInput dimension ratios', () => {
  it('keeps font, line, padding, and gap a constant ratio of the size', async () => {
    for (const name of Object.keys(AXIS) as (keyof typeof AXIS)[]) {
      const px = AXIS[name]
      if (instance) {
        await unmount(instance)
        instance = null
      }
      instance = mount(TagInput, { target, props: { value: ['svelte'], options: [], size: name } })
      flushSync()
      const style = styleOf()
      expect(num(style, 'tag-font') / px).toBeCloseTo(INPUT_RATIOS.font)
      expect(num(style, 'tag-line') / px).toBeCloseTo(INPUT_RATIOS.line)
      expect(num(style, 'tag-radius') / px).toBeCloseTo(INPUT_RATIOS.radius)
      expect(num(style, 'tag-pad-x') / px).toBeCloseTo(INPUT_RATIOS.padX)
      expect(num(style, 'tag-pad-y') / px).toBeCloseTo(INPUT_RATIOS.padY)
      expect(num(style, 'tag-gap') / px).toBeCloseTo(0.375)
      // The entry takes the shared TextInput width at render and flexes over
      // the remaining row; its caret floor keeps a new line when no room is left.
      expect(num(style, 'tag-input-width') / px).toBeCloseTo(TEXT_INPUT_RATIOS.width)
      expect(num(style, 'tag-input-width')).toBeGreaterThan(num(style, 'tag-line'))
      expect(num(style, 'tag-input-min-w') / px).toBeCloseTo(0.75)
      expect(num(style, 'tag-input-min-w')).toBeLessThan(num(style, 'tag-line'))
      expect(num(style, 'tag-panel-gap') / px).toBeCloseTo(0.15)
      // The container's padding lands on a same-size text field's box, empty
      // or filled.
      expect(num(style, 'tag-line') + 2 * num(style, 'tag-pad-y')).toBeCloseTo(
        px * (INPUT_RATIOS.line + 2 * INPUT_RATIOS.padY),
      )
      // The built-in chip sizes itself from the same dimension.
      const chip = target.querySelector<HTMLElement>('[style*="--chip-font"]')
      expect(num(chip?.getAttribute('style') ?? '', 'chip-font') / px).toBeCloseTo(0.75)
    }
  })

  it('scales continuously for a custom numeric size', () => {
    instance = mount(TagInput, { target, props: { value: [], options: [], size: 20 } })
    flushSync()
    expect(num(styleOf(), 'tag-font')).toBeCloseTo(17.5)
  })

  it('merges a partial ratios override and carries the clear slot', () => {
    instance = mount(TagInput, {
      target,
      props: {
        value: ['svelte'],
        options: [],
        size: 16,
        clearable: true,
        ratios: { padX: 0.75, padY: 0.5, gap: 0.5, inputWidth: 6, clearGutter: 2 },
      },
    })
    flushSync()
    const style = styleOf()
    expect(num(style, 'tag-pad-x')).toBeCloseTo(12)
    expect(num(style, 'tag-pad-y')).toBeCloseTo(8)
    expect(num(style, 'tag-gap')).toBeCloseTo(8)
    expect(num(style, 'tag-input-width')).toBeCloseTo(96)
    // The cross's inset follows the resolved padding, while its gutter is part of
    // the set.
    expect(num(style, 'clear-inset')).toBeCloseTo(12)
    expect(num(style, 'clear-gutter')).toBeCloseTo(32)
  })

  it('sizes the clear cross on the shared text-field clear metrics', () => {
    instance = mount(TagInput, {
      target,
      props: { value: ['b'], defaultValue: ['a'], clearable: true, size: 16 },
    })
    flushSync()
    const style = styleOf()
    // The same trimmed button, reserved slot, and gutter as `TextInput`, with
    // the inset following the shared horizontal padding.
    expect(num(style, 'clear-button')).toBeCloseTo(CLEAR_RATIOS.clearButton * 16)
    expect(num(style, 'clear-box')).toBeCloseTo(CLEAR_RATIOS.clearBox * 16)
    expect(num(style, 'clear-gutter')).toBeCloseTo(CLEAR_RATIOS.clearGutter * 16)
    expect(num(style, 'clear-inset')).toBeCloseTo(INPUT_RATIOS.padX * 16)
  })
})
