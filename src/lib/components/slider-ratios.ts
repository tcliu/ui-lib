// Shared visual ratios for the standalone Slider and the numeric controls
// that compose it: the thin bar inside the track, the round thumb, and the
// value tooltip box. The track area hugs the thumb so there is no vertical
// slack above it; it derives from the thumb rather than sitting beside it as a
// second height knob, so resizing the thumb carries the track box and travel
// with it. The tooltip line derives from its font (4/3 leading), and its box
// reproduces the shared md tooltip (12px font, 16px line, 8/4px padding, 4px
// radius) with a 6px gap above the control. Keeping one set makes every slider
// render the same style at every size.
export const SLIDER_RATIOS = {
  trackHeight: 0.25,
  thumb: 0.875,
  tooltipGap: 0.375,
  tooltipFont: 0.75,
  tooltipPadX: 0.5,
  tooltipPadY: 0.25,
  tooltipRadius: 0.25,
}

const TOOLTIP_LEADING = 4 / 3

// Gap under a composed field row (0.64px at md) with the root hugging the thumb.
export const SLIDER_GAP_RATIO = 0.04

export type SliderRatios = typeof SLIDER_RATIOS
export type SliderRatioOverrides = Partial<SliderRatios>

export function resolveSliderRatios(ratios?: SliderRatioOverrides) {
  const base = { ...SLIDER_RATIOS, ...ratios }
  return {
    ...base,
    trackArea: base.thumb,
    tooltipLine: base.tooltipFont * TOOLTIP_LEADING,
  }
}

// Shared slider chrome classes: the track bar, the active fill, and the round
// thumb. Each control supplies its own `--*` metrics for the variable sizes so
// the static surface stays byte-identical.
export const SLIDER_TRACK_CHROME =
  'pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-slate-700'

export const SLIDER_FILL_CHROME =
  'pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full bg-cyan-500'

export const SLIDER_THUMB_CHROME =
  'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-950 bg-cyan-400 shadow outline-none'
