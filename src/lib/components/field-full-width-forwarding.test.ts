import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import AutoComplete from './AutoComplete.svelte'
import NumberInput from './NumberInput.svelte'
import PasswordInput from './PasswordInput.svelte'
import SearchInput from './SearchInput.svelte'
import SelectDropdown from './SelectDropdown.svelte'

// The composites forward `fullWidth` to the field they own instead of only
// styling a wrapper, so each one is mounted and its own box is read back.
// `embedded` is the tell-tale variant: its chrome carries no width of its own,
// so the flag is the only thing that can stretch it.
const CASES = [
  {
    name: 'NumberInput',
    component: NumberInput,
    props: { ariaLabel: 'Amount' },
    selector: 'input',
    shrinkFloor: true,
  },
  {
    name: 'SearchInput',
    component: SearchInput,
    props: { ariaLabel: 'Search' },
    selector: 'input',
    shrinkFloor: true,
  },
  {
    name: 'PasswordInput',
    component: PasswordInput,
    props: {},
    selector: 'input',
    shrinkFloor: true,
  },
  {
    name: 'AutoComplete',
    component: AutoComplete,
    props: { value: '', options: ['One', 'Two'] },
    selector: 'input',
    shrinkFloor: true,
  },
  {
    // The trigger is the box the caller sees, whether it holds a button or the
    // filterable field.
    name: 'SelectDropdown',
    component: SelectDropdown,
    props: { options: ['One', 'Two'], ariaLabel: 'Choice' },
    selector: 'button',
    // The trigger only takes the stretch; the shrink floor sits on the root
    // wrapper around it.
    shrinkFloor: false,
  },
] as const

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

function render(component: unknown, props: Record<string, unknown>): HTMLElement {
  if (instance) {
    unmount(instance)
    instance = null
  }
  instance = mount(component as Parameters<typeof mount>[0], { target, props })
  flushSync()
  return target.firstElementChild as HTMLElement
}

describe.each(CASES)('$name fullWidth forwarding', ({ component, props, selector, shrinkFloor }) => {
  it('stretches its own box while the flag is set', () => {
    render(component, { ...props, variant: 'embedded', fullWidth: true })
    const box = target.querySelector(selector)
    expect(box?.className).toContain('w-full')
    if (shrinkFloor) expect(box?.className).toContain('min-w-0')
  })

  it('leaves the embedded box sized by the caller while the flag is unset', () => {
    render(component, { ...props, variant: 'embedded' })
    expect(target.querySelector(selector)?.className).not.toContain('w-full')
  })
})
