import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import Harness from './number-input-domain.harness.svelte'
import { numberInputFixture } from './number-input.harness'

const fixture = numberInputFixture()
const { mountComponent } = fixture

function range(): HTMLInputElement {
  return fixture.target.querySelector<HTMLInputElement>('input[type="range"]')!
}

interface HarnessApi {
  setDomain: (next: { min?: number; max?: number; step?: number }) => void
  setValue: (value: string) => void
}

async function mountHarness(): Promise<HarnessApi> {
  return (await mountComponent(Harness)) as HarnessApi
}

describe('NumberInput slider domain changes', () => {
  it('reinitializes the open window when the bounds change', async () => {
    const api = await mountHarness()
    expect(Number(range().max)).toBe(200)

    api.setDomain({ min: 0, max: 1000, step: 1 })
    flushSync()
    expect(Number(range().max)).toBe(1000)

    api.setValue('90')
    flushSync()
    api.setDomain({ min: undefined, max: undefined, step: 1 })
    flushSync()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(180)
  })

  it('resets the open window when only the step changes', async () => {
    const api = await mountHarness()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(200)

    api.setValue('5')
    flushSync()
    // An interior value keeps the remembered window.
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(200)

    api.setDomain({ min: undefined, max: undefined, step: 20 })
    flushSync()
    // The step-only domain change discards the window and re-derives one from
    // the value with the new unit: max(5, 20 / 2) around 5.
    expect(Number(range().min)).toBe(-5)
    expect(Number(range().max)).toBe(15)
  })
})
