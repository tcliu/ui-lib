// Show-code source for the NumberRange demo section. Pure string building over
// the playground form state: an applied from/to end is seeded as script-local
// state so the snippet is self-contained and tracks live slider/field edits,
// while an eye-off end omits its seed, bind, and readout; the remaining props
// gate once through the shared attribute-line helpers.
import {
  boolAttrLine,
  escapeAttr,
  sizeAttrLine,
  textAttrLine,
  type TriState,
} from '#showcase/playground/snippet-build.js'
import { extractScriptConst } from '#showcase/playground/snippet-attributes.js'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import type { Staged } from '#showcase/playground/staged.js'
import type {
  NumberRangeBounds,
  NumberRangeRatioOverrides,
} from '#lib/components/NumberRange.svelte'

export interface NumberRangeSnippetState {
  from: Staged<string>
  to: Staged<string>
  min: Staged<string>
  max: Staged<string>
  step: Staged<string>
  slider: Staged<TriState>
  disabled: Staged<TriState>
  readonly: Staged<TriState>
  clearable: Staged<TriState>
  clearLabel: Staged<string>
  defaultValue: Staged<NumberRangeBounds>
  ariaLabel: Staged<string>
  size: Staged<string>
  ratios: Staged<NumberRangeRatioOverrides>
}

// Validate unknown data into a range-bounds object for the clear baseline.
// Returns null for anything but a plain object whose optional from/to entries
// are finite numbers, so the dialog and parse-back apply only well-shaped data.
export function parseRangeBoundsValue(value: unknown): NumberRangeBounds | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const bounds: NumberRangeBounds = {}
  for (const [key, entry] of Object.entries(value)) {
    if (key !== 'from' && key !== 'to') {
      return null
    }
    if (entry === undefined) {
      continue
    }
    if (typeof entry !== 'number' || !Number.isFinite(entry)) {
      return null
    }
    bounds[key] = entry
  }
  return bounds
}

export function parseRangeBoundsJson(text: string): NumberRangeBounds | null {
  try {
    return parseRangeBoundsValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Read a seeded `let defaultValue = $state({...})` declaration back for the
// Show-code write-back; an empty or absent baseline leaves the row alone.
export function readRangeBoundsState(declarations: string): string | null {
  const parsed = parseRangeBoundsValue(extractScriptConst(declarations, 'defaultValue', '{'))
  return parsed && Object.keys(parsed).length > 0 ? JSON.stringify(parsed) : null
}

function asNumber(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function numberLine(name: string, pair: Staged<string>, omit?: string): string[] {
  if (!pair.on) {
    return []
  }
  if (omit !== undefined && pair.value === omit) {
    return []
  }
  const parsed = asNumber(pair.value)
  return parsed === null ? [] : [`  ${name}={${parsed}}`]
}

function scriptSeed(pair: Staged<string>): string {
  if (!pair.on) {
    return 'undefined'
  }
  const parsed = asNumber(pair.value)
  return parsed === null ? 'undefined' : String(parsed)
}

export function buildNumberRangeSnippet({
  from,
  to,
  min,
  max,
  step,
  slider,
  disabled,
  readonly,
  clearable,
  clearLabel,
  defaultValue,
  ariaLabel,
  size,
  ratios,
}: NumberRangeSnippetState): string {
  const fromSeed = from.on ? scriptSeed(from) : null
  const toSeed = to.on ? scriptSeed(to) : null
  const defaultBounds =
    defaultValue.on && Object.keys(defaultValue.value).length > 0
      ? JSON.stringify(defaultValue.value)
      : null
  const scriptLines = [
    ...(fromSeed !== null ? [`  let from = $state(${fromSeed})`] : []),
    ...(toSeed !== null ? [`  let to = $state(${toSeed})`] : []),
    ...(defaultBounds ? [`  let defaultValue = $state(${defaultBounds})`] : []),
  ]
  const readoutParts = [
    ...(from.on ? [`from: {from ?? '—'}`] : []),
    ...(to.on ? [`to: {to ?? '—'}`] : []),
  ]
  const lines = [
    ...(scriptLines.length > 0 ? ['<script>', ...scriptLines, '</script>'] : []),
    '<NumberRange',
    ...(from.on ? ['  bind:from={from}'] : []),
    ...(to.on ? ['  bind:to={to}'] : []),
    ...(ariaLabel.on && ariaLabel.value
      ? [`  ariaLabel="${escapeAttr(ariaLabel.value)}"`]
      : ['  ariaLabel={rangeLabel}']),
    ...boolAttrLine('clearable', clearable, 'no'),
    ...textAttrLine('clearLabel', clearLabel),
    ...(defaultBounds ? ['  defaultValue={defaultValue}'] : []),
    ...numberLine('min', min),
    ...numberLine('max', max),
    ...numberLine('step', step, '1'),
    ...boolAttrLine('slider', slider, 'yes'),
    ...boolAttrLine('disabled', disabled, 'no'),
    ...boolAttrLine('readonly', readonly, 'no'),
    ...sizeAttrLine(size),
    ...ratiosAttrLine(ratios),
    '/>',
    ...(readoutParts.length > 0
      ? [`<span class="text-sm text-slate-400">${readoutParts.join(' · ')}</span>`]
      : []),
  ]
  return lines.join('\n')
}
