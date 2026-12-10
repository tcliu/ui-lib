// Shared mount fixture for the NumberInput unit specs: one container per test,
// one component instance at a time, and a single unmount path.
import { afterEach, beforeEach, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import NumberInput from './NumberInput.svelte'

export interface NumberInputFixture {
  /** The container the current mount renders into. */
  readonly target: HTMLDivElement
  /** Mount NumberInput with the shared `qty` label and return its text field. */
  mountInput(props?: Record<string, unknown>): Promise<HTMLInputElement>
  /** Mount any component into the fixture, replacing the previous instance. */
  mountComponent(component: unknown, props?: Record<string, unknown>): Promise<unknown>
}

export function numberInputFixture(): NumberInputFixture {
  let target!: HTMLDivElement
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

  async function mountInput(props: Record<string, unknown> = {}) {
    await mountComponent(NumberInput, { ariaLabel: 'qty', ...props })
    return target.querySelector('input')!
  }

  return {
    get target() {
      return target
    },
    mountInput,
    mountComponent,
  }
}
