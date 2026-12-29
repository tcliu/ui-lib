import { FIELD_RATIOS, INPUT_PAD_X_CLASS, INPUT_RADIUS_CLASS, INPUT_TEXT_METRIC_CLASS } from './input-chrome'
import { PANEL_GAP_RATIO } from '#lib/dropdown-chrome.js'

// Numeric sizes are positions on the shared scale (`$lib/size-scale`): names
// are aliases for its steps and every metric below interpolates from the
// dimension, so nothing below is keyed on a size name.

// Every metric is a fixed ratio of the size dimension (the icon is the
// dimension itself), so each keeps a constant metric:dimension ratio across the
// range. The min-width floors every surface so an empty query cannot collapse
// the trigger. Font and both paddings are the text field's own ratios
// (`FIELD_RATIOS`) rather than tuned beside them, and the line box derives from
// the font at the trigger, so a trigger — and the option rows sharing this box —
// land on the same box height and the same text inset as `TextInput` at every
// size, and the two can never drift apart.
export const SELECT_RATIOS = {
  font: FIELD_RATIOS.font,
  padX: FIELD_RATIOS.padX,
  padY: FIELD_RATIOS.padY,
  // The box radius is the text field's own, so a select trigger and a
  // `TextInput` beside it keep the same corner at every size.
  radius: FIELD_RATIOS.radius,
  // The chevron's own right gutter (chevron → border), deliberately independent
  // of the text padding: the marker sits closer to the border than the label's
  // `padX` inset, and a padding retune leaves it where it is.
  chevronGap: 0.425,
  // The label→chevron gap. The filterable trigger renders the chevron as the
  // field's trailing adornment, so the input reserves the glyph plus this gap;
  // the button trigger uses the same ratio as its flex gap, keeping both
  // presentations on one metric.
  chevronTextGap: 0.5,
  minW: 7,
  gap: 0.375,
  icon: 1,
  // The listbox chrome: an option row's label→trailer gap and radius, and the
  // floating panel's padding and radius. Each is the original 8/6/4/8px at
  // `md`, so the panel tracks the trigger instead of staying at the default
  // step while the rows inside it scale.
  optionGap: 0.5,
  optionRadius: 0.375,
  panelPad: 0.25,
  panelRadius: 0.5,
  // Distance between the trigger and its floating panel, matching the field's
  // vertical rhythm without touching the trigger's border.
  panelGap: PANEL_GAP_RATIO,
}

export type SelectRatios = typeof SELECT_RATIOS
// A caller's override is partial: omitted keys keep the shared defaults.
export type SelectRatioOverrides = Partial<SelectRatios>

// The box metrics shared by the trigger boxes, the option rows, and the empty
// row: the shared text-field chrome (`--input-*`) plus the select's own
// minimum width (`--sel-min-w`). The values ride the element's inline style, so
// a trigger and a text field can never drift apart.
export const SELECT_BOX_UTILITIES =
  `min-w-[var(--sel-min-w)] ${INPUT_TEXT_METRIC_CLASS} ${INPUT_PAD_X_CLASS}`

// The trigger box shares the box metrics but carries an asymmetric right
// padding: the chevron sits inside its own gutter, published as
// `--sel-chevron-gap` from `SELECT_RATIOS.chevronGap`, so the marker's inset is
// tuned independently of the label's `padX` inset.
export const SELECT_TRIGGER_UTILITIES =
  `min-w-[var(--sel-min-w)] ${INPUT_TEXT_METRIC_CLASS} pl-[var(--input-pad-x)] pr-[var(--sel-chevron-gap)]`

// Default floating panel chrome; a `panelClass` override replaces it. The
// per-size min-width lives on the trigger and option rows (see
// `SELECT_BOX_UTILITIES`), because the positioner floors the panel root to the
// trigger width via inline style.
export const DEFAULT_PANEL_CLASS =
  'w-max max-w-xs max-h-[min(50vh,20rem)] overflow-y-auto rounded-[var(--sel-panel-radius,0.5rem)] border border-slate-700 bg-slate-900/95 p-[var(--sel-panel-pad,0.25rem)] shadow-2xl shadow-slate-950/60 backdrop-blur'

// One box class for both trigger variants: the border, surface, padding, and
// chevron inset are identical whether the box holds a button or the filterable
// input, so the two render the same. The filterable box is a `label` so a click
// anywhere in the padding forwards to the input natively instead of adding a
// click handler to a non-interactive element. Only how focus reaches the box
// differs: the input is focused indirectly through `:focus-within`, while the
// button carries `:focus`. Hover uses a neutral border/surface, leaving the
// cyan border as the keyboard-focus highlight.
const TRIGGER_LAYOUT =
  'inline-flex cursor-pointer items-center justify-between gap-[var(--sel-chevron-text-gap)] text-left outline-none transition motion-reduce:transition-none'
export const TRIGGER_BASE = `${TRIGGER_LAYOUT} ${INPUT_RADIUS_CLASS} border border-slate-700 bg-slate-950 text-slate-100 hover:border-slate-600 hover:bg-slate-900 focus:border-cyan-500`
// The bordered surface without its outline: the surface and text rules stay,
// while the border, its hover tint, and its focus color drop, for a trigger
// that sits inside a caller-owned row without drawing a second box.
export const TRIGGER_NO_OUTLINE = `${TRIGGER_LAYOUT} bg-slate-950 text-slate-100`
// The chrome of a trigger embedded in another surface (a toolbar, a table
// cell): the container owns the border, surface, and focus ring, so the
// trigger drops all three and leaves the text rules to its context, like the
// shared embedded text field.
export const TRIGGER_EMBEDDED = `${TRIGGER_LAYOUT} bg-transparent`
export const OPTION_BASE =
  'flex w-full cursor-pointer items-center justify-between gap-[var(--sel-option-gap,0.5rem)] rounded-[var(--sel-option-radius,0.375rem)] text-left outline-none transition-none'
export const EMPTY_BASE = 'text-slate-400'
