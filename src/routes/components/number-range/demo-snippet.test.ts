import { describe, expect, it } from 'vitest'
import { syncFieldsOf, syncSnippetToState } from '#showcase/playground/snippet-sync.js'
import { staged } from '#showcase/playground/staged.js'
import {
  buildNumberRangeSnippet,
  parseRangeBoundsJson,
  readRangeBoundsState,
  type NumberRangeSnippetState,
} from './demo-snippet'

function state(overrides: Partial<NumberRangeSnippetState> = {}): NumberRangeSnippetState {
  return {
    from: staged('25', true),
    to: staged('75', true),
    min: staged(''),
    max: staged(''),
    step: staged('1'),
    slider: staged('yes'),
    disabled: staged('no'),
    readonly: staged('no'),
    clearable: staged('no'),
    clearLabel: staged(''),
    defaultValue: staged({}),
    ariaLabel: staged('Amount range', true),
    size: staged('md'),
    ratios: staged({}),
    ...overrides,
  }
}

describe('buildNumberRangeSnippet', () => {
  it('seeds the bound ends as script state and omits defaults', () => {
    const source = buildNumberRangeSnippet(state())
    expect(source).toContain('let from = $state(25)')
    expect(source).toContain('let to = $state(75)')
    expect(source).toContain('  bind:from={from}')
    expect(source).toContain('  bind:to={to}')
    expect(source).toContain('ariaLabel="Amount range"')
    expect(source).not.toContain('min=')
    expect(source).not.toContain('max=')
    expect(source).not.toContain('step=')
    expect(source).not.toContain('slider')
    expect(source).not.toContain('disabled')
    expect(source).not.toContain('readonly')
    expect(source).not.toContain('clearable')
    expect(source).not.toContain('clearLabel')
    expect(source).not.toContain('defaultValue')
    expect(source).not.toMatch(/^\s*size=/m)
    expect(source).not.toContain('ratios=')
    expect(source).toContain(
      `<span class="text-sm text-slate-400">from: {from ?? '—'} · to: {to ?? '—'}</span>`,
    )
  })

  it('keeps applied bound ends bound even when initially unset or non-numeric', () => {
    const blank = buildNumberRangeSnippet(state({ from: staged('', true), to: staged('abc', true) }))
    expect(blank).toContain('let from = $state(undefined)')
    expect(blank).toContain('let to = $state(undefined)')
    expect(blank).toContain('  bind:from={from}')
    expect(blank).toContain('  bind:to={to}')
  })

  it('omits eye-off bound seeds, binds, and readouts while keeping committed data parked', () => {
    const off = buildNumberRangeSnippet(state({ from: staged('25'), to: staged('75') }))
    expect(off).not.toContain('<script>')
    expect(off).not.toContain('let from')
    expect(off).not.toContain('let to')
    expect(off).not.toContain('bind:from')
    expect(off).not.toContain('bind:to')
    expect(off).not.toContain('from:')
    expect(off).not.toContain('to:')
    expect(off).toContain('<NumberRange')

    const partial = buildNumberRangeSnippet(state({ from: staged('25', true), to: staged('75') }))
    expect(partial).toContain('let from = $state(25)')
    expect(partial).not.toContain('let to')
    expect(partial).toContain('  bind:from={from}')
    expect(partial).not.toContain('bind:to')
    expect(partial).toContain(`from: {from ?? '—'}`)
    expect(partial).not.toContain('to:')
  })

  it('mounts an initially unset end so typing updates the readout', { timeout: 30000 }, async () => {
    const { flushSync, mount, unmount } = await import('svelte')
    const { createSnippetComponent } = await import('#showcase/playground/snippet-playground.js')
    const component = await createSnippetComponent(
      buildNumberRangeSnippet(state({ from: staged('', true), to: staged('75', true) })),
      { rangeLabel: 'Amount range' },
    )
    const target = document.createElement('div')
    document.body.appendChild(target)
    const instance = mount(component, { target })
    flushSync()
    try {
      const fields = [...target.querySelectorAll<HTMLInputElement>('input[type="text"]')]
      expect(fields).toHaveLength(2)
      expect(target.textContent).toContain('from: — · to: 75')
      fields[0]!.value = '12'
      fields[0]!.dispatchEvent(new Event('input', { bubbles: true }))
      flushSync()
      expect(target.textContent).toContain('from: 12 · to: 75')
    } finally {
      await unmount(instance)
      target.remove()
    }
  })

  it('emits bounds, step, flags, size, and the ratios override while applied', () => {
    const source = buildNumberRangeSnippet(
      state({
        min: staged('0', true),
        max: staged('1000', true),
        step: staged('0.5', true),
        slider: staged('no', true),
        disabled: staged('yes', true),
        readonly: staged('yes', true),
        clearable: staged('yes', true),
        clearLabel: staged('Clear range', true),
        defaultValue: staged({ from: 10, to: 90 }, true),
        size: staged('lg', true),
        ratios: staged({ gap: 0.75 }, true),
      }),
    )
    expect(source).toContain('let defaultValue = $state({"from":10,"to":90})')
    expect(source).toContain('  min={0}')
    expect(source).toContain('  max={1000}')
    expect(source).toContain('  step={0.5}')
    expect(source).toContain('  slider={false}')
    expect(source).toContain('  disabled')
    expect(source).toContain('  readonly')
    expect(source).toContain('  clearable')
    expect(source).toContain('  clearLabel="Clear range"')
    expect(source).toContain('  defaultValue={defaultValue}')
    expect(source).toContain('  size="lg"')
    expect(source).toContain('  ratios={{"gap":0.75}}')
  })

  it('drops the literal label for the scope fallback when its eye is off', () => {
    const source = buildNumberRangeSnippet(state({ ariaLabel: staged('Amount range') }))
    expect(source).toContain('ariaLabel={rangeLabel}')
    expect(source).not.toContain('ariaLabel="Amount range"')
    const escaped = buildNumberRangeSnippet(state({ ariaLabel: staged('A "range" & more', true) }))
    expect(escaped).toContain('ariaLabel="A &quot;range&quot; &amp; more"')
  })

  it('emits numeric sizes as expressions and omits default, off, or invalid sizes', () => {
    const numeric = buildNumberRangeSnippet(state({ size: staged('20', true) }))
    expect(numeric).toContain('  size={20}')
    expect(numeric).not.toContain('size="20"')

    const named = buildNumberRangeSnippet(state({ size: staged('lg', true) }))
    expect(named).toContain('  size="lg"')

    const defaultValue = buildNumberRangeSnippet(state({ size: staged('md', true) }))
    expect(defaultValue).not.toMatch(/^\s*size=/m)

    const invalid = buildNumberRangeSnippet(state({ size: staged('huge', true) }))
    expect(invalid).not.toMatch(/^\s*size=/m)

    const off = buildNumberRangeSnippet(state({ size: staged('20') }))
    expect(off).not.toMatch(/^\s*size=/m)
  })

  it('omits eye-gated props while off and ignores invalid numbers', () => {
    const off = buildNumberRangeSnippet(
      state({
        min: staged('10'),
        max: staged('20'),
        step: staged('5'),
        slider: staged('no'),
        size: staged('lg'),
        ratios: staged({ gap: 0.75 }),
      }),
    )
    expect(off).not.toContain('min=')
    expect(off).not.toContain('max=')
    expect(off).not.toContain('step=')
    expect(off).not.toContain('slider')
    expect(off).not.toMatch(/^\s*size=/m)
    expect(off).not.toContain('ratios=')

    const invalid = buildNumberRangeSnippet(
      state({ min: staged('nope', true), max: staged('', true), step: staged('1', true) }),
    )
    expect(invalid).not.toContain('min=')
    expect(invalid).not.toContain('max=')
    expect(invalid).not.toContain('step=')
  })
})

describe('NumberRange show-code sync', () => {
  it('syncs edited bound seeds despite bind directives', () => {
    const range = state()
    const writes: [string, string][] = []
    syncSnippetToState(
      buildNumberRangeSnippet(range)
        .replace('let from = $state(25)', 'let from = $state(40)')
        .replace('let to = $state(75)', 'let to = $state(90)'),
      {
        tag: 'NumberRange',
        fields: [
          { attr: 'from', kind: 'scriptNumber', set: value => writes.push(['from', value]) },
          { attr: 'to', kind: 'scriptNumber', set: value => writes.push(['to', value]) },
        ],
        onDone: () => {},
      },
    )
    expect(writes).toEqual([
      ['from', '40'],
      ['to', '90'],
    ])
  })

  it('updates a parked bound seed while its eye is off and restores the eye', () => {
    const writes: string[] = []
    const toggles: boolean[] = []
    const toggle = {
      enabled: false,
      onToggle: (enabled: boolean) => toggles.push(enabled),
      setEnabled: (enabled: boolean) => toggles.push(enabled),
    }
    const fields = syncFieldsOf([
      {
        name: 'from',
        type: 'number?',
        defaultValue: '—',
        note: '',
        editor: 'text',
        value: '25',
        onChange: value => {
          writes.push(value)
          toggle.onToggle(true)
        },
        toggle,
        sync: { kind: 'scriptNumber' },
      },
    ])
    syncSnippetToState(
      buildNumberRangeSnippet(state()).replace('let from = $state(25)', 'let from = $state(40)'),
      { tag: 'NumberRange', fields, onDone: () => {} },
    )
    expect(writes).toEqual(['40'])
    expect(toggles).toEqual([true, false])
  })
})

describe('range bounds defaultValue', () => {
  it('validates default-value objects and reads seeded declarations', () => {
    expect(parseRangeBoundsJson('{"from":10,"to":90}')).toEqual({ from: 10, to: 90 })
    expect(parseRangeBoundsJson('{"from":10}')).toEqual({ from: 10 })
    expect(parseRangeBoundsJson('{}')).toEqual({})
    expect(parseRangeBoundsJson('{"min":10}')).toBeNull()
    expect(parseRangeBoundsJson('{"from":"10"}')).toBeNull()
    expect(parseRangeBoundsJson('[]')).toBeNull()
    expect(parseRangeBoundsJson('not json')).toBeNull()
    expect(readRangeBoundsState('let defaultValue = $state({"from":10,"to":90})')).toBe(
      '{"from":10,"to":90}',
    )
    expect(readRangeBoundsState('let defaultValue = $state({})')).toBeNull()
    expect(readRangeBoundsState('let other = $state({"from":1})')).toBeNull()
  })
})
