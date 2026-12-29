import { describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { numberInputFixture } from './number-input.harness'
import type { NumberInputRatioOverrides } from './NumberInput.svelte'

const fixture = numberInputFixture()
const { mountInput } = fixture

function range(): HTMLInputElement {
  return fixture.target.querySelector<HTMLInputElement>('input[type="range"]')!
}

function dragTo(value: number): void {
  const slider = range()
  slider.value = String(value)
  slider.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

describe('NumberInput slider', () => {
  it('renders only when enabled and labels the range after the field', async () => {
    await mountInput({ value: '5' })
    expect(fixture.target.querySelector('input[type="range"]')).toBeNull()

    await mountInput({ value: '5', slider: true })
    expect(range().getAttribute('aria-label')).toBe('qty slider')
  })

  it('uses the shared NumberRange track bar and round thumb style', async () => {
    await mountInput({ value: '5', min: 0, max: 10, step: 1, slider: true })
    const slider = range()
    expect(slider.className).toContain('appearance-none')
    expect(slider.className).not.toContain('accent-cyan-500')
    expect(slider.parentElement!.className).not.toContain('opacity-40')
    expect(fixture.target.querySelector('.bg-slate-700')).not.toBeNull()
    const fill = fixture.target.querySelector<HTMLElement>('.bg-cyan-500')
    expect(fill).not.toBeNull()
    expect(fill!.className).toContain('left-0')
    expect(fill!.getAttribute('style')).toContain('* 0.5')
    const thumb = fixture.target.querySelector<HTMLElement>('.bg-cyan-400')
    expect(thumb).not.toBeNull()
    expect(thumb!.className).toContain('peer-focus-visible:ring-2')
    expect(thumb!.getAttribute('style')).toContain('* 0.5')
  })

  it('dims track, fill, and thumb together and ignores input while disabled or read-only', async () => {
    for (const flag of ['disabled', 'readonly'] as const) {
      const oninput = vi.fn()
      const input = await mountInput({
        value: '5',
        min: 0,
        max: 10,
        step: 1,
        slider: true,
        [flag]: true,
        oninput,
      })
      const slider = range()
      expect(slider.parentElement!.className).toContain('opacity-40')
      expect(slider.parentElement!.querySelector('.bg-slate-700')).not.toBeNull()
      expect(slider.parentElement!.querySelector('.bg-cyan-500')).not.toBeNull()
      const thumb = slider.parentElement!.querySelector<HTMLElement>('.bg-cyan-400')!
      expect(thumb.className).not.toContain('peer-disabled:opacity-40')
      expect(slider.disabled).toBe(true)

      slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      flushSync()
      slider.value = '8'
      slider.dispatchEvent(new Event('input', { bubbles: true }))
      flushSync()
      slider.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
      )
      flushSync()
      expect(input.value).toBe('5')
      expect(oninput).not.toHaveBeenCalled()
    }
  })

  it('doubles the track from the current value', async () => {
    const input = await mountInput({ value: '100', min: 0, step: 1, slider: true })
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(200)
    expect(input.value).toBe('100')
  })

  it('centers an open zero value in a symmetric preset', async () => {
    const input = await mountInput({ value: '0', step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(-100)
    expect(Number(range().max)).toBe(100)
    expect(input.value).toBe('0')

    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(50)
    slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(input.value).toBe('50')
    expect(Number(range().min)).toBe(-100)
    expect(Number(range().max)).toBe(100)
  })

  it('expands the window to keep the previous range when a slide returns to zero', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(10)

    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(0)
    slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(input.value).toBe('0')
    expect(Number(range().min)).toBe(-10)
    expect(Number(range().max)).toBe(10)
  })

  it('expands only when the value reaches an edge', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(10)

    const slideTo = (target: number) => {
      slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      flushSync()
      dragTo(target)
      slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
      flushSync()
    }

    slideTo(10)
    expect(input.value).toBe('10')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(20)

    slideTo(8)
    expect(input.value).toBe('8')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(20)

    slideTo(0)
    expect(input.value).toBe('0')
    expect(Number(range().min)).toBe(-20)
    expect(Number(range().max)).toBe(20)
  })

  it('expands an open window when an accelerated keyboard step leaves it', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(10)

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()

    expect(input.value).toBe('15')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(30)
    expect(Number(range().value)).toBe(15)
  })

  it('releases the frozen track on pointercancel', async () => {
    await mountInput({ value: '100', min: 0, step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(150)
    slider.dispatchEvent(new Event('pointercancel', { bubbles: true }))
    flushSync()
    expect(Number(range().max)).toBe(300)
  })

  it('anchors a ceiling-only field at zero for a negative value', async () => {
    const input = await mountInput({ value: '-10', max: 50, step: 1, slider: true })
    expect(Number(range().min)).toBe(-20)
    expect(Number(range().max)).toBe(0)
    expect(input.value).toBe('-10')
  })

  it('expands a floor-only window on an accelerated step past its top', async () => {
    const input = await mountInput({ value: '5', min: 0, step: 1, slider: true })
    const slider = range()
    expect(Number(range().max)).toBe(10)

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()

    expect(input.value).toBe('15')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(30)
    expect(Number(range().value)).toBe(15)
  })

  it('expands a ceiling-only window on an accelerated step past its low edge', async () => {
    const input = await mountInput({ value: '0', max: 50, step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(50)

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    )
    flushSync()

    expect(input.value).toBe('-10')
    expect(Number(range().min)).toBe(-20)
    expect(Number(range().max)).toBe(50)
    expect(Number(range().value)).toBe(-10)
  })

  it('keeps a ceiling-only track frozen at its upper edge', async () => {
    const input = await mountInput({ value: '40', max: 50, step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(50)

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()

    expect(input.value).toBe('50')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(50)
  })

  it('shows an empty unbounded value at the window center', async () => {
    await mountInput({ value: '', step: 1, slider: true })
    expect(Number(range().min)).toBe(-100)
    expect(Number(range().max)).toBe(100)
    expect(Number(range().value)).toBe(0)
  })

  it('moves the slider when a stepper change leaves the window', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    expect(Number(range().max)).toBe(10)

    const increment = fixture.target.querySelector<HTMLButtonElement>('button[aria-label="Increment"]')!
    increment.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true, shiftKey: true }))
    flushSync()

    expect(input.value).toBe('105')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(210)
    expect(Number(range().value)).toBe(105)
  })

  it('keeps the configured ceiling on the track', async () => {
    await mountInput({ value: '100', max: 150, slider: true })
    expect(Number(range().max)).toBe(150)
  })

  it('keeps a fully bounded track fixed across interactions', async () => {
    const input = await mountInput({ value: '100', min: 0, max: 200, step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(200)

    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(150)
    slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(input.value).toBe('150')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(200)

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(new Event('blur', { bubbles: true }))
    flushSync()
    expect(Number(range().max)).toBe(200)
  })

  it('never widens the track past a ceiling shorter than one step', async () => {
    await mountInput({ value: '0', min: 0, max: 0.5, step: 1, slider: true })
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(0.5)
  })

  it('extends the track downward for a negative value with no minimum', async () => {
    const input = await mountInput({ value: '-100', step: 1, slider: true })
    const slider = range()
    expect(Number(range().min)).toBe(-200)
    expect(Number(range().max)).toBe(0)

    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(-150)
    expect(input.value).toBe('-150')
    expect(Number(range().min)).toBe(-200)
    expect(Number(range().max)).toBe(0)
  })

  it('writes the dragged value back and reports it through oninput', async () => {
    const oninput = vi.fn()
    const input = await mountInput({ value: '100', min: 0, step: 1, slider: true, oninput })
    dragTo(150)
    expect(input.value).toBe('150')
    expect(oninput).toHaveBeenCalledTimes(1)
  })

  it('freezes the track for the whole drag so the mapping stays linear', async () => {
    const input = await mountInput({ value: '100', min: 0, step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()

    dragTo(150)
    expect(input.value).toBe('150')
    expect(Number(range().max)).toBe(200)

    slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(Number(range().max)).toBe(300)
  })

  it('freezes the track while the range is keyboard-focused', async () => {
    const input = await mountInput({ value: '100', min: 0, step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()

    dragTo(150)
    expect(input.value).toBe('150')
    expect(Number(range().max)).toBe(200)

    slider.dispatchEvent(new Event('blur', { bubbles: true }))
    flushSync()
    expect(Number(range().max)).toBe(300)
  })

  it('keeps the keyboard track frozen after a pointer drag', async () => {
    const input = await mountInput({ value: '100', min: 0, step: 1, slider: true })
    const slider = range()

    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    flushSync()
    dragTo(150)
    slider.dispatchEvent(new Event('pointerup', { bubbles: true }))
    flushSync()
    expect(Number(range().max)).toBe(300)

    const typeStep = (key: string, value: number) => {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      flushSync()
      slider.value = String(value)
      slider.dispatchEvent(new Event('input', { bubbles: true }))
      slider.dispatchEvent(new Event('change', { bubbles: true }))
      flushSync()
    }

    typeStep('ArrowRight', 151)
    expect(input.value).toBe('151')
    expect(Number(range().max)).toBe(300)

    typeStep('ArrowRight', 152)
    expect(input.value).toBe('152')
    expect(Number(range().max)).toBe(300)
  })

  it('accelerates slider keyboard steps on modifiers', async () => {
    const input = await mountInput({ value: '100', min: 0, max: 10000, step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()

    const press = (modifiers: KeyboardEventInit, key = 'ArrowRight') => {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...modifiers }))
      flushSync()
    }

    press({ altKey: true })
    expect(input.value).toBe('110')
    press({ ctrlKey: true })
    expect(input.value).toBe('120')
    press({ altKey: true, shiftKey: true })
    expect(input.value).toBe('220')
    press({ ctrlKey: true, altKey: true })
    expect(input.value).toBe('320')
    press({ ctrlKey: true, altKey: true, shiftKey: true })
    expect(input.value).toBe('1320')
    press({ shiftKey: true }, 'ArrowLeft')
    expect(input.value).toBe('1310')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(10000)
  })

  it('ignores a non-arrow key without preventing its default', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    slider.dispatchEvent(event)
    flushSync()

    expect(input.value).toBe('5')
    expect(event.defaultPrevented).toBe(false)
    expect(Number(range().max)).toBe(10)
  })

  it('clamps an accelerated slider step at both ends', async () => {
    const input = await mountInput({ value: '5', min: 0, max: 100, step: 1, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()

    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    )
    flushSync()
    expect(input.value).toBe('0')

    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, shiftKey: true, bubbles: true }),
    )
    flushSync()
    expect(input.value).toBe('100')
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(100)
  })

  it('grows the window for a value written by typing', async () => {
    const input = await mountInput({ value: '5', step: 1, slider: true })
    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(10)

    input.value = '50'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()

    expect(Number(range().min)).toBe(0)
    expect(Number(range().max)).toBe(100)
  })

  it('accepts numeric overrides of the shared slider ratios', async () => {
    const ratios: NumberInputRatioOverrides = { trackHeight: 1, thumb: 0.5 }
    await mountInput({ value: '5', min: 0, max: 10, step: 1, slider: true, ratios })
    const root = fixture.target.firstElementChild as HTMLElement
    const style = root.getAttribute('style') ?? ''
    expect(style).not.toMatch(/--num-slider-height:/)
    expect(style).not.toMatch(/--num-slider-track-height:/)
    expect(style).not.toMatch(/--num-slider-thumb:/)
    const sliderStyle = range().parentElement!.getAttribute('style') ?? ''
    expect(sliderStyle).toMatch(/--slider-track-area:\s*8px/)
    expect(sliderStyle).toMatch(/--slider-track-height:\s*16px/)
    expect(sliderStyle).toMatch(/--slider-thumb:\s*8px/)
  })

  it('snaps pointer input and unmodified arrows on snapBase', async () => {
    const input = await mountInput({
      value: '25',
      min: 0,
      max: 100,
      step: 10,
      snapBase: 5,
      slider: true,
    })
    const slider = range()
    dragTo(33)
    expect(input.value).toBe('35')

    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(input.value).toBe('45')

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    flushSync()
    expect(input.value).toBe('35')
  })

  it('samples an off-grid snapBase pointer continuously before snapping', async () => {
    const input = await mountInput({
      value: '25',
      min: 0,
      max: 100,
      step: 10,
      snapBase: 5,
      slider: true,
    })
    const slider = range()
    expect(slider.getAttribute('step')).toBe('any')
    // Simulate the browser's native range sanitization: a numeric step would
    // quantize 58 to 60 on the min grid before the field snaps it to 65.
    const stepAttr = slider.getAttribute('step')
    const step = stepAttr && stepAttr !== 'any' ? Number(stepAttr) : null
    const raw = 58
    const sanitized =
      step && Number.isFinite(step) && step > 0
        ? Number(slider.min) + Math.round((raw - Number(slider.min)) / step) * step
        : raw
    slider.value = String(sanitized)
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()
    expect(input.value).toBe('55')
  })

  it('handles Home/End and Page keys on an off-grid snapBase slider', async () => {
    const input = await mountInput({
      value: '25',
      min: 0,
      max: 100,
      step: 10,
      snapBase: 5,
      slider: true,
    })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    const press = (key: string) => {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      flushSync()
    }
    press('PageUp')
    expect(input.value).toBe('100')
    press('PageDown')
    expect(input.value).toBe('0')
    press('End')
    expect(input.value).toBe('100')
    press('Home')
    expect(input.value).toBe('0')
  })

  it('keeps an exact off-grid bound on a slider step', async () => {
    const input = await mountInput({ value: '90', min: 0, max: 100, step: 30, slider: true })
    const slider = range()
    slider.dispatchEvent(new Event('focus', { bubbles: true }))
    flushSync()
    slider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
    )
    flushSync()
    expect(input.value).toBe('100')
  })
})
