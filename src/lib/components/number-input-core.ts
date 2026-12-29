// Pure window math behind single-value numeric sliders (`NumberInput`). The
// shared implementation lives in `slider-window.ts`, so date sliders reuse the
// same freeze, growth, and one-sided anchors with day tuning.

export { stepUnit, openWindow, sliderWindowFor, grownWindow } from './slider-window'
export type { SliderWindow, SliderDomain } from './slider-window'
