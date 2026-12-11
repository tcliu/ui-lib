import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Splitter from './Splitter.svelte'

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

function render(props: Record<string, unknown> = {}): void {
  instance = mount(Splitter, { target, props: { value: 200, onChange: () => {}, ariaLabel: 'Resize pane', ...props } })
  flushSync()
}

function handle(): HTMLElement {
  const el = target.querySelector('[role=separator]')
  if (!(el instanceof HTMLElement)) {
    throw new Error('splitter handle not found')
  }
  return el
}

function pointer(type: string, x: number, y = 0): void {
  handle().dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }))
  flushSync()
}

function key(name: string): void {
  handle().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name }))
  flushSync()
}

describe('Splitter', () => {
  it('announces its value and omits an unbounded maximum', () => {
    render({ min: 100 })
    expect(handle().getAttribute('aria-label')).toBe('Resize pane')
    expect(handle().getAttribute('aria-valuenow')).toBe('200')
    expect(handle().getAttribute('aria-valuemin')).toBe('100')
    expect(handle().getAttribute('aria-valuemax')).toBeNull()
  })

  it('announces a finite maximum', () => {
    render({ max: 500 })
    expect(handle().getAttribute('aria-valuemax')).toBe('500')
  })

  it('nudges by 16px with the arrow keys and completes the adjustment', () => {
    const onChange = vi.fn()
    const onDragEnd = vi.fn()
    render({ onChange, onDragEnd })
    key('ArrowRight')
    expect(onChange).toHaveBeenLastCalledWith(216)
    key('ArrowLeft')
    expect(onChange).toHaveBeenLastCalledWith(184)
    expect(onDragEnd).toHaveBeenCalledTimes(2)
  })

  it('jumps to the bounds with Home and End', () => {
    const onChange = vi.fn()
    render({ min: 100, max: 500, onChange })
    key('Home')
    expect(onChange).toHaveBeenLastCalledWith(100)
    key('End')
    expect(onChange).toHaveBeenLastCalledWith(500)
  })

  it('moves opposite the pointer and swaps Home/End when inverted', () => {
    const onChange = vi.fn()
    render({ invert: true, min: 100, max: 500, onChange })
    key('ArrowRight')
    expect(onChange).toHaveBeenLastCalledWith(184)
    key('Home')
    expect(onChange).toHaveBeenLastCalledWith(500)
    key('End')
    expect(onChange).toHaveBeenLastCalledWith(100)
  })

  it('drags in pixels and reports the drag end', () => {
    const onChange = vi.fn()
    const onDragEnd = vi.fn()
    render({ onChange, onDragEnd })
    pointer('pointerdown', 100)
    pointer('pointermove', 130)
    expect(onChange).toHaveBeenLastCalledWith(230)
    pointer('pointerup', 130)
    expect(onDragEnd).toHaveBeenCalledOnce()
  })

  it('clamps a drag to the configured bounds', () => {
    const onChange = vi.fn()
    render({ min: 100, max: 220, onChange })
    pointer('pointerdown', 100)
    pointer('pointermove', 400)
    expect(onChange).toHaveBeenLastCalledWith(220)
  })

  it('converts a percentage drag through the measured container', () => {
    const onChange = vi.fn()
    const container = { clientWidth: 400, clientHeight: 200 } as HTMLElement
    render({ unit: '%', value: 25, getContainer: () => container, onChange })
    pointer('pointerdown', 100)
    pointer('pointermove', 140)
    expect(onChange).toHaveBeenLastCalledWith(35)
  })

  it('steps by one percent and follows the vertical axis when horizontal', () => {
    const onChange = vi.fn()
    render({ unit: '%', orientation: 'horizontal', onChange })
    key('ArrowDown')
    expect(onChange).toHaveBeenLastCalledWith(201)
    expect(handle().getAttribute('aria-orientation')).toBe('horizontal')
  })
})
