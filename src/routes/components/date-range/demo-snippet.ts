// Show-code source for the DateRange demo section. Pure string building over
// the playground form state: from/to are seeded as script-local state so the
// snippet is self-contained and its text tracks Value edits.
import { DEFAULT_DATE_FORMAT } from '#lib/components/date-input-core.js'
import { boolAttrLine, enumAttrLine, escapeAttr, textAttrLine, type TriState } from '#showcase/playground/snippet-build.js'
import { extractScriptConst } from '#showcase/playground/snippet-attributes.js'
import { sizeAttributeFragment } from '#showcase/playground/size-input.js'
import type { Staged } from '#showcase/playground/staged.js'
import { ratiosAttributeFragment } from '#showcase/playground/text-input-ratios.js'
import type { DateRangeRatioOverrides } from '#lib/components/date-input-metrics.js'
import type { DateRangeBounds } from '#lib/components/DateRange.svelte'

export interface DateRangeSnippetState {
  from: Staged<string>
  to: Staged<string>
  min: Staged<string>
  max: Staged<string>
  slider: Staged<TriState>
  step: Staged<string>
  time: Staged<TriState>
  format: Staged<string>
  closeOnSelect: Staged<TriState>
  highlightRange: Staged<TriState>
  clearable: Staged<TriState>
  clearLabel: Staged<string>
  defaultValue: Staged<DateRangeBounds>
  variant: Staged<string>
  hideOutline: Staged<TriState>
  fullWidth: Staged<TriState>
  inputClass: Staged<string>
  className: Staged<string>
  size: Staged<string>
  ratios: Staged<DateRangeRatioOverrides>
}

// Validate unknown data into a date-range bounds object for the clear
// baseline. Returns null for anything but a plain object whose optional
// from/to entries are strings, so the dialog and parse-back apply only
// well-shaped data.
export function parseDateRangeBoundsValue(value: unknown): DateRangeBounds | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const bounds: DateRangeBounds = {}
  for (const [key, entry] of Object.entries(value)) {
    if (key !== 'from' && key !== 'to') {
      return null
    }
    if (entry === undefined) {
      continue
    }
    if (typeof entry !== 'string') {
      return null
    }
    bounds[key] = entry
  }
  return bounds
}

export function parseDateRangeBoundsJson(text: string): DateRangeBounds | null {
  try {
    return parseDateRangeBoundsValue(JSON.parse(text))
  } catch {
    return null
  }
}

// Read a seeded `let defaultValue = $state({...})` declaration back for the
// Show-code write-back; an empty or absent baseline leaves the row alone.
export function readDateRangeBoundsState(declarations: string): string | null {
  const parsed = parseDateRangeBoundsValue(extractScriptConst(declarations, 'defaultValue', '{'))
  return parsed && Object.keys(parsed).length > 0 ? JSON.stringify(parsed) : null
}

function numberAttr(name: string, pair: Staged<string>): string[] {
  if (!pair.on || pair.value.trim() === '') {
    return []
  }
  const parsed = Number(pair.value)
  return Number.isFinite(parsed) && parsed > 0 ? [`${name}={${parsed}}`] : []
}

export function buildDateRangeSnippet({
  from,
  to,
  min,
  max,
  slider,
  step,
  time,
  format,
  closeOnSelect,
  highlightRange,
  clearable,
  clearLabel,
  defaultValue,
  variant,
  hideOutline,
  fullWidth,
  inputClass,
  className,
  size,
  ratios,
}: DateRangeSnippetState): string {
  const indent = '  '
  const formatAttr =
    format.on && format.value && format.value !== DEFAULT_DATE_FORMAT
      ? ` format="${escapeAttr(format.value)}"`
      : ''
  const sizeAttr = size.on && size.value && size.value !== 'md' ? sizeAttributeFragment(size.value) : ''
  const ratiosAttr = ratiosAttributeFragment(ratios)
  const classAttrs = [...textAttrLine('inputClass', inputClass, ''), ...textAttrLine('className', className, '')]
    .map(attr => ` ${attr}`)
    .join('')
  const flags = [
    ...boolAttrLine('slider', slider, '', ''),
    ...numberAttr('step', step),
    ...boolAttrLine('time', time, '', ''),
    ...textAttrLine('min', min, ''),
    ...textAttrLine('max', max, ''),
    ...boolAttrLine('closeOnSelect', closeOnSelect, '', ''),
    ...boolAttrLine('highlightRange', highlightRange, '', ''),
    ...boolAttrLine('clearable', clearable, 'no', ''),
    ...textAttrLine('clearLabel', clearLabel, ''),
    ...boolAttrLine('hideOutline', hideOutline, 'no', ''),
    ...boolAttrLine('fullWidth', fullWidth, 'no', ''),
    ...enumAttrLine('variant', variant, 'bordered', ''),
  ].map(line => `${indent}${line}`)
  const defaultBounds =
    defaultValue.on && Object.keys(defaultValue.value).length > 0
      ? JSON.stringify(defaultValue.value)
      : null
  const scriptLines = [
    ...(from.on ? [`${indent}let from = $state(${JSON.stringify(from.value)})`] : []),
    ...(to.on ? [`${indent}let to = $state(${JSON.stringify(to.value)})`] : []),
    ...(defaultBounds ? [`${indent}let defaultValue = $state(${defaultBounds})`] : []),
  ]
  const readoutParts = [
    ...(from.on ? [`from: {from || '—'}`] : []),
    ...(to.on ? [`to: {to || '—'}`] : []),
  ]
  const trailing = `${formatAttr}${sizeAttr}${classAttrs}${ratiosAttr}`
  const propLines = [
    ...flags,
    ...(defaultBounds ? [`${indent}defaultValue={defaultValue}`] : []),
    ...(from.on ? [`${indent}from={from}`] : []),
    ...(to.on ? [`${indent}to={to}`] : []),
    ...(from.on ? [`${indent}onFrom={next => (from = next ?? '')}`] : []),
    ...(to.on ? [`${indent}onTo={next => (to = next ?? '')}`] : []),
  ]
  const openLines = ['<DateRange']
  if (to.on && propLines.length > 0) {
    propLines[propLines.length - 1] += `${trailing} />`
    openLines.push(...propLines)
  } else {
    openLines.push(...propLines)
    openLines.push(trailing ? `${indent}${trailing.trimStart()} />` : `${indent}/>`)
  }
  const lines = [
    ...(scriptLines.length > 0 ? ['<script>', ...scriptLines, '</script>'] : []),
    ...openLines,
    ...(readoutParts.length > 0
      ? [`<span class="text-sm text-slate-400">${readoutParts.join(' · ')}</span>`]
      : []),
  ]
  return lines.join('\n')
}
