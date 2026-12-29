import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquirePointerTracking, isPointerInside } from './use-focusout-close'

const POINTER_EVENTS = ['pointerdown', 'pointerup', 'pointercancel', 'click', 'keydown']

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function trackingSignals(spy: { mock: { calls: readonly (readonly unknown[])[] } }): AbortSignal[] {
  return spy.mock.calls
    .filter(call => POINTER_EVENTS.includes(call[0] as string))
    .map(call => (call[2] as AddEventListenerOptions | undefined)?.signal)
    .filter((signal): signal is AbortSignal => signal !== undefined)
}

describe('pointer tracking lifecycle', () => {
  it('ref-counts listeners and aborts them when the last holder releases', () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const releaseFirst = acquirePointerTracking()
    const firstSignals = trackingSignals(addSpy)
    expect(firstSignals).toHaveLength(5)
    expect(firstSignals.every(signal => !signal.aborted)).toBe(true)

    const releaseSecond = acquirePointerTracking()
    // A second holder reuses the already-attached listener set.
    expect(trackingSignals(addSpy)).toHaveLength(5)

    releaseFirst()
    expect(firstSignals.every(signal => !signal.aborted)).toBe(true)
    releaseSecond()
    expect(firstSignals.every(signal => signal.aborted)).toBe(true)

    releaseSecond()
    expect(trackingSignals(addSpy)).toHaveLength(5)
  })

  it('tracks pointerdown targets while retained and stops after release', () => {
    const inside = document.createElement('div')
    document.body.append(inside)
    const release = acquirePointerTracking()

    inside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(isPointerInside(node => node === inside)).toBe(true)
    release()

    expect(isPointerInside(node => node === inside)).toBe(false)
    inside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(isPointerInside(node => node === inside)).toBe(false)
  })

})
