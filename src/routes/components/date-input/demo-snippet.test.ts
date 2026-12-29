import { describe, expect, it } from 'vitest'
import { DEFAULT_DATE_FORMAT } from '#lib/components/date-input-core.js'
import { createSnippetComponent } from '#showcase/playground/snippet-playground.js'
import type { TriState } from '#showcase/playground/snippet-build.js'
import { staged } from '#showcase/playground/staged.js'
import { buildDateInputSnippet } from './demo-snippet'

const base = {
  value: staged(''),
  min: staged(''),
  max: staged(''),
  slider: staged('' as TriState),
  time: staged('' as TriState),
  format: staged(''),
  placeholder: staged(''),
  ariaLabel: staged(''),
  inputClass: staged(''),
  className: staged(''),
  closeOnSelect: staged('' as TriState),
  clearable: staged('' as TriState),
  clearLabel: staged(''),
  clearPlacement: staged(''),
  defaultValue: staged(''),
  variant: staged(''),
  hideOutline: staged('' as TriState),
  fullWidth: staged('' as TriState),
  size: staged(''),
  ratios: staged({}),
}

describe('buildDateInputSnippet', () => {
  it('emits content-only markup with a seeded value', () => {
    const source = buildDateInputSnippet(base)
    expect(source).not.toContain('<Resizable')
    expect(source).not.toContain('stageWidth')
    expect(source).toContain('let value = $state("")')
    expect(source).toContain('value={value}')
    expect(source).toContain('onChange={next => (value = next)}')
    expect(source).not.toContain('size=')
    expect(source).not.toContain('ratios=')
    expect(source).not.toContain('format=')
    expect(source).not.toContain('ariaLabel=')
    expect(source).not.toContain('slider')
    expect(source).not.toContain('min=')
    expect(source).not.toContain('max=')
  })

  it('emits value, class hooks, and time/format flags', () => {
    const source = buildDateInputSnippet({
      ...base,
      value: staged('2026-09-19'),
      inputClass: staged('border-cyan-500', true),
      className: staged('w-48', true),
      time: staged('yes', true),
      slider: staged('yes', true),
      min: staged('2026-09-01', true),
      max: staged('2026-09-30', true),
      format: staged('D MMM', true),
      placeholder: staged('Pick a day', true),
      ariaLabel: staged('Birthday', true),
    })
    expect(source).toContain('let value = $state("2026-09-19")')
    expect(source).toContain('  time\n')
    expect(source).toContain('  slider\n')
    expect(source).toContain(' min="2026-09-01"')
    expect(source).toContain(' max="2026-09-30"')
    expect(source).toContain(' format="D MMM"')
    expect(source).toContain(' placeholder="Pick a day"')
    expect(source).toContain(' ariaLabel="Birthday"')
    expect(source).toContain(' inputClass="border-cyan-500"')
    expect(source).toContain(' className="w-48"')
  })

  it('emits non-default size and ratios and omits defaults', () => {
    expect(buildDateInputSnippet({ ...base, size: staged('lg', true) })).toContain(' size="lg"')
    expect(buildDateInputSnippet({ ...base, size: staged('md', true) })).not.toContain('size=')
    expect(buildDateInputSnippet({ ...base, ratios: staged({ padX: 0.75 }, true) })).toContain(
      'ratios={{"padX":0.75}}',
    )
    expect(buildDateInputSnippet({ ...base, format: staged(DEFAULT_DATE_FORMAT, true) })).not.toContain('format=')
  })

  it('emits variant and boolean flags only while applied', () => {
    const source = buildDateInputSnippet({
      ...base,
      variant: staged('embedded', true),
      hideOutline: staged('yes', true),
      fullWidth: staged('yes', true),
      closeOnSelect: staged('no', true),
    })
    expect(source).toContain('  variant="embedded"')
    expect(source).toContain('  hideOutline\n')
    expect(source).toContain('  fullWidth\n')
    expect(source).toContain('  closeOnSelect={false}')
    const off = buildDateInputSnippet({ ...base, hideOutline: staged('no', true), fullWidth: staged('no', true) })
    expect(off).not.toContain('hideOutline')
    expect(off).not.toContain('fullWidth')
  })

  it('emits clear props while applied', () => {
    const source = buildDateInputSnippet({
      ...base,
      clearable: staged('yes', true),
      clearLabel: staged('Reset date', true),
      clearPlacement: staged('inside', true),
      defaultValue: staged('2026-09-01', true),
    })
    expect(source).toContain('  clearable\n')
    expect(source).toContain(' clearLabel="Reset date"')
    expect(source).toContain(' clearPlacement="inside"')
    expect(source).toContain(' defaultValue="2026-09-01"')
    const off = buildDateInputSnippet({
      ...base,
      clearable: staged('no', true),
      clearPlacement: staged('auto', true),
    })
    expect(off).not.toContain('clearable')
    expect(off).not.toContain('clearPlacement')
  })

  it('compiles the generated snippet', { timeout: 30000 }, async () => {
    const component = await createSnippetComponent(
      buildDateInputSnippet({ ...base, variant: staged('embedded', true), hideOutline: staged('yes', true) }),
      {},
    )
    expect(typeof component).toBe('function')
  })
})
