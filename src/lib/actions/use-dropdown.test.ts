import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import OverlayProbe from './use-dropdown.harness.svelte'

interface ProbeInstance {
  setOpen(next: boolean): void
  getHandle(): { owns(node: Node | null): boolean }
  containerElement(): HTMLDivElement | null
  panelElement(): HTMLDivElement | null
}

const mounted: ProbeInstance[] = []
const hosts: HTMLElement[] = []
let target: HTMLDivElement

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  for (const instance of mounted.splice(0)) {
    await unmount(instance)
  }
  for (const host of hosts.splice(0)) {
    host.remove()
  }
  target.remove()
})

function mountProbe(id: string, log: string[], into: HTMLElement = target): ProbeInstance {
  const instance = mount(OverlayProbe, {
    target: into,
    props: { id, log },
  })
  mounted.push(instance)
  flushSync()
  return instance
}

function openProbe(id: string, log: string[], into: HTMLElement = target): ProbeInstance {
  const probe = mountProbe(id, log, into)
  probe.setOpen(true)
  flushSync()
  return probe
}

function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
}

describe('useDropdown overlay stack', () => {
  it('registers on open, detaches on close, and reattaches', () => {
    const log: string[] = []
    const probe = openProbe('one', log)
    const panel = probe.panelElement()!
    expect(probe.getHandle().owns(panel)).toBe(true)
    pressEscape()
    expect(log).toEqual(['escape:one'])

    probe.setOpen(false)
    flushSync()
    expect(probe.getHandle().owns(panel)).toBe(false)
    log.length = 0
    pressEscape()
    expect(log).toEqual([])

    probe.setOpen(true)
    flushSync()
    expect(probe.getHandle().owns(probe.panelElement())).toBe(true)
    pressEscape()
    expect(log).toEqual(['escape:one'])
  })

  it('treats nested child overlays as owned by their parent', () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childPanel = child.panelElement()!

    expect(parent.getHandle().owns(childPanel)).toBe(true)
    expect(child.getHandle().owns(parent.panelElement())).toBe(false)

    pressEscape()
    expect(log).toEqual(['escape:child'])
    child.setOpen(false)
    flushSync()
    log.length = 0
    pressEscape()
    expect(log).toEqual(['escape:parent'])
  })

  it('keeps sibling overlays unnested and closes them in open order', () => {
    const log: string[] = []
    const first = openProbe('first', log)
    const second = openProbe('second', log)
    expect(first.getHandle().owns(second.panelElement())).toBe(false)
    expect(second.getHandle().owns(first.panelElement())).toBe(false)

    pressEscape()
    expect(log).toEqual(['escape:second'])
    second.setOpen(false)
    flushSync()
    log.length = 0
    pressEscape()
    expect(log).toEqual(['escape:first'])
  })

  it('parents a nested overlay by containment even when a sibling opened in between', () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const sibling = openProbe('sibling', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childPanel = child.panelElement()!

    expect(parent.getHandle().owns(childPanel)).toBe(true)
    expect(sibling.getHandle().owns(childPanel)).toBe(false)

    pressEscape()
    expect(log).toEqual(['escape:child'])
    child.setOpen(false)
    flushSync()
    log.length = 0
    pressEscape()
    expect(log).toEqual(['escape:sibling'])
  })

  it('notifies the owner and child when focus leaves the whole owned tree', async () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childButton = child.panelElement()!.querySelector('button')!

    const outside = document.createElement('button')
    document.body.append(outside)
    hosts.push(outside)
    try {
      childButton.focus()
      flushSync()
      outside.focus()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(log).toEqual(['focusout:child', 'focusout:parent'])
    } finally {
      outside.remove()
    }
  })

  it('closes only the child when focus moves to the parent panel', async () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const parentButton = document.createElement('button')
    parent.panelElement()!.append(parentButton)
    hosts.push(parentButton)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childButton = child.panelElement()!.querySelector('button')!

    childButton.focus()
    flushSync()
    parentButton.focus()
    flushSync()
    await Promise.resolve()
    flushSync()
    expect(log).toEqual(['focusout:child'])
  })

  it('keeps one overlay open on a touch dead-space tap after pointerup', async () => {
    const log: string[] = []
    const probe = openProbe('one', log)
    const button = probe.panelElement()!.querySelector('button')!
    const deadSpace = document.createElement('div')
    probe.panelElement()!.append(deadSpace)
    hosts.push(deadSpace)

    try {
      button.focus()
      flushSync()
      deadSpace.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      deadSpace.dispatchEvent(new Event('pointerup', { bubbles: true }))
      button.blur()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(log).toEqual([])
    } finally {
      deadSpace.remove()
    }
  })

  it('closes only the child on a touch tap in parent panel dead space', async () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childButton = child.panelElement()!.querySelector('button')!

    const deadSpace = document.createElement('div')
    parent.panelElement()!.append(deadSpace)
    hosts.push(deadSpace)

    try {
      childButton.focus()
      flushSync()
      deadSpace.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      deadSpace.dispatchEvent(new Event('pointerup', { bubbles: true }))
      childButton.blur()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(log).toEqual(['focusout:child'])
    } finally {
      deadSpace.remove()
    }
  })

  it('closes only the child when a non-focusable click lands on parent panel space', async () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childButton = child.panelElement()!.querySelector('button')!

    const deadSpace = document.createElement('div')
    parent.panelElement()!.append(deadSpace)
    hosts.push(deadSpace)

    try {
      childButton.focus()
      flushSync()
      deadSpace.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      childButton.blur()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(log).toEqual(['focusout:child'])
    } finally {
      deadSpace.dispatchEvent(new Event('pointerup', { bubbles: true }))
    }
  })

  it('keeps both nested overlays open when a non-focusable click stays in the child panel', async () => {
    const log: string[] = []
    const parent = openProbe('parent', log)
    const childHost = document.createElement('div')
    parent.panelElement()!.append(childHost)
    hosts.push(childHost)
    const child = openProbe('child', log, childHost)
    const childButton = child.panelElement()!.querySelector('button')!

    const deadSpace = document.createElement('div')
    child.panelElement()!.append(deadSpace)
    hosts.push(deadSpace)

    try {
      childButton.focus()
      flushSync()
      deadSpace.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      childButton.blur()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(log).toEqual([])
    } finally {
      deadSpace.dispatchEvent(new Event('pointerup', { bubbles: true }))
    }
  })

  it('retains pointer tracking while any overlay is open and releases it with the last', () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    try {
      const first = openProbe('first', [])
      const second = openProbe('second', [])
      const signalAdds = addSpy.mock.calls.filter(
        ([, , options]) => typeof options === 'object' && options !== null && 'signal' in options,
      ) as Array<[string, EventListenerOrEventListenerObject, AddEventListenerOptions]>
      const pointerTrackingAdds = signalAdds.filter(
        ([type, , options]) =>
          type === 'pointerdown' &&
          signalAdds.some(([otherType, , other]) => otherType === 'pointerup' && other.signal === options.signal),
      )
      expect(pointerTrackingAdds).toHaveLength(1)
      const signal = (pointerTrackingAdds[0]![2] as AddEventListenerOptions).signal!
      expect(signal.aborted).toBe(false)

      first.setOpen(false)
      flushSync()
      expect(signal.aborted).toBe(false)

      second.setOpen(false)
      flushSync()
      expect(signal.aborted).toBe(true)
    } finally {
      addSpy.mockRestore()
    }
  })

  it('detaches its listeners on teardown and works again on a fresh overlay', async () => {
    const log: string[] = []
    const first = openProbe('first', log)
    const index = mounted.indexOf(first)
    if (index >= 0) mounted.splice(index, 1)
    await unmount(first)
    flushSync()
    log.length = 0
    pressEscape()
    expect(log).toEqual([])

    const second = openProbe('second', log)
    pressEscape()
    expect(log).toEqual(['escape:second'])
    expect(second.getHandle().owns(second.panelElement())).toBe(true)
  })
})
