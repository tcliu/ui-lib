// Show-code source for the Slider demo section. Pure string building over the
// playground form state: values are seeded as script-local state so dragging
// any thumb updates the readout in the reproduced snippet.
import {
  boolAttrLine,
  escapeAttr,
  sizeAttrLine,
  textAttrLine,
  type TriState,
} from '#showcase/playground/snippet-build.js'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { SliderRatioOverrides } from '#lib/components/Slider.svelte'

export interface SliderSnippetState {
  min: Staged<string>
  max: Staged<string>
  step: Staged<string>
  values: Staged<number[]>
  snapBase: Staged<string>
  size: Staged<string>
  ratios: Staged<SliderRatioOverrides>
  disabled: Staged<TriState>
  readonly: Staged<TriState>
  ariaLabel: Staged<string>
  className: Staged<string>
}

// Validate unknown data into ordered thumb values. Returns null for anything
// but a non-empty array of finite numbers, so the JSON dialog and snippet
// parse-back never apply an empty or half-typed list.
export function parseSliderValuesValue(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null
  }
  const out: number[] = []
  for (const entry of value) {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) {
      return null
    }
    out.push(entry)
  }
  return out
}

export function parseSliderValuesJson(text: string): number[] | null {
  try {
    return parseSliderValuesValue(JSON.parse(text))
  } catch {
    return null
  }
}

function asNumber(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function numberValue(pair: Staged<string>, fallback: number): number {
  if (!pair.on) {
    return fallback
  }
  return asNumber(pair.value) ?? fallback
}

function numberAttrLine(name: string, pair: Staged<string>, fallback: number, indent = '  '): string[] {
  return [`${indent}${name}={${numberValue(pair, fallback)}}`]
}

export function buildSliderSnippet({
  min,
  max,
  step,
  values,
  snapBase,
  size,
  ratios,
  disabled,
  readonly,
  ariaLabel,
  className,
}: SliderSnippetState): string {
  const stepValue = numberValue(step, 1)
  const hasValues = values.on && values.value.length > 0
  const seed = hasValues ? ['<script>', `  let values = $state(${JSON.stringify(values.value)})`, '</script>'] : []
  const modeProps = hasValues ? ['    values={values}', '    onValuesChange={next => (values = next)}'] : []
  const readout = hasValues ? ['  <p class="text-sm text-slate-400">values: {values.join(\', \')}</p>'] : []
  const lines = [
    ...seed,
    '<div class="flex w-64 max-w-full flex-col gap-2">',
    '  <Slider',
    ...(ariaLabel.on && ariaLabel.value
      ? [`    ariaLabel="${escapeAttr(ariaLabel.value)}"`]
      : ['    ariaLabel={sliderLabel}']),
    ...numberAttrLine('min', min, 0, '    '),
    ...numberAttrLine('max', max, 100, '    '),
    ...(stepValue !== 1 ? [`    step={${stepValue}}`] : []),
    ...(snapBase.on && asNumber(snapBase.value) !== null ? [`    snapBase={${asNumber(snapBase.value)}}`] : []),
    ...sizeAttrLine(size, '    '),
    ...modeProps,
    ...ratiosAttrLine(ratios, '    '),
    ...boolAttrLine('disabled', disabled, 'no', '    '),
    ...boolAttrLine('readonly', readonly, 'no', '    '),
    ...textAttrLine('className', className, '    '),
    '  />',
    ...readout,
    '</div>',
  ]
  return lines.join('\n')
}
