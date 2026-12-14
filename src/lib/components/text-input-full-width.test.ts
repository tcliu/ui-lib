import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import TextInput from './TextInput.svelte'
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

function mountInput(props: Record<string, unknown>): HTMLInputElement {
  if (instance) {
    unmount(instance)
    instance = null
  }
  instance = mount(TextInput as Parameters<typeof mount>[0], { target, props })
  flushSync()
  const input = target.querySelector('input')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('input not found')
  }
  return input
}

describe('TextInput full width', () => {
  it('fills the caller box in the bordered variant', () => {
    const className = mountInput({ value: '', ariaLabel: 'x', fullWidth: true }).className
    expect(className).toContain('w-full')
    expect(className).toContain('min-w-0')
  })

  it('fills the caller box in the embedded variant', () => {
    // The embedded chrome carries no width of its own, so the flag must supply
    // both the stretch and the shrink floor.
    const className = mountInput({ value: '', ariaLabel: 'x', variant: 'embedded', fullWidth: true }).className
    expect(className).toContain('w-full')
    expect(className).toContain('min-w-0')
  })

  it('leaves the embedded field sized by its caller when fullWidth is unset', () => {
    const className = mountInput({ value: '', ariaLabel: 'x', variant: 'embedded' }).className
    expect(className).not.toContain('w-full')
    expect(className).not.toContain('min-w-0')
  })

  it('keeps the stretch when a caller replaces the input class', () => {
    const className = mountInput({ value: '', ariaLabel: 'x', inputClass: 'custom-input', fullWidth: true }).className
    expect(className).toContain('custom-input')
    expect(className).toContain('w-full')
  })

  it('stretches the trailer row so an outside clear stays at the far edge', () => {
    mountInput({ value: 'text', ariaLabel: 'x', clearable: true, clearPlacement: 'outside', fullWidth: true })
    const row = target.querySelector('span')
    expect(row?.className).toContain('w-full')
    expect(row?.className).toContain('min-w-0')
  })

  it('stretches the frame that carries an in-field adornment', () => {
    // The frame is the field's root, so a flex row sizes this element rather
    // than the input inside it (PasswordInput always renders one for its eye).
    mountInput({ value: '', ariaLabel: 'x', clearable: true, clearPlacement: 'inside', fullWidth: true })
    const frame = target.firstElementChild
    expect(frame?.className).toContain('w-full')
    expect(frame?.className).toContain('min-w-0')
  })

  it('keeps the default width on the frame while fullWidth is unset', () => {
    mountInput({ value: '', ariaLabel: 'x', clearable: true, clearPlacement: 'inside' })
    const frame = target.firstElementChild as HTMLElement
    expect(frame.className).not.toContain('w-full')
    expect(frame.getAttribute('style')).toContain(`width: ${16 * TEXT_INPUT_RATIOS.width}px`)
    expect(frame.getAttribute('style')).toContain('max-width: 100%')
  })
})

describe('TextInput default width', () => {
  it('keeps a bordered field at its size-scaled default width', () => {
    const input = mountInput({ value: '', ariaLabel: 'x' })
    expect(input.getAttribute('style')).toContain(`; width: ${16 * TEXT_INPUT_RATIOS.width}px`)
    expect(input.getAttribute('style')).toContain('max-width: 100%')
  })

  it('hands the width to the row with fullWidth', () => {
    const input = mountInput({ value: '', ariaLabel: 'x', fullWidth: true })
    expect(input.className).toContain('w-full')
    expect(input.getAttribute('style')).not.toContain(`; width: ${16 * TEXT_INPUT_RATIOS.width}px`)
  })

  it('leaves an embedded field sized by its caller', () => {
    const input = mountInput({ value: '', ariaLabel: 'x', variant: 'embedded' })
    expect(input.getAttribute('style')).not.toContain(`; width: ${16 * TEXT_INPUT_RATIOS.width}px`)
  })

  it('keeps a caller inputStyle width', () => {
    const input = mountInput({ value: '', ariaLabel: 'x', inputStyle: 'width:6rem' })
    expect(input.getAttribute('style')).toContain('width: 6rem')
    expect(input.getAttribute('style')).not.toContain(`; width: ${16 * TEXT_INPUT_RATIOS.width}px`)
  })

  it('leaves sizing to an inputClass override', () => {
    const input = mountInput({ value: '', ariaLabel: 'x', inputClass: 'custom-input' })
    expect(input.getAttribute('style')).not.toContain(`; width: ${16 * TEXT_INPUT_RATIOS.width}px`)
    expect(input.getAttribute('style')).not.toContain('max-width: 100%')
  })

  it('puts the default width on the trailer row when a clear follows', () => {
    mountInput({ value: 'text', ariaLabel: 'x', clearable: true, clearPlacement: 'outside' })
    const row = target.firstElementChild as HTMLElement
    expect(row.getAttribute('style')).toContain(`width: ${16 * TEXT_INPUT_RATIOS.width}px`)
    expect(row.getAttribute('style')).toContain('max-width: 100%')
  })
})
