import { createRawSnippet, flushSync, mount, unmount } from 'svelte'
import { describe, expect, it } from 'vitest'
import { resolveIconPx } from './icon-size'
import IconBase from './IconBase.svelte'

function pathSnippet() {
  return createRawSnippet(() => ({ render: () => '<path d="M 0 0H 20V 20H 0Z" />' }))
}

function render(props: Record<string, unknown> = {}) {
  const target = document.createElement('div')
  document.body.appendChild(target)
  const instance = mount(IconBase, { target, props: { children: pathSnippet(), ...props } })
  flushSync()
  const svg = target.querySelector('svg')
  if (!svg) {
    throw new Error('icon base svg not found')
  }
  const result = {
    viewBox: svg.getAttribute('viewBox'),
    width: svg.getAttribute('width'),
    height: svg.getAttribute('height'),
    fill: svg.getAttribute('fill'),
    stroke: svg.getAttribute('stroke'),
    strokeWidth: svg.getAttribute('stroke-width'),
    strokeLinecap: svg.getAttribute('stroke-linecap'),
    strokeLinejoin: svg.getAttribute('stroke-linejoin'),
    className: svg.getAttribute('class'),
    ariaHidden: svg.getAttribute('aria-hidden'),
  }
  void unmount(instance)
  target.remove()
  return result
}

describe('IconBase', () => {
  it('renders the shared square box and filled currentColor by default', () => {
    const base = render()
    const px = resolveIconPx('md')
    expect(base.viewBox).toBe('0 0 20 20')
    expect(Number(base.width)).toBeCloseTo(px)
    expect(Number(base.height)).toBeCloseTo(px)
    expect(base.fill).toBe('currentColor')
    expect(base.stroke).toBeNull()
    expect(base.ariaHidden).toBe('true')
  })

  it('derives the cropped width and height from the viewBox aspect', () => {
    const wide = render({ viewBox: '4 4 12 8' })
    const px = resolveIconPx('md')
    expect(Number(wide.width)).toBeCloseTo(px)
    expect(Number(wide.height)).toBeCloseTo((px * 8) / 12)

    const tall = render({ viewBox: '8 4 8 12' })
    expect(Number(tall.width)).toBeCloseTo((px * 8) / 12)
    expect(Number(tall.height)).toBeCloseTo(px)
  })

  it('scales the viewBox around its center without resizing the box', () => {
    const square = render({ scale: 0.8 })
    expect(square.viewBox).toBe('-2.5 -2.5 25 25')
    expect(Number(square.width)).toBeCloseTo(resolveIconPx('md'))

    const cropped = render({ viewBox: '4 4 12 8', scale: 0.8 })
    expect(cropped.viewBox).toBe('2.5 3 15 10')
    expect(Number(cropped.width)).toBeCloseTo(resolveIconPx('md'))
    expect(Number(cropped.height)).toBeCloseTo((resolveIconPx('md') * 8) / 12)
  })

  it('zooms the viewBox around its center for scale > 1 without resizing the box', () => {
    const square = render({ scale: 2 })
    expect(square.viewBox).toBe('5 5 10 10')
    expect(Number(square.width)).toBeCloseTo(resolveIconPx('md'))
    expect(Number(square.height)).toBeCloseTo(resolveIconPx('md'))

    const cropped = render({ viewBox: '4 4 12 8', scale: 2 })
    expect(cropped.viewBox).toBe('7 6 6 4')
    expect(Number(cropped.width)).toBeCloseTo(resolveIconPx('md'))
    expect(Number(cropped.height)).toBeCloseTo((resolveIconPx('md') * 8) / 12)
  })

  it('keeps a nonzero viewBox span for extreme scales', () => {
    for (const scale of [1e6, Number.MAX_VALUE, 0.0001]) {
      const extreme = render({ scale })
      const [, , width, height] = (extreme.viewBox ?? '').split(' ').map(Number)
      expect(width, String(scale)).toBeGreaterThan(0)
      expect(height, String(scale)).toBeGreaterThan(0)
    }
  })

  it('falls back to the shared box for malformed or zero-span viewBoxes', () => {
    const px = resolveIconPx('md')
    for (const viewBox of ['not a viewBox', '0 0 zero 20', '0 0 Infinity 20', '0 0 0 20', '0 0 20 -1', '0 0 20']) {
      const base = render({ viewBox })
      expect(base.viewBox, viewBox).toBe('0 0 20 20')
      expect(Number(base.width), viewBox).toBeCloseTo(px)
      expect(Number(base.height), viewBox).toBeCloseTo(px)
    }
  })

  it('forwards the root paint attributes and class', () => {
    const base = render({
      className: 'text-cyan-400',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    })
    expect(base.className).toBe('text-cyan-400')
    expect(base.fill).toBe('none')
    expect(base.stroke).toBe('currentColor')
    expect(base.strokeWidth).toBe('2')
    expect(base.strokeLinecap).toBe('round')
    expect(base.strokeLinejoin).toBe('round')

    expect(render({ fill: null }).fill).toBeNull()
  })
})
