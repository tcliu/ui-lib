import { describe, expect, it } from 'vitest'
import { escapeAttr } from './snippet-build'
import {
  extractComponentAttributes,
  extractScriptJsonConst,
  extractScriptNumber,
  extractScriptValue,
} from './snippet-attributes'

describe('extractComponentAttributes', () => {
  it('extracts string, bare, and expression attributes without tripping on arrows', () => {
    const attrs = extractComponentAttributes(
      [
        '<SelectDropdown',
        '  ariaLabel="mini"',
        '  size="lg"',
        '  filterable',
        '  autoPlace={false}',
        '  onSelect={next => (value = next)} />',
      ].join('\n'),
      'SelectDropdown',
    )
    expect(attrs?.get('ariaLabel')).toEqual({ kind: 'string', value: 'mini' })
    expect(attrs?.get('size')).toEqual({ kind: 'string', value: 'lg' })
    expect(attrs?.get('filterable')).toEqual({ kind: 'bare' })
    expect(attrs?.get('autoPlace')).toEqual({ kind: 'expression', value: 'false' })
    expect(attrs?.get('onSelect')).toEqual({ kind: 'expression', value: 'next => (value = next)' })
  })

  it('finds the named tag among other markup', () => {
    const attrs = extractComponentAttributes('<div><ChipDropdown label="x" /></div>', 'ChipDropdown')
    expect([...attrs?.keys() ?? []]).toEqual(['label'])
    expect(attrs?.get('label')).toEqual({ kind: 'string', value: 'x' })
  })

  it('skips a longer tag with the same prefix (Chip vs ChipDropdown)', () => {
    const source = '<ChipDropdown label="dropdown" />\n<Chip label="chip" />'
    expect(extractComponentAttributes(source, 'Chip')?.get('label')).toEqual({
      kind: 'string',
      value: 'chip',
    })
    expect(extractComponentAttributes('<ChipDropdown label="only" />', 'Chip')).toBeNull()
  })

  it('skips a longer tag with the same prefix (Button vs Buttons)', () => {
    const source = '<Buttons align="right">\n  <Button variant="ghost">Go</Button>\n</Buttons>'
    expect(extractComponentAttributes(source, 'Button')?.get('variant')).toEqual({
      kind: 'string',
      value: 'ghost',
    })
    expect(extractComponentAttributes('<Buttons align="right"></Buttons>', 'Button')).toBeNull()
  })

  it('skips a longer tag with the same prefix (Menu vs MenuIcon)', () => {
    const source = '<MenuIcon />\n<Menu label="actions" />'
    expect(extractComponentAttributes(source, 'Menu')?.get('label')).toEqual({
      kind: 'string',
      value: 'actions',
    })
    expect(extractComponentAttributes('<MenuIcon />', 'Menu')).toBeNull()
  })

  it('records bind directives under their prop name and skips other directives', () => {
    const attrs = extractComponentAttributes(
      [
        '<NumberRange',
        '  bind:from={from}',
        '  bind:to={to}',
        '  min={0}',
        '  on:click|preventDefault={handle}',
        '  use:action',
        '  bind:value',
        '  ariaLabel="Amount" />',
      ].join('\n'),
      'NumberRange',
    )
    expect(attrs?.get('from')).toEqual({ kind: 'expression', value: 'from' })
    expect(attrs?.get('to')).toEqual({ kind: 'expression', value: 'to' })
    expect(attrs?.get('min')).toEqual({ kind: 'expression', value: '0' })
    expect(attrs?.get('value')).toEqual({ kind: 'expression', value: 'value' })
    expect(attrs?.get('ariaLabel')).toEqual({ kind: 'string', value: 'Amount' })
    expect(attrs?.has('click')).toBe(false)
    expect(attrs?.has('action')).toBe(false)
  })

  it('unescapes quoted attribute values so they round-trip through escapeAttr', () => {
    const attrs = extractComponentAttributes(
      '<Widget ariaLabel="A &quot;range&quot; &amp; more" />',
      'Widget',
    )
    expect(attrs?.get('ariaLabel')).toEqual({ kind: 'string', value: 'A "range" & more' })
  })

  it('round-trips trailing backslashes and embedded escaped quotes through escapeAttr', () => {
    for (const value of ['tail\\', 'C:\\path\\', 'A "range" & more', 'slash and quote "\\']) {
      const attrs = extractComponentAttributes(`<Widget ariaLabel="${escapeAttr(value)}" />`, 'Widget')
      expect(attrs?.get('ariaLabel'), value).toEqual({ kind: 'string', value })
    }
  })

  it('handles escaped quotes and backslash pairs in expression strings', () => {
    const attrs = extractComponentAttributes(
      `<Widget text={'a\\'b'} slash={'a\\\\'} other={1} />`,
      'Widget',
    )
    expect(attrs?.get('text')).toEqual({ kind: 'expression', value: "'a\\'b'" })
    expect(attrs?.get('slash')).toEqual({ kind: 'expression', value: "'a\\\\'" })
    expect(attrs?.get('other')).toEqual({ kind: 'expression', value: '1' })
  })

  it('returns null without a complete named tag', () => {
    expect(extractComponentAttributes('<Button>Hi</Button>', 'SelectDropdown')).toBeNull()
    expect(extractComponentAttributes('<SelectDropdown size="lg"', 'SelectDropdown')).toBeNull()
    expect(extractComponentAttributes('<SelectDropdown {...spread} />', 'SelectDropdown')).toBeNull()
  })

  it('reads script-local value state back out', () => {
    expect(extractScriptValue('let stageWidth = $state(560)\nlet value = $state("four")')).toBe('four')
    expect(extractScriptValue('let value = $state("a\\"b")')).toBe('a"b')
    expect(extractScriptValue('let value = $state(4)')).toBeNull()
    expect(extractScriptValue('no script here')).toBeNull()
  })

  it('reads script-local state by name', () => {
    const declarations = 'let from = $state("2026-09-01")\nlet to = $state("")'
    expect(extractScriptValue(declarations, 'from')).toBe('2026-09-01')
    expect(extractScriptValue(declarations, 'to')).toBe('')
    expect(extractScriptValue(declarations, 'value')).toBeNull()
    expect(extractScriptValue(declarations, 'fro')).toBeNull()
  })

  it('reads script-local numeric state back out', () => {
    expect(extractScriptNumber('let value = $state(40)')).toBe('40')
    expect(extractScriptNumber('let from = $state(-12.5)', 'from')).toBe('-12.5')
    expect(extractScriptNumber('let to = $state(1e+21)', 'to')).toBe('1e+21')
    expect(extractScriptNumber('let value = $state(undefined)')).toBeNull()
    expect(extractScriptNumber('let value = $state("four")')).toBeNull()
    expect(extractScriptNumber('let other = $state(25)', 'value')).toBeNull()
    expect(extractScriptNumber('no script here')).toBeNull()
  })

  it('reads script-local array state back out', () => {
    expect(
      extractScriptJsonConst('let stageWidth = $state(560)\nlet columns = $state([{ "key": "id" }])', 'columns'),
    ).toEqual([{ key: 'id' }])
    expect(extractScriptJsonConst('let columns = $state([{ "key": "a[b" }])', 'columns')).toEqual([{ key: 'a[b' }])
    expect(extractScriptJsonConst('let columns = $state(4)', 'columns')).toBeNull()
    expect(extractScriptJsonConst('let columns = $state([{ "key": "id" }', 'columns')).toBeNull()
    expect(extractScriptJsonConst('let other = $state([1])', 'columns')).toBeNull()
    expect(extractScriptJsonConst('no script here', 'columns')).toBeNull()
  })
})
