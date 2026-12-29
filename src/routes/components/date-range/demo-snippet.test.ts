import { describe, expect, it } from 'vitest'
import { createSnippetComponent } from '#showcase/playground/snippet-playground.js'
import type { TriState } from '#showcase/playground/snippet-build.js'
import { staged } from '#showcase/playground/staged.js'
import { buildDateRangeSnippet, parseDateRangeBoundsJson, readDateRangeBoundsState } from './demo-snippet'

const base = {
  from: staged(''),
  to: staged(''),
  min: staged(''),
  max: staged(''),
  slider: staged('' as TriState),
  step: staged(''),
  time: staged('' as TriState),
  format: staged(''),
  closeOnSelect: staged('' as TriState),
  highlightRange: staged('' as TriState),
  clearable: staged('' as TriState),
  clearLabel: staged(''),
  defaultValue: staged({}),
  variant: staged(''),
  hideOutline: staged('' as TriState),
  fullWidth: staged('' as TriState),
  inputClass: staged(''),
  className: staged(''),
  size: staged(''),
  ratios: staged({}),
}

describe('buildDateRangeSnippet', () => {
  it('seeds both ends and emits the range wiring', () => {
    const source = buildDateRangeSnippet({
      ...base,
      from: staged('2026-09-01', true),
      to: staged('2026-09-19', true),
    })
    expect(source).toContain('let from = $state("2026-09-01")')
    expect(source).toContain('let to = $state("2026-09-19")')
    expect(source).toContain('  from={from}')
    expect(source).toContain('  to={to}')
    expect(source).toContain('  onFrom={next => (from = next ?? \'\')}')
    expect(source).toContain('  onTo={next => (to = next ?? \'\')}')
    expect(source).toContain("from: {from || '—'} · to: {to || '—'}")
    expect(source).not.toContain('slider')
    expect(source).not.toContain('min=')
    expect(source).not.toContain('max=')
  })

  it('omits eyes-off from/to seeds, props, callbacks, and readout', () => {
    const none = buildDateRangeSnippet(base)
    expect(none).not.toContain('<script>')
    expect(none).not.toContain('let from')
    expect(none).not.toContain('let to')
    expect(none).not.toContain('from={from}')
    expect(none).not.toContain('to={to}')
    expect(none).not.toContain('onFrom')
    expect(none).not.toContain('onTo')
    expect(none).not.toContain('from:')
    expect(none).not.toContain('to:')
    expect(none).not.toContain('text-slate-400')

    const onlyFrom = buildDateRangeSnippet({
      ...base,
      from: staged('2026-09-01', true),
      to: staged('2026-09-19'),
    })
    expect(onlyFrom).toContain('let from = $state("2026-09-01")')
    expect(onlyFrom).not.toContain('let to')
    expect(onlyFrom).toContain('  from={from}')
    expect(onlyFrom).toContain('  onFrom={next => (from = next ?? \'\')}')
    expect(onlyFrom).not.toContain('to={to}')
    expect(onlyFrom).not.toContain('onTo')
    expect(onlyFrom).toContain("from: {from || '—'}")
    expect(onlyFrom).not.toContain('to: {to')

    const onlyTo = buildDateRangeSnippet({
      ...base,
      from: staged('2026-09-01'),
      to: staged('2026-09-19', true),
    })
    expect(onlyTo).not.toContain('let from')
    expect(onlyTo).toContain('let to = $state("2026-09-19")')
    expect(onlyTo).not.toContain('from={from}')
    expect(onlyTo).not.toContain('onFrom')
    expect(onlyTo).toContain('  to={to}')
    expect(onlyTo).toContain('  onTo={next => (to = next ?? \'\')}')
    expect(onlyTo).not.toContain('from: {from')
    expect(onlyTo).toContain("to: {to || '—'}")
  })

  it('emits slider, bounds, and other curated props while applied', () => {
    const source = buildDateRangeSnippet({
      ...base,
      min: staged('2026-09-01', true),
      max: staged('2026-09-30', true),
      slider: staged('yes', true),
      step: staged('1', true),
      time: staged('yes', true),
      format: staged('D MMM', true),
      closeOnSelect: staged('no', true),
      highlightRange: staged('yes', true),
      variant: staged('embedded', true),
      hideOutline: staged('yes', true),
      fullWidth: staged('yes', true),
      inputClass: staged('border-cyan-500', true),
      className: staged('w-48', true),
      size: staged('lg', true),
      ratios: staged({ padX: 0.75 }, true),
    })
    expect(source).toContain('  slider\n')
    expect(source).toMatch(/^  step=\{1\}$/m)
    expect(source).toContain('  time\n')
    expect(source).toContain(' min="2026-09-01"')
    expect(source).toContain(' max="2026-09-30"')
    expect(source).toContain(' format="D MMM"')
    expect(source).toContain('  closeOnSelect={false}')
    expect(source).toContain('  highlightRange\n')
    expect(source).toContain('  variant="embedded"')
    expect(source).toContain('  hideOutline\n')
    expect(source).toContain('  fullWidth\n')
    expect(source).toContain(' inputClass="border-cyan-500"')
    expect(source).toContain(' className="w-48"')
    expect(source).toContain(' size="lg"')
    expect(source).toContain('ratios={{"padX":0.75}}')
  })

  it('omits a non-positive or non-numeric slider step', () => {
    for (const step of ['0', '-1', 'abc']) {
      const source = buildDateRangeSnippet({ ...base, step: staged(step, true) })
      expect(source).not.toMatch(/^\s*step=/m)
    }
    const positive = buildDateRangeSnippet({ ...base, step: staged('0.5', true) })
    expect(positive).toMatch(/^  step=\{0\.5\}$/m)
  })

  it('omits defaults and off eyes', () => {
    const source = buildDateRangeSnippet({
      ...base,
      variant: staged('bordered', true),
      hideOutline: staged('no', true),
      fullWidth: staged('no', true),
      size: staged('md', true),
    })
    expect(source).not.toContain('variant=')
    expect(source).not.toContain('hideOutline')
    expect(source).not.toContain('fullWidth')
    expect(source).not.toContain('size=')
  })

  it('emits clear props and a seeded default-value baseline', () => {
    const source = buildDateRangeSnippet({
      ...base,
      clearable: staged('yes', true),
      clearLabel: staged('Reset range', true),
      defaultValue: staged({ from: '2026-09-01', to: '2026-09-30' }, true),
    })
    expect(source).toContain('let defaultValue = $state({"from":"2026-09-01","to":"2026-09-30"})')
    expect(source).toContain('  clearable\n')
    expect(source).toContain(' clearLabel="Reset range"')
    expect(source).toContain('  defaultValue={defaultValue}')
    const off = buildDateRangeSnippet({
      ...base,
      clearable: staged('no', true),
      defaultValue: staged({}, true),
    })
    expect(off).not.toContain('clearable')
    expect(off).not.toContain('defaultValue')
  })

  it('parses and reads date-range default bounds', () => {
    expect(parseDateRangeBoundsJson('{"from":"2026-09-01"}')).toEqual({ from: '2026-09-01' })
    expect(parseDateRangeBoundsJson('{"from":1}')).toBeNull()
    expect(parseDateRangeBoundsJson('[]')).toBeNull()
    expect(readDateRangeBoundsState('let defaultValue = $state({"to":"2026-09-30"})')).toBe(
      '{"to":"2026-09-30"}',
    )
    expect(readDateRangeBoundsState('let defaultValue = $state({})')).toBeNull()
  })

  it('compiles the generated snippet', { timeout: 30000 }, async () => {
    const component = await createSnippetComponent(
      buildDateRangeSnippet({ ...base, slider: staged('yes', true), min: staged('2026-09-01', true), max: staged('2026-09-30', true) }),
      {},
    )
    expect(typeof component).toBe('function')
    const eyesOff = await createSnippetComponent(buildDateRangeSnippet(base), {})
    expect(typeof eyesOff).toBe('function')
    const oneSide = await createSnippetComponent(
      buildDateRangeSnippet({ ...base, from: staged('2026-09-01', true) }),
      {},
    )
    expect(typeof oneSide).toBe('function')
  })
})
