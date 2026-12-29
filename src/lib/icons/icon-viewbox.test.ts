// Guards the shared icon viewport convention: every square glyph is authored
// directly in the one square viewBox — its artwork already normalized to fill
// the viewBox on the dominant axis and written on the 0.01 unit grid, so no
// per-icon `<g transform>` fit sits between the artwork and the grid — and only
// the caret family keeps a non-square, tight crop. See ARCHITECTURE.md (Icon
// glyphs).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { flushSync, mount, unmount } from 'svelte'
import type { Component } from 'svelte'
import { describe, expect, it } from 'vitest'
import { boxOf, paddedInkBox, variantInkPoints } from '../../../tools/icon-geometry.mjs'
import ChevronDownIcon from './ChevronDownIcon.svelte'
import ChevronLeftIcon from './ChevronLeftIcon.svelte'
import ChevronRightIcon from './ChevronRightIcon.svelte'
import ChevronUpIcon from './ChevronUpIcon.svelte'
import CopyIcon from './CopyIcon.svelte'
import DeleteIcon from './DeleteIcon.svelte'
import DoubleChevronDownIcon from './DoubleChevronDownIcon.svelte'
import DoubleChevronLeftIcon from './DoubleChevronLeftIcon.svelte'
import DoubleChevronRightIcon from './DoubleChevronRightIcon.svelte'
import DoubleChevronUpIcon from './DoubleChevronUpIcon.svelte'
import EditIcon from './EditIcon.svelte'
import FilterIcon from './FilterIcon.svelte'
import SpeakerIcon from './SpeakerIcon.svelte'
import StarIcon from './StarIcon.svelte'
import TableIcon from './TableIcon.svelte'
import { VARIANT_LADDERS } from './icon-variants'

const dir = join(process.cwd(), 'src/lib/icons')
const files = readdirSync(dir).filter(f => f.endsWith('.svelte') && f !== 'IconBase.svelte')
const carets = ['CaretUpIcon.svelte', 'CaretDownIcon.svelte', 'CaretLeftIcon.svelte', 'CaretRightIcon.svelte']
const nonSquare = new Set(carets)
const BOX = 20
const FILL = 0.97
const SLACK = 0.6

const read = (f: string) => readFileSync(join(dir, f), 'utf8')
const iconMarkup = (src: string) => src.match(/<IconBase\b[\s\S]*<\/IconBase>/)![0]
const openingTag = (src: string) => src.match(/<IconBase\b[\s\S]*?>/)![0]

const VARIANT_GLYPHS: Record<string, Component<any>> = {
  'ChevronDownIcon.svelte': ChevronDownIcon,
  'ChevronLeftIcon.svelte': ChevronLeftIcon,
  'ChevronRightIcon.svelte': ChevronRightIcon,
  'ChevronUpIcon.svelte': ChevronUpIcon,
  'CopyIcon.svelte': CopyIcon,
  'DeleteIcon.svelte': DeleteIcon,
  'DoubleChevronDownIcon.svelte': DoubleChevronDownIcon,
  'DoubleChevronLeftIcon.svelte': DoubleChevronLeftIcon,
  'DoubleChevronRightIcon.svelte': DoubleChevronRightIcon,
  'DoubleChevronUpIcon.svelte': DoubleChevronUpIcon,
  'EditIcon.svelte': EditIcon,
  'FilterIcon.svelte': FilterIcon,
  'SpeakerIcon.svelte': SpeakerIcon,
  'StarIcon.svelte': StarIcon,
  'TableIcon.svelte': TableIcon,
}

function staticStrokeWidths(src: string): number[] {
  const widths: number[] = []
  for (const m of src.matchAll(/stroke-width="([^"]*)"/g)) widths.push(Number(m[1]))
  for (const m of src.matchAll(/\bstrokeWidth=(?:"([^"]+)"|\{([^}]+)\})/g)) {
    const raw = m[1] ?? m[2]
    if (/^\d+(?:\.\d+)?$/.test(raw)) widths.push(Number(raw))
  }
  return widths.filter(Number.isFinite)
}

// Geometry attributes whose values are painted coordinates: the bake writes
// them on the icon grid, so each number is an integer or a two-decimal step.
const GEOMETRY_ATTRS = / (?:d|cx|cy|r|rx|ry|x|y|width|height|x1|y1|x2|y2)="([^"]+)"/g

function rootPaint(Icon: Component<any>, variant: string) {
  const target = document.createElement('div')
  document.body.appendChild(target)
  const instance = mount(Icon, { target, props: { variant } })
  flushSync()
  const svg = target.querySelector('svg')
  if (!svg) {
    throw new Error('icon svg not found')
  }
  const paint = {
    fill: svg.getAttribute('fill'),
    stroke: svg.getAttribute('stroke'),
    strokeWidth: svg.getAttribute('stroke-width'),
    strokeLinecap: svg.getAttribute('stroke-linecap'),
    strokeLinejoin: svg.getAttribute('stroke-linejoin'),
  }
  void unmount(instance)
  target.remove()
  return paint
}

describe('icon viewport', () => {
  // The renderings a glyph branches into, split out of its markup so each one is
  // checked against its own stroke treatment. A branch's `name` is the variant it
  // selects; the trailing `{:else}` branch is unnamed and pairs with whatever the
  // ladder still expects.
  function variantBranches(markup: string): { name: string; body: string }[] {
    const re =
      /\{#if variant === '([^']+)'\}([\s\S]*?)(?=\{:else if variant === '[^']+'\}|\{:else\}|\{\/if\})|\{:else if variant === '([^']+)'\}([\s\S]*?)(?=\{:else if variant === '[^']+'\}|\{:else\}|\{\/if\})|\{:else\}([\s\S]*?)(?=\{\/if\})/g
    const out: { name: string; body: string }[] = []
    for (const m of markup.matchAll(re)) {
      out.push({ name: m[1] ?? m[3] ?? 'default', body: m[2] ?? m[4] ?? m[5] ?? '' })
    }
    return out
  }

  it('every glyph composes IconBase with the square viewBox and no fit transform', () => {
    for (const f of files) {
      const src = read(f)
      const open = openingTag(src)
      // Every glyph forwards the shared size/className/scale API into IconBase;
      // square glyphs keep IconBase's default `0 0 20 20` viewBox, while the
      // caret family passes its own cropped viewBox.
      expect(open, f).toContain('{className}')
      expect(open, f).toContain('{size}')
      expect(open, f).toContain('{scale}')
      if (!nonSquare.has(f)) {
        expect(open, f).not.toMatch(/\bviewBox=/)
      }
      expect(src, f).not.toContain('transform=')
    }
  })

  it('square glyph geometry stays on the 0.01 unit icon grid', () => {
    for (const f of files) {
      if (nonSquare.has(f)) continue
      for (const [, value] of read(f).matchAll(GEOMETRY_ATTRS)) {
        for (const number of value!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []) {
          expect(number, `${f}: ${value}`).toMatch(/^-?\d+(?:\.\d{1,2})?$/)
        }
      }
    }
  })

  function expectFillsAndFits(
    { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number },
    label: string,
  ) {
    expect(Math.max(x1 - x0, y1 - y0) / BOX, `${label} fill`).toBeGreaterThan(FILL)
    expect(x0, `${label} overhang`).toBeGreaterThan(-SLACK)
    expect(y0, `${label} overhang`).toBeGreaterThan(-SLACK)
    expect(x1, `${label} overhang`).toBeLessThan(BOX + SLACK)
    expect(y1, `${label} overhang`).toBeLessThan(BOX + SLACK)
  }

  it('square glyph ink fills the viewBox on its dominant axis and stays inside it', () => {
    for (const f of files) {
      if (nonSquare.has(f)) continue
      const src = read(f)
      const markup = iconMarkup(src)
      const ladder = VARIANT_LADDERS[f]
      if (ladder) {
        // One rendering per variant, paired with its own stroke style: the
        // heavier bold stroke is bounded against its inset, flat-ended artwork
        // rather than the regular path, and a filled rendering against its own
        // geometry.
        const branches = variantBranches(markup)
        expect(branches.length, `${f} variant count`).toBe(ladder.variants.length)
        ladder.variants.forEach((variant, index) => {
          const branch = branches[index]!
          if (branch.name !== 'default') expect(branch.name, `${f} variant order`).toBe(variant)
          const ink = variantInkPoints(branch.body, ladder.styles[index]!)
          expectFillsAndFits(boxOf(ink), `${f} ${variant}`)
        })
        continue
      }
      const strokes = staticStrokeWidths(src)
      expectFillsAndFits(paddedInkBox(markup, (strokes.length ? Math.max(...strokes) : 0) / 2), f)
    }
  })

  const variantCases = Object.entries(VARIANT_LADDERS).flatMap(([file, ladder]) =>
    ladder.variants.map((variant, index) => ({ file, variant, style: ladder.styles[index]! })),
  )

  it.each(variantCases)('$file $variant paints with its registered style', ({ file, variant, style }) => {
    const Icon = VARIANT_GLYPHS[file]
    expect(Icon, file).toBeDefined()
    const paint = rootPaint(Icon!, variant)
    const filled = style.stroke === 0
    expect(paint.fill, `${file} ${variant} fill`).toBe(filled ? 'currentColor' : 'none')
    if (!filled) {
      expect(paint.stroke, `${file} ${variant} stroke`).toBe('currentColor')
      expect(paint.strokeWidth, `${file} ${variant} stroke-width`).toBe(String(style.stroke))
      expect(paint.strokeLinecap, `${file} ${variant} stroke-linecap`).toBe(style.linecap)
      expect(paint.strokeLinejoin, `${file} ${variant} stroke-linejoin`).toBe(style.linejoin)
      return
    }
    expect(['none', null], `${file} ${variant} stroke`).toContain(paint.stroke)
    expect(['0', null], `${file} ${variant} stroke-width`).toContain(paint.strokeWidth)
    expect([style.linecap, null], `${file} ${variant} stroke-linecap`).toContain(paint.strokeLinecap)
    expect([style.linejoin, null], `${file} ${variant} stroke-linejoin`).toContain(paint.strokeLinejoin)
  })

  it('the caret family keeps its tight non-square crop', () => {
    // Up/down crop 12x8 and render two-thirds tall; left/right are the same
    // triangle a quarter turn round, so they crop 8x12 and render two-thirds
    // wide. IconBase derives both dimensions from the viewBox aspect. The
    // family is optional: an app that ships no caret icon (nothing to crop)
    // simply has none to check.
    const present = carets.filter(f => files.includes(f))
    for (const f of present.filter(f => f.startsWith('CaretUp') || f.startsWith('CaretDown'))) {
      expect(read(f), f).toContain('viewBox="4')
      expect(openingTag(read(f)), f).toMatch(/viewBox="4 \d+ 12 8"/)
    }
    for (const f of present.filter(f => f.startsWith('CaretLeft') || f.startsWith('CaretRight'))) {
      expect(openingTag(read(f)), f).toMatch(/viewBox="\d+ 4 8 12"/)
    }
  })
})
