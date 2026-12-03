import { beforeEach, vi } from 'vitest'

// Baseline jsdom gaps every unit spec previously re-declared itself:
// `matchMedia`, `ResizeObserver`, `scrollIntoView`, pointer capture, and — only
// when jsdom does not provide it — `requestAnimationFrame`. A spec that needs a
// different `matchMedia` result, a held pointer capture, or a custom animation
// frame keeps its own override in a `beforeEach`, which runs after this one and
// wins.
beforeEach(() => {
  // Node-environment specs (server, scripts, tools) have no DOM to fill in.
  if (typeof window === 'undefined') return
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: (): void => {},
    removeEventListener: (): void => {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  )
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {}
  }
  // jsdom implements no pointer capture at all, so a resize handle or a
  // drag-to-close sheet throws on the capture call. A spec that needs a held
  // capture keeps its own `hasPointerCapture: () => true`.
  if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = () => {}
    Element.prototype.releasePointerCapture = () => {}
  }
  if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
  }
  if (typeof globalThis.requestAnimationFrame !== 'function') {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  }
})
