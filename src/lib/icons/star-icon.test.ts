import { flushSync, mount, unmount } from 'svelte'
import { describe, expect, it } from 'vitest'
import StarIcon from './StarIcon.svelte'

interface RenderProps {
  variant?: 'regular' | 'solid'
  scale?: number
  className?: string
}

function render(props: RenderProps = {}) {
  const target = document.createElement('div')
  document.body.appendChild(target)
  const instance = mount(StarIcon, { target, props })
  flushSync()
  const svg = target.querySelector('svg')
  if (!svg) {
    throw new Error('star icon svg not found')
  }
  const result = {
    className: svg.getAttribute('class'),
    viewBox: svg.getAttribute('viewBox'),
    width: svg.getAttribute('width'),
    height: svg.getAttribute('height'),
    fill: svg.getAttribute('fill'),
    stroke: svg.getAttribute('stroke'),
    strokeWidth: svg.getAttribute('stroke-width'),
    strokeLinecap: svg.getAttribute('stroke-linecap'),
    strokeLinejoin: svg.getAttribute('stroke-linejoin'),
    path: svg.querySelector('path')?.getAttribute('d'),
  }
  void unmount(instance)
  target.remove()
  return result
}

describe('StarIcon', () => {
  it('renders the outlined regular star with the registered stroke treatment', () => {
    const regular = render()

    expect(regular.viewBox).toBe('0 0 20 20')
    expect(regular.fill).toBe('none')
    expect(regular.stroke).toBe('currentColor')
    expect(regular.strokeWidth).toBe('1.8')
    expect(regular.strokeLinecap).toBe('round')
    expect(regular.strokeLinejoin).toBe('round')
    expect(regular.path).toContain('M 10 1')
  })

  it('renders the filled solid star with no stroke', () => {
    const solid = render({ variant: 'solid' })

    expect(solid.fill).toBe('currentColor')
    expect(solid.stroke).toBe('none')
    expect(solid.strokeWidth).toBe('0')
    expect(solid.path).toContain('M 10 0')
  })

  it('scales the artwork viewBox while preserving the icon box and forwards className', () => {
    const full = render({ className: 'text-amber-400' })
    const scaled = render({ scale: 0.8 })

    expect(scaled.viewBox).toBe('-2.5 -2.5 25 25')
    expect(scaled.width).toBe(full.width)
    expect(scaled.height).toBe(full.height)
    expect(full.className).toBe('text-amber-400')
  })
})
