import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness, { type ShowcaseFitHarnessApi } from './use-showcase-fit.harness.svelte'

// jsdom implements no layout, so this observer hands the spec the callback the
// fit loop registered. The spec resizes the boxes directly and fires once,
// exactly like a browser resize.
class TestResizeObserver {
  static instances: TestResizeObserver[] = []
  private targets: Element[] = []

  constructor(private readonly callback: ResizeObserverCallback) {
    TestResizeObserver.instances.push(this)
  }

  observe(target: Element): void {
    this.targets.push(target)
  }

  unobserve(): void {}

  disconnect(): void {
    this.targets = []
  }

  static fire(): void {
    for (const instance of [...TestResizeObserver.instances]) {
      if (instance.targets.length === 0) continue
      instance.callback([], instance as unknown as ResizeObserver)
    }
  }

  static reset(): void {
    TestResizeObserver.instances = []
  }
}

// The fixed part of the page above the tab host; the fit rule derives it from
// the container and tab-host heights.
const CHROME = 100

let target: HTMLDivElement
let api: ShowcaseFitHarnessApi
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', TestResizeObserver)
  TestResizeObserver.reset()
  target = document.createElement('div')
  document.body.appendChild(target)
  instance = mount(Harness, { target, props: { ready: value => (api = value) } })
  flushSync()
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
  TestResizeObserver.reset()
})

function setBox(element: Element, width: number, height: number, top = 0): void {
  Object.defineProperty(element, 'clientWidth', { configurable: true, get: () => width })
  Object.defineProperty(element, 'clientHeight', { configurable: true, get: () => height })
  const rect: DOMRect = {
    x: 0,
    y: top,
    top,
    left: 0,
    right: width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  }
  ;(element as HTMLElement).getBoundingClientRect = () => rect
}

interface Layout {
  containerHeight: number
  containerWidth: number
  demoHeight: number
  editorHeight?: number
  floor?: number
  gap?: number
}

function layout({
  containerHeight,
  containerWidth,
  demoHeight,
  editorHeight = 0,
  floor = 224,
  gap = 8,
}: Layout): void {
  setBox(api.block, containerWidth, containerHeight)
  setBox(api.demoPane, containerWidth, demoHeight, CHROME)
  setBox(api.content, containerWidth, demoHeight, CHROME)
  api.propsPane.style.minHeight = `${floor}px`
  const snippet = api.snippetPane()
  if (snippet) setBox(snippet, containerWidth, editorHeight, CHROME + demoHeight + gap)
  const propsTop = CHROME + demoHeight + gap + (snippet ? editorHeight + gap : 0)
  setBox(api.propsPane, containerWidth, floor, propsTop)
}

// Delivering a resize notifies every connected observer, then flushes the state
// and effect work the screens depend on.
function resize(): void {
  TestResizeObserver.fire()
  flushSync()
}

describe('useShowcaseFit', () => {
  it('keeps the active pane across a height-only resize', () => {
    layout({ containerHeight: 500, containerWidth: 1200, demoHeight: 300 })
    resize()
    expect(api.tabbed()).toBe(true)

    api.setActiveTab('props')
    flushSync()

    // 1px shorter, same width: the page stays tabbed, and a reader on Props
    // must not be thrown back to the landing pane.
    layout({ containerHeight: 499, containerWidth: 1200, demoHeight: 300 })
    resize()
    expect(api.tabbed()).toBe(true)
    expect(api.activeTab()).toBe('props')
  })

  it('releases a height-frozen page when only the width changes', () => {
    layout({ containerHeight: 500, containerWidth: 1200, demoHeight: 400 })
    resize()
    expect(api.tabbed()).toBe(true)

    api.setActiveTab('props')
    flushSync()

    // The container height is unchanged, so height alone would keep the frozen
    // snapshot; a wider container re-wraps the demo shorter, and the width key
    // must re-measure the stacked column and release the page.
    layout({ containerHeight: 500, containerWidth: 1600, demoHeight: 100 })
    resize()
    expect(api.tabbed()).toBe(false)
    expect(api.activeTab()).toBe('props')
  })

  it('keeps the reader on Props when a width-only change re-tabs the page', () => {
    layout({ containerHeight: 500, containerWidth: 1200, demoHeight: 400 })
    resize()
    expect(api.tabbed()).toBe(true)

    api.setActiveTab('props')
    flushSync()

    // A narrower container re-wraps the demo taller, so the page must stay
    // tabbed. The forced measurement pass must not reset the reader's pane.
    layout({ containerHeight: 500, containerWidth: 1000, demoHeight: 600 })
    resize()
    expect(api.tabbed()).toBe(true)
    expect(api.activeTab()).toBe('props')
  })

  it('entering tabs lands on Snippet when the editor was open', () => {
    layout({ containerHeight: 1000, containerWidth: 1200, demoHeight: 300 })
    resize()
    expect(api.tabbed()).toBe(false)

    api.setPreviewOpen(true)
    flushSync()
    layout({ containerHeight: 1000, containerWidth: 1200, demoHeight: 300, editorHeight: 300 })
    resize()
    expect(api.tabbed()).toBe(false)

    // Shrinking makes the open editor push the props table below its floor, so
    // the page enters tabs on the Snippet pane the reader was editing.
    layout({ containerHeight: 600, containerWidth: 1200, demoHeight: 300, editorHeight: 300 })
    resize()
    expect(api.tabbed()).toBe(true)
    expect(api.activeTab()).toBe('snippet')
  })
})
