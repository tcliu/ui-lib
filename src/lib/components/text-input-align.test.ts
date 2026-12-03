import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import TextInput from './TextInput.svelte'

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

describe('TextInput text alignment', () => {
  it('maps logical alignments to the text utilities', () => {
    expect(mountInput({ value: '', ariaLabel: 'x', textAlign: 'start' }).className).toContain('text-start')
    expect(mountInput({ value: '', ariaLabel: 'x', textAlign: 'center' }).className).toContain('text-center')
    expect(mountInput({ value: '', ariaLabel: 'x', textAlign: 'end' }).className).toContain('text-end')
  })

  it('leaves the alignment unset by default', () => {
    const className = mountInput({ value: '', ariaLabel: 'x' }).className
    expect(className).not.toContain('text-start')
    expect(className).not.toContain('text-center')
    expect(className).not.toContain('text-end')
  })

  it('keeps alignment when a caller replaces the input class', () => {
    const className = mountInput({ value: '', ariaLabel: 'x', inputClass: 'custom-input', textAlign: 'end' }).className
    expect(className).toContain('custom-input')
    expect(className).toContain('text-end')
  })
})
