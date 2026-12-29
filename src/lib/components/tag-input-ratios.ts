import { INPUT_RATIOS } from './input-chrome'
import { CLEAR_RATIOS, TEXT_INPUT_RATIOS } from './text-input-metrics'
import { PANEL_GAP_RATIO } from '#lib/dropdown-chrome.js'

// Container ratios: the field's font (its line box derives from it), the
// shared TextInput radius, both paddings, and width, the tag gap, the minimum
// caret line the entry keeps before wrapping, and the clear cross, which rides
// the shared text field's clearable metrics: a trimmed button box inside the
// same clear slot, so the tag row's cross reads exactly like a `TextInput`'s
// at every size.
//
// The container takes `TextInput`'s padding outright, so an empty tag row
// lands on the same height as a same-size `TextInput` or select trigger
// (`INPUT_RATIOS.line + 2·padY`) and the chips stay inside that line box.
//
// The field box takes `TEXT_INPUT_RATIOS.width` directly at render, so it
// matches a same-size `TextInput` in width, height, radius, and padding. The
// entry takes the remaining row after the chips and keeps a caret-line floor
// (`inputMinW`) so it wraps onto a new line when none is left. `fullWidth`
// lets the field span its container and the entry fill that row.
export const TAG_INPUT_RATIOS = {
  font: INPUT_RATIOS.font,
  padX: INPUT_RATIOS.padX,
  padY: INPUT_RATIOS.padY,
  gap: 0.375,
  inputWidth: TEXT_INPUT_RATIOS.width,
  inputMinW: 0.75,
  // The container's own frame plus the suggestion row's chrome: the 6px
  // container radius, the 6px option radius, the option's 8px label→trailer
  // gap, the chip's 2px remove padding and 8px dot, and the panel's 4px
  // padding and 2.4px gap at `md`.
  radius: INPUT_RATIOS.radius,
  optionGap: 0.5,
  optionRadius: 0.375,
  removePad: 0.125,
  dot: 0.5,
  panelPad: 0.25,
  panelGap: PANEL_GAP_RATIO,
  ...CLEAR_RATIOS,
}
export type TagInputRatios = typeof TAG_INPUT_RATIOS
export type TagInputRatioOverrides = Partial<TagInputRatios>
