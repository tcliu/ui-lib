// Shared hint-box chrome and metric declarations for `Tooltip` and `Slider`.
// Both components render a portalled/positioned hint span; keeping the static
// utilities and `--tip-*` readers in one module prevents the two surfaces from
// drifting.
export const TOOLTIP_CHROME =
  'pointer-events-none fixed z-40 whitespace-nowrap border border-slate-700 bg-slate-900 text-slate-200 shadow-lg transition-opacity duration-150 motion-reduce:transition-none'

export const TOOLTIP_BOX_STYLE =
  'font-size:var(--tip-font,0.75rem);line-height:var(--tip-line,1rem);padding:var(--tip-pad-y,0.25rem) var(--tip-pad-x,0.5rem);border-radius:var(--tip-radius,0.25rem);'
