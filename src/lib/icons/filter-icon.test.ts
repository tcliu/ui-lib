import { flushSync, mount, unmount } from 'svelte'
import { describe, expect, it } from 'vitest'
import FilterIcon from './FilterIcon.svelte'

interface RenderProps {
  variant?: 'regular' | 'sheets' | 'thin'
  scale?: number
}

function render(props: RenderProps = {}) {
  const target = document.createElement('div')
  document.body.appendChild(target)
  const instance = mount(FilterIcon, { target, props })
  flushSync()
  const svg = target.querySelector('svg')
  if (!svg) {
    throw new Error('filter icon svg not found')
  }
  const result = {
    width: svg.getAttribute('width'),
    height: svg.getAttribute('height'),
    viewBox: svg.getAttribute('viewBox'),
    path: svg.querySelector('path')?.getAttribute('d'),
  }
  void unmount(instance)
  target.remove()
  return result
}

describe('FilterIcon', () => {
  it('fills the box by default and scales the artwork inside the unchanged box', () => {
    const full = render()
    const scaled = render({ scale: 0.8 })

    expect(full.viewBox).toBe('0 0 20 20')
    expect(scaled.viewBox).toBe('-2.5 -2.5 25 25')
    expect(scaled.width).toBe(full.width)
    expect(scaled.height).toBe(full.height)
    expect(scaled.path).toBe(full.path)
  })

  it('keeps the thin variant three 2.5-unit bars across scales', () => {
    const thin = render({ variant: 'thin' })
    const scaled = render({ variant: 'thin', scale: 0.8 })

    expect(thin.path).toBe('M 0 2.5H 20V 5H 0ZM 3.5 8.75H 16.5V 11.25H 3.5ZM 7 15H 13V 17.5H 7Z')
    expect(scaled.path).toBe(thin.path)
  })
})
