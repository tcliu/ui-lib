// Show-code source for the DateInput demo section. Pure string building over
// the playground form state: the value is seeded as script-local state, so the
// snippet is self-contained and its text tracks Value edits.
import { DEFAULT_DATE_FORMAT } from '#lib/components/date-input-core.js'
import { boolAttrLine, enumAttrLine, escapeAttr, textAttrLine, type TriState } from '#showcase/playground/snippet-build.js'
import { sizeAttributeFragment } from '#showcase/playground/size-input.js'
import type { Staged } from '#showcase/playground/staged.js'
import { ratiosAttributeFragment } from '#showcase/playground/text-input-ratios.js'
import type { PickerRatioOverrides } from '#lib/components/date-input-metrics.js'

export interface DateInputSnippetState {
  value: Staged<string>
  min: Staged<string>
  max: Staged<string>
  slider: Staged<TriState>
  time: Staged<TriState>
  format: Staged<string>
  placeholder: Staged<string>
  ariaLabel: Staged<string>
  inputClass: Staged<string>
  className: Staged<string>
  closeOnSelect: Staged<TriState>
  clearable: Staged<TriState>
  clearLabel: Staged<string>
  clearPlacement: Staged<string>
  defaultValue: Staged<string>
  variant: Staged<string>
  hideOutline: Staged<TriState>
  fullWidth: Staged<TriState>
  size: Staged<string>
  ratios: Staged<PickerRatioOverrides>
}

export function buildDateInputSnippet({
  value,
  min,
  max,
  slider,
  time,
  format,
  placeholder,
  ariaLabel,
  inputClass,
  className,
  closeOnSelect,
  clearable,
  clearLabel,
  clearPlacement,
  defaultValue,
  variant,
  hideOutline,
  fullWidth,
  size,
  ratios,
}: DateInputSnippetState): string {
  const indent = '  '
  const formatAttr =
    format.on && format.value && format.value !== DEFAULT_DATE_FORMAT
      ? ` format="${escapeAttr(format.value)}"`
      : ''
  const sizeAttr = size.on && size.value && size.value !== 'md' ? sizeAttributeFragment(size.value) : ''
  const placeholderAttr = textAttrLine('placeholder', placeholder, '')
    .map(attr => ` ${attr}`)
    .join('')
  const ariaLabelAttr = textAttrLine('ariaLabel', ariaLabel, '')
    .map(attr => ` ${attr}`)
    .join('')
  const classAttrs = [...textAttrLine('inputClass', inputClass, ''), ...textAttrLine('className', className, '')]
    .map(attr => ` ${attr}`)
    .join('')
  const ratiosAttr = ratiosAttributeFragment(ratios)
  const flags = [
    ...boolAttrLine('slider', slider, '', ''),
    ...boolAttrLine('time', time, '', ''),
    ...textAttrLine('min', min, ''),
    ...textAttrLine('max', max, ''),
    ...boolAttrLine('closeOnSelect', closeOnSelect, '', ''),
    ...boolAttrLine('clearable', clearable, 'no', ''),
    ...textAttrLine('clearLabel', clearLabel, ''),
    ...enumAttrLine('clearPlacement', clearPlacement, 'auto', ''),
    ...textAttrLine('defaultValue', defaultValue, ''),
    ...boolAttrLine('hideOutline', hideOutline, 'no', ''),
    ...boolAttrLine('fullWidth', fullWidth, 'no', ''),
    ...enumAttrLine('variant', variant, 'bordered', ''),
  ].map(line => `${indent}${line}`)
  const lines = [
    '<script>',
    `${indent}let value = $state(${JSON.stringify(value.value)})`,
    '</script>',
    '<DateInput',
    ...flags,
    `${indent}value={value}`,
    `${indent}onChange={next => (value = next)}${formatAttr}${sizeAttr}${placeholderAttr}${ariaLabelAttr}${classAttrs}${ratiosAttr} />`,
    `<span class="text-sm text-slate-400">value: {value || '—'}</span>`,
  ]
  return lines.join('\n')
}
