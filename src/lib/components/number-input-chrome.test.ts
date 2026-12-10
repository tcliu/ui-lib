import { describe, expect, it } from 'vitest'
import NumberInput from './NumberInput.svelte'
import { numberInputFixture } from './number-input.harness'

const fixture = numberInputFixture()
const { mountComponent } = fixture

describe('NumberInput stepper visibility', () => {
  it('forwards textAlign to the field', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', textAlign: 'end' })
    expect(fixture.target.querySelector('input')!.className).toContain('text-end')
  })

  it('hides the steppers without changing the box', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', showControls: false })
    expect(fixture.target.querySelectorAll('button')).toHaveLength(0)
    const input = fixture.target.querySelector('input')!
    // The bordered box and its metrics stay; only the stepper overlay goes.
    expect(input.className).toContain('border-slate-700')
    expect(input.className).toContain('var(--input-font)')
    expect(input.className).not.toContain('pr-[var(--num-pad-right)]')
  })

  it('hands the box to the caller in the embedded variant', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', variant: 'embedded', showControls: false })
    const input = fixture.target.querySelector('input')!
    expect(input.className).toContain('bg-transparent')
    expect(input.className).not.toContain('border-slate-700')
    expect(input.className).not.toContain('var(--input-font)')
  })

  it('forwards hideOutline to the bordered field', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', hideOutline: true })
    const input = fixture.target.querySelector('input')!
    expect(input.className).not.toContain('border-slate-700')
    expect(input.className).toContain('bg-slate-950')
    expect(fixture.target.querySelectorAll('button')).toHaveLength(2)
  })
})

describe('NumberInput stepper frame chrome', () => {
  it('keeps a gap between the value and the stepper column', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x' })
    expect(fixture.target.querySelector('input')!.getAttribute('style')).toContain(
      'padding-right: calc(var(--num-pad-right) + var(--num-gap))',
    )
  })

  it('drops the gap together with the controls', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', showControls: false })
    expect(fixture.target.querySelector('input')!.getAttribute('style') ?? '').not.toContain('var(--num-gap)')
  })

  it('keeps each stepper button free to split the column height', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x' })
    const buttons = Array.from(fixture.target.querySelectorAll('button'))
    expect(buttons).toHaveLength(2)
    // An intrinsic floor (a coarse-pointer floor once did) cannot shrink below
    // half the column, and the column's overflow-hidden then clips the lower
    // button; pinning the minimum to zero keeps the split exact on every input.
    for (const button of buttons) {
      expect(button.className).toContain('min-h-0')
    }
  })

  it('defers its border to the input so focus and disabled styling stay in lockstep', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x' })
    const frame = fixture.target.querySelector('button')?.parentElement
    // The column reserves the input's border ring with a transparent border
    // instead of painting a second, independently-styled border: a second
    // border would drop its focus highlight before the input's and would not
    // fade with the input when disabled.
    expect(frame?.className).toContain('border-transparent')
    expect(frame?.className).not.toContain('border-slate-700')
    expect(frame?.className).not.toContain('focus-within')
  })

  it('offsets an explicit inside clear left of the steppers instead of over them', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', clearable: true, clearPlacement: 'inside' })
    const input = fixture.target.querySelector('input')!
    // The input reserves both gutters so text never runs under either button.
    expect(input.getAttribute('style')).toContain(
      'calc(var(--clear-gutter) + var(--input-clear-offset, 0px))',
    )
    const clear = Array.from(fixture.target.querySelectorAll('button')).find(
      button => button.getAttribute('aria-label') === 'Clear',
    )!
    expect(clear).toBeDefined()
    // The cross rides the stepper gutter's left edge, clear of the column.
    expect(clear.parentElement!.getAttribute('style')).toContain(
      'calc(var(--clear-inset) + var(--input-clear-offset, 0px))',
    )
    // The stepper gutter reaches the clear as a frame-inherited custom property.
    const frame = input.parentElement!
    expect(frame.getAttribute('style')).toContain('--input-clear-offset')
    expect(frame.getAttribute('style')).toContain('var(--num-pad-right)')
    expect(frame.getAttribute('style')).toContain('var(--num-gap)')
  })

  it('leaves auto (outside) and stepless inside clears unoffset', async () => {
    await mountComponent(NumberInput, { value: '5', ariaLabel: 'x', clearable: true })
    expect(fixture.target.querySelector('input')!.getAttribute('style')).not.toContain('var(--clear-gutter)')

    await mountComponent(NumberInput, {
      value: '5',
      ariaLabel: 'x',
      clearable: true,
      clearPlacement: 'inside',
      showControls: false,
    })
    const style = fixture.target.querySelector('input')!.getAttribute('style')!
    expect(style).toContain('padding-right: calc(var(--clear-gutter)')
    expect(style).not.toContain('num-pad-right')
  })
})
