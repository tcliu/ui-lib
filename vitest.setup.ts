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
  // jsdom's pointer capture requires an active pointer that synthetic test
  // events never register, so a resize handle or drag sheet throws on capture.
  // Replace it with the baseline no-op; a spec needing a held capture keeps
  // its own `hasPointerCapture: () => true` override.
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => false
  if (typeof globalThis.requestAnimationFrame !== 'function') {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  }
})
