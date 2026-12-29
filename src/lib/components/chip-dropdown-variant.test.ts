import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import ChipDropdown from './ChipDropdown.svelte'

const options = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
]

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

type ChipVariant = 'sky' | 'violet' | 'amber' | 'fuchsia' | 'emerald'

function triggerClass(variant: ChipVariant): string {
  instance = mount(ChipDropdown, {
    target,
    props: { label: 'Active', ariaLabel: 'Status', variant, options, onSelect: () => {} },
  })
  flushSync()
  return target.querySelector('button[role=combobox]')?.className ?? ''
}

describe('ChipDropdown focus cue', () => {
  it('uses neutral hover chrome and a cyan focus-visible border for every variant', async () => {
    const variants: ChipVariant[] = ['sky', 'violet', 'amber', 'fuchsia', 'emerald']
    for (const variant of variants) {
      const classes = triggerClass(variant)
      expect(classes).toContain('hover:border-slate-500')
      expect(classes).toContain('hover:text-slate-100')
      expect(classes).toContain('focus-visible:border-cyan-500')
      expect(classes).not.toContain(`hover:border-${variant}-`)
      expect(classes).not.toContain(`hover:text-${variant}-`)
      expect(classes).not.toContain(`focus-visible:border-${variant}-`)
      if (instance) await unmount(instance)
      instance = null
    }
  })
})
