import { describe, expect, it } from 'vitest'
import { numberInputFixture } from './number-input.harness'

const fixture = numberInputFixture()
const { mountInput } = fixture

// The focus handler defers the caret move one microtask so it lands after the
// browser's own placement.
const settle = () => Promise.resolve()

function click(element: HTMLElement): void {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

describe('NumberInput caret placement', () => {
  it('puts the caret after the value on focus when caretAtEnd is set', async () => {
    const input = await mountInput({ value: '123', caretAtEnd: true })
    input.setSelectionRange(0, 0)
    input.focus()
    await settle()
    expect(input.selectionStart).toBe(3)
    expect(input.selectionEnd).toBe(3)
  })

  it('puts the caret after the value on a click while already focused', async () => {
    const input = await mountInput({ value: '123', caretAtEnd: true })
    input.focus()
    await settle()
    // A click on a focused field fires no focus event; the click path still
    // moves the caret off the clicked position.
    input.setSelectionRange(0, 0)
    click(input)
    expect(input.selectionStart).toBe(3)
    expect(input.selectionEnd).toBe(3)
  })

  it('keeps the caret where the default mode puts it', async () => {
    const input = await mountInput({ value: '123' })
    input.focus()
    await settle()
    // Keyboard focus lands at the end; a click must not re-place it when
    // `caretAtEnd` is off.
    input.setSelectionRange(0, 0)
    click(input)
    expect(input.selectionStart).toBe(0)
  })
})
