import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { VARIANT_LADDERS } from '#lib/icons/icon-variants.js'
import { createSnippetComponent } from '#showcase/playground/snippet-playground.js'
import { staged } from '#showcase/playground/staged.js'
import {
  ALL_VARIANTS,
  buildIconsSnippet,
  ICON_COMPONENTS,
  ICON_ENTRIES,
  iconLabel,
  iconTakesVariant,
  variantFor,
  variantsFor,
} from './demo-snippet'

const BARE = {
  size: staged('', true),
  tint: '',
  className: staged('', true),
  variant: staged(''),
  scale: staged('1'),
}

describe('buildIconsSnippet', () => {
  it('compiles the gallery seed through the playground preamble', { timeout: 30000 }, async () => {
    const component = await createSnippetComponent(buildIconsSnippet(BARE), {})
    expect(typeof component).toBe('function')
  })

  it('renders bare icons while unset', () => {
    const source = buildIconsSnippet(BARE)
    for (const entry of ICON_ENTRIES) {
      expect(source).toContain(`<${entry.name}Icon />${iconLabel(entry)}`)
    }
    expect(source).not.toContain('className=')
  })

  it('applies the chosen size and tint', () => {
    const source = buildIconsSnippet({ ...BARE, size: staged('lg', true), tint: 'text-cyan-400' })
    expect(source).toContain('<CheckIcon size="lg" className="text-cyan-400" />Check')
  })

  it('emits a numeric size as an expression and omits invalid sizes', () => {
    const numeric = buildIconsSnippet({ ...BARE, size: staged('14', true) })
    expect(numeric).toContain('<CheckIcon size={14} />Check')
    const invalid = buildIconsSnippet({ ...BARE, size: staged('huge', true) })
    expect(invalid).not.toContain('size=')
  })

  it('omits component defaults (the Value column prefills them)', () => {
    const source = buildIconsSnippet({ ...BARE, size: staged('md', true) })
    for (const entry of ICON_ENTRIES) {
      expect(source).toContain(`<${entry.name}Icon />${iconLabel(entry)}`)
    }
    expect(source).not.toContain('size=')
  })

  it('appends a custom className', () => {
    const source = buildIconsSnippet({ ...BARE, className: staged('shrink-0', true) })
    expect(source).toContain('<CheckIcon className="shrink-0" />Check')
  })

  it('applies the variant to the glyphs that carry it', () => {
    const source = buildIconsSnippet({ ...BARE, variant: staged('bold', true) })
    expect(source).toContain('<ChevronUpIcon variant="bold" />ChevronUp')
    expect(source).toContain('<DoubleChevronLeftIcon variant="bold" />DoubleChevronLeft')
    expect(source).toContain('<CheckIcon />Check')
    expect(source).not.toContain('<CheckIcon variant=')
    expect(source).not.toContain('<CopyIcon variant=')
  })

  it('applies each registered variant to the glyphs that carry it', () => {
    const heavy = buildIconsSnippet({ ...BARE, variant: staged('heavy', true) })
    expect(heavy).toContain('<DoubleChevronLeftIcon variant="heavy" />DoubleChevronLeft')
    expect(heavy).not.toContain('<ChevronUpIcon variant="heavy" />ChevronUp')

    const compact = buildIconsSnippet({ ...BARE, variant: staged('compact', true) })
    expect(compact).toContain('<CopyIcon variant="compact" />Copy')
    expect(compact).not.toContain('<ChevronUpIcon variant="compact" />ChevronUp')

    const solid = buildIconsSnippet({ ...BARE, variant: staged('solid', true) })
    expect(solid).toContain('<EditIcon variant="solid" />Edit')
    expect(solid).not.toContain('<ChevronUpIcon variant="solid" />ChevronUp')

    const rows = buildIconsSnippet({ ...BARE, variant: staged('rows', true) })
    expect(rows).toContain('<DeleteIcon variant="rows" />Delete')
    expect(rows).not.toContain('<TableIcon variant="rows" />Table')

    const columns = buildIconsSnippet({ ...BARE, variant: staged('columns', true) })
    expect(columns).toContain('<DeleteIcon variant="columns" />Delete')
    expect(columns).not.toContain('<TableIcon variant="columns" />Table')

    const insertRowAbove = buildIconsSnippet({ ...BARE, variant: staged('insertRowAbove', true) })
    expect(insertRowAbove).toContain('<TableIcon variant="insertRowAbove" />Table')
    expect(insertRowAbove).not.toContain('<DeleteIcon variant="insertRowAbove" />Delete')
  })

  it('offers every registered variant in the playground', () => {
    const registered = [...new Set(Object.values(VARIANT_LADDERS).flatMap(ladder => [...ladder.variants]))]
    expect(ALL_VARIANTS).toEqual(registered)
  })

  it('omits the variant while its eye is off', () => {
    const off = buildIconsSnippet({ ...BARE, variant: staged('bold') })
    expect(off).not.toContain('variant=')
  })

  it('omits the staged size while its eye is off', () => {
    const source = buildIconsSnippet({ ...BARE, size: staged('lg') })
    expect(source).not.toContain('size=')
  })

  it('omits the staged className while its eye is off but keeps the tint', () => {
    const source = buildIconsSnippet({ ...BARE, tint: 'text-cyan-400', className: staged('shrink-0') })
    expect(source).toContain('<CheckIcon className="text-cyan-400" />Check')
    expect(source).not.toContain('shrink-0')
  })

  it('applies a positive non-default scale to every glyph and omits the default or invalid values', () => {
    const scaled = buildIconsSnippet({ ...BARE, scale: staged('0.8', true) })
    for (const entry of ICON_ENTRIES) {
      expect(scaled).toContain(`<${entry.name}Icon scale={0.8} />${iconLabel(entry)}`)
    }
    expect(buildIconsSnippet({ ...BARE, scale: staged('1', true) })).not.toContain('scale=')
    expect(buildIconsSnippet({ ...BARE, scale: staged('0', true) })).not.toContain('scale=')
    expect(buildIconsSnippet({ ...BARE, scale: staged('large', true) })).not.toContain('scale=')
    expect(buildIconsSnippet({ ...BARE, scale: staged('0.8') })).not.toContain('scale=')
  })
})

describe('ICON_COMPONENTS parity', () => {
  it('maps a component for every ICON_ENTRIES name', () => {
    const missing = [...new Set(ICON_ENTRIES.map(entry => entry.name))].filter(name => !ICON_COMPONENTS[name])
    expect(missing).toEqual([])
  })

  it('carries no component for a name outside ICON_ENTRIES', () => {
    const known = new Set(ICON_ENTRIES.map(entry => entry.name))
    const extra = Object.keys(ICON_COMPONENTS).filter(name => !known.has(name))
    expect(extra).toEqual([])
  })
})

describe('icon gallery coverage', () => {
  // The page is the icon set's index, so a glyph file cannot ship without an
  // entry: read the directory instead of trusting the hand-kept list.
  const glyphs = readdirSync(join(process.cwd(), 'src/lib/icons'))
    .filter(name => name.endsWith('Icon.svelte'))
    .map(name => name.replace(/\.svelte$/, ''))

  it('lists an entry for every glyph in src/lib/icons', () => {
    const listed = new Set(ICON_ENTRIES.map(entry => `${entry.name}Icon`))
    expect(glyphs.filter(glyph => !listed.has(glyph))).toEqual([])
  })

  it('lists entries in name order', () => {
    const names = ICON_ENTRIES.map(entry => entry.name)
    expect(names).toEqual([...names].sort())
  })

  it('treats exactly the registered glyphs as variant-capable', () => {
    expect(ICON_ENTRIES.map(entry => entry.name).filter(iconTakesVariant)).toEqual([
      'ChevronDown',
      'ChevronLeft',
      'ChevronRight',
      'ChevronUp',
      'Copy',
      'Delete',
      'DoubleChevronDown',
      'DoubleChevronLeft',
      'DoubleChevronRight',
      'DoubleChevronUp',
      'Edit',
      'Filter',
      'Speaker',
      'Star',
      'Table',
    ])
  })

  it('gives a glyph the variant only when it carries it', () => {
    for (const entry of ICON_ENTRIES) {
      const variants = variantsFor(entry.name)
      for (const variant of ALL_VARIANTS) {
        const expected = variants.includes(variant) ? { variant } : {}
        expect(variantFor(entry.name, variant), `${entry.name} ${variant}`).toEqual(expected)
      }
      expect(variantFor(entry.name, undefined), entry.name).toEqual({})
    }
  })
})
