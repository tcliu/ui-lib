import { afterEach, describe, expect, it, vi } from 'vitest'
import { clickOutside } from './click-outside'

const cleanups: Array<() => void> = []

function attach(): { node: HTMLDivElement; outside: HTMLButtonElement } {
  const node = document.createElement('div')
  const outside = document.createElement('button')
  document.body.append(node, outside)
  cleanups.push(() => {
    node.remove()
    outside.remove()
  })
  return { node, outside }
}

function pointerDown(target: EventTarget): void {
  target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
}

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

describe('clickOutside', () => {
  it('fires for a pointerdown outside the node and ignores one inside', () => {
    const { node, outside } = attach()
    const handler = vi.fn()
    const action = clickOutside(node, { handler })

    pointerDown(node)
    expect(handler).not.toHaveBeenCalled()
    pointerDown(outside)
    expect(handler).toHaveBeenCalledTimes(1)

    action.destroy()
  })

  it('respects an included element and the enabled flag', () => {
    const { node, outside } = attach()
    const panel = document.createElement('div')
    document.body.append(panel)
    cleanups.push(() => panel.remove())
    const handler = vi.fn()
    const action = clickOutside(node, { handler, include: [panel], enabled: false })

    pointerDown(panel)
    expect(handler).not.toHaveBeenCalled()
    action.update({ handler, include: [panel], enabled: true })
    pointerDown(panel)
    expect(handler).not.toHaveBeenCalled()
    pointerDown(outside)
    expect(handler).toHaveBeenCalledTimes(1)

    action.destroy()
  })

  it('accepts the function form and stops listening after destroy', () => {
    const { node, outside } = attach()
    const handler = vi.fn()
    const action = clickOutside(node, () => handler())

    pointerDown(outside)
    expect(handler).toHaveBeenCalledTimes(1)
    action.destroy()
    pointerDown(outside)
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
