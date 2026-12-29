import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import IconsPage from './+page.svelte'

vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/components/icons') },
}))

const SCOPED_VIEWBOX = '-2.5 -2.5 25 25'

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

function commitScale(value: string): void {
  const input = target.querySelector<HTMLInputElement>('input[aria-label="scale value"]')
  if (!input) {
    throw new Error('scale value input not found')
  }
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

function galleryIcons(): SVGElement[] {
  return Array.from(target.querySelectorAll<SVGElement>('[data-showcase-demo] svg'))
}

describe('Icons showcase scale wiring', () => {
  it('commits 0.8 to the gallery icons without resizing them and omits 1/invalid', async () => {
    instance = mount(IconsPage, { target })
    flushSync()

    const icons = galleryIcons()
    expect(icons.length).toBeGreaterThan(0)
    const first = icons[0]
    if (!first) {
      throw new Error('gallery icon not found')
    }
    expect(first.getAttribute('viewBox')).toBe('0 0 20 20')
    const width = first.getAttribute('width')
    const height = first.getAttribute('height')

    commitScale('0.8')
    expect(first.getAttribute('viewBox')).toBe(SCOPED_VIEWBOX)
    expect(first.getAttribute('width')).toBe(width)
    expect(first.getAttribute('height')).toBe(height)

    const showCode = target.querySelector<HTMLButtonElement>('button[aria-label="Show code"]')
    if (!showCode) {
      throw new Error('Show code toggle not found')
    }
    showCode.click()
    flushSync()
    await vi.waitFor(() => {
      const text = target.textContent ?? ''
      expect(text).toContain('scale={0.8}')
    }, { timeout: 20000 })

    commitScale('1')
    expect(first.getAttribute('viewBox')).toBe('0 0 20 20')
    await vi.waitFor(() => {
      const text = target.textContent ?? ''
      expect(text).not.toContain('scale={')
    })
    commitScale('0')
    expect(first.getAttribute('viewBox')).toBe('0 0 20 20')
    await vi.waitFor(() => {
      const text = target.textContent ?? ''
      expect(text).not.toContain('scale={')
    })
    commitScale('large')
    expect(first.getAttribute('viewBox')).toBe('0 0 20 20')
    await vi.waitFor(() => {
      const text = target.textContent ?? ''
      expect(text).not.toContain('scale={')
    })
  })
})
