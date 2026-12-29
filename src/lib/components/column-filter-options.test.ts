import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import Harness from './column-filter-options.harness.svelte'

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

interface HarnessInstance {
  updateOptions(): void
}

describe('ColumnFilter single-value options', () => {
  it('refreshes a label-backed draft when option labels change', async () => {
    instance = mount(Harness, { target })
    flushSync()
    ;(target.querySelector('button') as HTMLButtonElement).click()
    flushSync()
    const panel = document.body.querySelector('[role="group"][aria-label="Filter Status"]') as HTMLElement
    const input = panel.querySelector('input[role="combobox"]') as HTMLInputElement
    expect(input.value).toBe('United States')

    ;(instance as unknown as HarnessInstance).updateOptions()
    flushSync()
    await tick()
    flushSync()
    expect(input.value).toBe('USA')
  })
})
