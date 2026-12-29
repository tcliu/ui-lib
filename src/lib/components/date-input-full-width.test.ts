import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import DateField from './DateField.svelte'
import DateInput from './DateInput.svelte'
import DateRange from './DateRange.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

function fields(): HTMLInputElement[] {
  return [...target.querySelectorAll('input')].filter((node): node is HTMLInputElement => node instanceof HTMLInputElement)
}

describe('Date field controls full width', () => {
  it('hands the single field width to the container', () => {
    instance = mount(DateInput, { target, props: { value: '', fullWidth: true } })
    flushSync()
    expect((target.firstElementChild as HTMLElement).className).toContain('w-full')
    expect(fields()).toHaveLength(1)
    expect(fields()[0].style.width).toBe('100%')
  })

  it('keeps the pattern-hugging width when the flag is off', () => {
    instance = mount(DateInput, { target, props: { value: '' } })
    flushSync()
    expect(fields()[0].style.width).toContain('ch')
  })

  it('stretches both ends of a range pair', () => {
    instance = mount(DateRange, { target, props: { fullWidth: true } })
    flushSync()
    expect(fields()).toHaveLength(2)
    for (const field of fields()) expect(field.style.width).toBe('100%')
  })

  it('stretches a standalone DateField', () => {
    instance = mount(DateField, {
      target,
      props: { format: 'YYYY-MM-DD', label: 'Date', actionLabel: 'Calendar', fullWidth: true },
    })
    flushSync()
    expect((target.firstElementChild as HTMLElement).className).toContain('w-full')
    expect(fields()[0].style.width).toBe('100%')
  })

  it('lets a range pair shrink inside a narrow container', () => {
    instance = mount(DateRange, { target, props: {} })
    flushSync()
    const root = target.firstElementChild as HTMLElement
    const row = root.querySelector<HTMLElement>('.grid-cols-\\[minmax\\(0\\,1fr\\)_auto_minmax\\(0\\,1fr\\)\\]')!
    expect(row).toBeTruthy()
    expect(row.className).toContain('min-w-0')
    expect(root.className).toContain('min-w-0')
    expect(root.className).toContain('max-w-full')
    for (const field of fields()) {
      expect(field.style.width).toContain('ch')
      expect(field.className).toContain('max-w-full')
    }
  })
})
