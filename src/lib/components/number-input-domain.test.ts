import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './number-input-domain.harness.svelte'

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

function range(): HTMLInputElement {
  return target.querySelector<HTMLInputElement>('input[type="range"]')!
}

describe('NumberInput slider domain changes', () => {
  it('reinitializes the open window when the bounds change', () => {
    instance = mount(Harness as unknown as Parameters<typeof mount>[0], { target })
    flushSync()
    const api = instance as unknown as {
      setDomain: (next: { min?: number; max?: number; step?: number }) => void
      setValue: (value: string) => void
    }
    expect(Number(range().max)).toBe(200)

    api.setDomain({ min: 0, max: 1000, step: 1 })
    flushSync()
    expect(Number(range().max)).toBe(1000)

    api.setValue('90')
    flushSync()
    api.setDomain({ min: undefined, max: undefined, step: 1 })
    flushSync()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(180)
  })
})
