import { beforeEach, vi } from 'vitest'

// Baseline jsdom gaps every unit spec previously re-declared itself:
// `matchMedia`, `ResizeObserver`, `scrollIntoView`, and — only when jsdom does
// not provide it — `requestAnimationFrame`. A spec that needs a different
// `matchMedia` result or a custom animation frame keeps its own override in a
// `beforeEach`, which runs after this one and wins.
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
  if (typeof globalThis.requestAnimationFrame !== 'function') {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  }
})
