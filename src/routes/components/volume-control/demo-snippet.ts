// Show-code source for the VolumeControl demo section. Pure string building
// over the playground form state: the section regenerates the editor text from
// this, so the editor always shows the markup behind the demo above.

import {
  boolAttrLine,
  escapeAttr,
  sizeAttrLine,
  textAttrLine,
  type TriState,
} from '#showcase/playground/snippet-build.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { VolumeControlRatioOverrides } from '#lib/components/VolumeControl.svelte'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'

export interface VolumeControlSnippetState {
  value: Staged<string>
  ariaLabel: Staged<string>
  step: Staged<string>
  size: Staged<string>
  ratios: Staged<VolumeControlRatioOverrides>
  disabled: Staged<TriState>
  muteLabel: Staged<string>
  unmuteLabel: Staged<string>
  className: Staged<string>
}

export function parseVolumeValue(value: string): number {
  const trimmed = value.trim()
  const parsed = Number(trimmed)
  return trimmed !== '' && Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0.6
}

function asNumber(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') {
    return null
  }
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function numberAttrLine(name: string, pair: Staged<string>, fallback: number, indent = '  '): string[] {
  const value = pair.on ? (asNumber(pair.value) ?? fallback) : fallback
  return value === fallback ? [] : [`${indent}${name}={${value}}`]
}

export function buildVolumeControlSnippet({
  value,
  ariaLabel,
  step,
  size,
  ratios,
  disabled,
  muteLabel,
  unmuteLabel,
  className,
}: VolumeControlSnippetState): string {
  const ariaLabelAttr =
    ariaLabel.on && ariaLabel.value ? `ariaLabel="${escapeAttr(ariaLabel.value)}"` : 'ariaLabel={volumeLabel}'
  const lines = [
    '<script>',
    `  let value = $state(${value.on ? parseVolumeValue(value.value) : 0.6})`,
    '</script>',
    '<div class="flex w-64 max-w-full flex-col gap-2 pt-8">',
    `  <VolumeControl value={value} onValueChange={next => (value = next)} ${ariaLabelAttr}`,
    ...numberAttrLine('step', step, 0.01, '    '),
    ...sizeAttrLine(size, '    '),
    ...ratiosAttrLine(ratios, '    '),
    ...boolAttrLine('disabled', disabled, 'no', '    '),
    ...textAttrLine('muteLabel', muteLabel, '    '),
    ...textAttrLine('unmuteLabel', unmuteLabel, '    '),
    ...textAttrLine('className', className, '    '),
    '  />',
    '  <p class="text-sm text-slate-400">value: {value}</p>',
    '</div>',
  ]
  return lines.join('\n')
}
