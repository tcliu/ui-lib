import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './position-panel.harness.svelte'

interface PanelHarness {
  getPanel(): HTMLElement | null
}

interface LayoutState {
  naturalWidth: number
  naturalHeight: number
  heightReadMaxWidths: string[]
}

class FakeResizeObserver implements ResizeObserver {
  static instances: FakeResizeObserver[] = []
  private callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    FakeResizeObserver.instances.push(this)
  }

  observe(_target: Element, _options?: ResizeObserverOptions): void {}
  unobserve(_target: Element): void {}
  disconnect(): void {}

  trigger(): void {
    this.callback([], this)
  }
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  }
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height })
}

function restoreProperty(
  target: object,
  key: string,
  descriptor: PropertyDescriptor | undefined,
): void {
  if (descriptor) Object.defineProperty(target, key, descriptor)
  else Reflect.deleteProperty(target, key)
}

let target: HTMLDivElement
let instance: PanelHarness | null = null
let layout: LayoutState
let triggerRect: DOMRect
let offsetWidthDescriptor: PropertyDescriptor | undefined
let offsetHeightDescriptor: PropertyDescriptor | undefined
let rectDescriptor: PropertyDescriptor | undefined
let innerWidthDescriptor: PropertyDescriptor | undefined
let innerHeightDescriptor: PropertyDescriptor | undefined

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
  layout = { naturalWidth: 500, naturalHeight: 120, heightReadMaxWidths: [] }
  triggerRect = rect(50, 100, 100, 20)
  FakeResizeObserver.instances = []
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)

  innerWidthDescriptor = Object.getOwnPropertyDescriptor(window, 'innerWidth')
  innerHeightDescriptor = Object.getOwnPropertyDescriptor(window, 'innerHeight')
  setViewport(400, 800)

  offsetWidthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  offsetHeightDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.hasAttribute('data-panel')) {
        const maxWidth = Number.parseFloat(this.style.maxWidth)
        const minWidth = Number.parseFloat(this.style.minWidth)
        let width = layout.naturalWidth
        if (Number.isFinite(maxWidth)) width = Math.min(width, maxWidth)
        if (Number.isFinite(minWidth)) width = Math.max(width, minWidth)
        return width
      }
      return offsetWidthDescriptor?.get ? offsetWidthDescriptor.get.call(this) : 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.hasAttribute('data-panel')) {
        layout.heightReadMaxWidths.push(this.style.maxWidth)
        return layout.naturalHeight
      }
      return offsetHeightDescriptor?.get ? offsetHeightDescriptor.get.call(this) : 0
    },
  })

  rectDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect')
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    writable: true,
    value(this: HTMLElement) {
      if (this.hasAttribute('data-trigger')) return triggerRect
      return rectDescriptor?.value ? rectDescriptor.value.call(this) : rect(0, 0, 0, 0)
    },
  })
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
  vi.unstubAllGlobals()
  restoreProperty(HTMLElement.prototype, 'offsetWidth', offsetWidthDescriptor)
  restoreProperty(HTMLElement.prototype, 'offsetHeight', offsetHeightDescriptor)
  restoreProperty(HTMLElement.prototype, 'getBoundingClientRect', rectDescriptor)
  restoreProperty(window, 'innerWidth', innerWidthDescriptor)
  restoreProperty(window, 'innerHeight', innerHeightDescriptor)
})

function mountPanel(props: Record<string, unknown> = {}): HTMLElement {
  instance = mount(Harness, {
    target,
    props: { open: true, ...props },
  })
  flushSync()
  const panel = instance.getPanel()
  if (!panel) throw new Error('panel not found')
  return panel
}

function notifyObservers(count = FakeResizeObserver.instances.length): void {
  for (const observer of FakeResizeObserver.instances.slice(0, count)) observer.trigger()
  flushSync()
}

describe('positionPanel viewport clamping', () => {
  it('applies maxWidth before measuring height and keeps it across observer callbacks', () => {
    mountPanel({ align: 'left' })
    const panel = instance!.getPanel()!
    const maxWidth = `${400 - 16}px`

    expect(panel.style.visibility).toBe('visible')
    expect(panel.style.minWidth).toBe('100px')
    expect(panel.style.maxWidth).toBe(maxWidth)
    expect(layout.heightReadMaxWidths).toEqual([maxWidth])
    expect(panel.style.left).toBe('8px')
    expect(panel.style.top).toBe('128px')

    layout.heightReadMaxWidths.length = 0
    for (let i = 0; i < 3; i += 1) notifyObservers()
    expect(panel.style.maxWidth).toBe(maxWidth)
    expect(layout.heightReadMaxWidths.length).toBeGreaterThan(0)
    expect(layout.heightReadMaxWidths.every(value => value === maxWidth)).toBe(true)
  })

  it('clears the clamp when the viewport widens and centers with the final width', () => {
    triggerRect = rect(350, 100, 100, 20)
    mountPanel({ align: 'center' })
    const panel = instance!.getPanel()!

    // Clamped to the 400px viewport: 384px wide, centered around x=400, then
    // clamped to the viewport margin.
    expect(panel.style.maxWidth).toBe('384px')
    expect(panel.style.left).toBe('8px')

    setViewport(800, 800)
    layout.naturalWidth = 600
    layout.heightReadMaxWidths.length = 0
    notifyObservers(1)

    // The old clamp no longer applies, so the panel centers at its natural
    // 600px width: 400 - 300 = 100 (inside the 8px margin).
    expect(panel.style.maxWidth).toBe('')
    expect(panel.style.left).toBe('100px')
    expect(layout.heightReadMaxWidths.length).toBeGreaterThan(0)
    expect(layout.heightReadMaxWidths.every(value => value === '')).toBe(true)
  })

  it('clamps a trigger wider than the viewport to the viewport cap', () => {
    triggerRect = rect(50, 100, 500, 20)
    layout.naturalWidth = 100
    mountPanel({ align: 'left' })
    const panel = instance!.getPanel()!

    expect(panel.style.minWidth).toBe('384px')
    expect(panel.style.maxWidth).toBe('')
    expect(panel.style.left).toBe('8px')
    expect(panel.style.visibility).toBe('visible')
  })

  it('re-clamps to the wider cap when the panel still exceeds it', () => {
    layout.naturalWidth = 1000
    mountPanel({ align: 'left' })
    const panel = instance!.getPanel()!
    expect(panel.style.maxWidth).toBe('384px')

    setViewport(500, 800)
    layout.heightReadMaxWidths.length = 0
    notifyObservers(1)

    expect(panel.style.maxWidth).toBe('484px')
    expect(panel.style.left).toBe('8px')
    expect(layout.heightReadMaxWidths.length).toBeGreaterThan(0)
    expect(layout.heightReadMaxWidths.every(value => value === '484px')).toBe(true)
  })
})

describe('positionPanel gap and sheet mode', () => {
  it('uses an 8px gap between trigger and panel by default', () => {
    layout.naturalWidth = 100
    const panel = mountPanel({ align: 'left' })
    expect(panel.style.top).toBe('128px')
  })

  it('honors a custom gap option', () => {
    layout.naturalWidth = 100
    const panel = mountPanel({ align: 'left', gap: 12 })
    expect(panel.style.top).toBe('132px')
  })

  it('applies the custom gap when autoPlace flips the panel above the trigger', () => {
    layout.naturalWidth = 100
    triggerRect = rect(50, 700, 100, 20)
    const panel = mountPanel({ align: 'left', gap: 12 })
    // Not enough room below (80px for a 120px panel), so it flips above with
    // the same 12px gap: 700 - 12 - 120 = 568.
    expect(panel.style.top).toBe('568px')
  })

  it('ignores gap and positioning in sheet mode', () => {
    const panel = mountPanel({ presentation: 'sheet', gap: 40, align: 'left' })
    expect(panel.parentElement).toBe(document.body)
    expect(panel.style.visibility).toBe('visible')
    expect(panel.style.left).toBe('')
    expect(panel.style.top).toBe('')
    expect(panel.style.transform).toBe('')
    expect(panel.style.maxWidth).toBe('')
    expect(panel.style.minWidth).toBe('')
  })
})
