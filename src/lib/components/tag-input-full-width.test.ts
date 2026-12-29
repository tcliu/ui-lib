import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import TagInput from './TagInput.svelte'
import { TEXT_INPUT_RATIOS } from './text-input-metrics'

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

function mountInput(props: Record<string, unknown> = {}): HTMLElement {
  instance = mount(TagInput, { target, props })
  flushSync()
  return target.firstElementChild as HTMLElement
}

describe('TagInput full width', () => {
  it('stretches the tag row to its container with fullWidth', () => {
    const root = mountInput({ fullWidth: true })
    expect(root.className).toContain('w-full')
    expect(root.className).toContain('min-w-0')
  })

  it('stretches the outside clear row with fullWidth', () => {
    const root = mountInput({
      value: ['svelte'],
      clearable: true,
      clearPlacement: 'outside',
      fullWidth: true,
    })
    expect(root.className).toContain('w-full')
    expect(root.className).toContain('min-w-0')
  })

  it('leaves the row sized by its caller when fullWidth is unset', () => {
    const root = mountInput()
    expect(root.className.split(/\s+/)).not.toContain('w-full')
    expect(root.className.split(/\s+/)).not.toContain('min-w-0')
  })

  it('sizes the field like TextInput with an entry caret-line floor', async () => {
    const root = mountInput({ value: ['svelte'] })
    expect(root.style.width).toBe(`${16 * TEXT_INPUT_RATIOS.width}px`)
    const input = target.querySelector('input[role=combobox]') as HTMLInputElement
    expect(input.style.width).toBe('')
    expect(input.className.split(/\s+/)).toContain('flex-1')
    const floor = Number(/--tag-input-min-w:\s*([\d.]+)/.exec(root.getAttribute('style') ?? '')?.[1])
    expect(floor).toBeCloseTo(0.75 * 16)
  })

  it('lets the entry fill either the fixed or stretched row', () => {
    mountInput({ value: ['svelte'], fullWidth: true })
    const input = target.querySelector('input[role=combobox]') as HTMLInputElement
    expect(input.className.split(/\s+/)).toContain('flex-1')
    expect(input.className.split(/\s+/)).not.toContain('flex-none')
  })

  it('reserves the inside-clear gutter on a full-width field', async () => {
    const root = mountInput({
      value: ['svelte'],
      clearable: true,
      clearPlacement: 'inside',
      fullWidth: true,
    })
    expect(root.className).toContain('w-full')
    expect(root.getAttribute('style')).toMatch(/padding-right:\s*var\(--clear-gutter\)/)
    expect(root.getAttribute('style')).not.toMatch(/(^|;)\s*width:/)

    // The gutter stays reserved while the default value hides the cross.
    await unmount(instance!)
    instance = null
    const atDefault = mountInput({
      value: ['svelte'],
      defaultValue: ['svelte'],
      clearable: true,
      clearPlacement: 'inside',
      fullWidth: true,
    })
    expect(atDefault.getAttribute('style')).toMatch(/padding-right:\s*var\(--clear-gutter\)/)
  })
})
