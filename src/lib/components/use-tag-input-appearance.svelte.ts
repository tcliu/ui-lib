import { CHIP_COLORS, chipVariantClass } from '#lib/chip-variants.js'
import { getI18nContext } from '#lib/i18n/store.svelte.js'
import type { SizeInput } from '#lib/size-scale.js'
import { dimensionMetrics, sizeVarStyle } from './size-metrics'
import { resolveClearMetrics, withLine } from './text-input-metrics'
import { hashTag, tagsEqual } from './tag-input-core'
import { TAG_INPUT_RATIOS, type TagInputRatioOverrides } from './tag-input-ratios'

export interface TagInputAppearanceOptions {
  size: () => SizeInput
  ratios: () => TagInputRatioOverrides | undefined
  chipClass: () => string | ((tag: string) => string) | undefined
  palette: () => readonly string[] | undefined
  chipStyle: () => ((tag: string) => string | undefined) | undefined
  clearable: () => boolean
  clearPlacement: () => string | undefined
  defaultValue: () => string[] | undefined
  value: () => string[]
  disabled: () => boolean
  fullWidth: () => boolean
  clearLabel: () => string | undefined
  ariaLabel: () => string | undefined
  placeholder: () => string | undefined
}

// TagInput's derived presentation: metrics/CSS variables, chip colour + style,
// clear slot geometry, and resolved labels. No state mutation lives here.
export function useTagInputAppearance(options: TagInputAppearanceOptions) {
  const i18n = getI18nContext()
  const DEFAULT_TAG_COLORS = CHIP_COLORS.map(color => chipVariantClass(color, 'soft'))
  const CHIP_FRAME = 'rounded-full border'

  function resolveChipClass(tag: string): string {
    const chipClass = options.chipClass()
    if (typeof chipClass === 'function') {
      return chipClass(tag)
    }
    if (chipClass) {
      return chipClass
    }
    const palette = options.palette()
    if (palette && palette.length > 0) {
      return `${CHIP_FRAME} ${palette[hashTag(tag) % palette.length]}`
    }
    return DEFAULT_TAG_COLORS[hashTag(tag) % DEFAULT_TAG_COLORS.length]!
  }

  // Every metric is a fixed ratio of the size dimension. The field box itself
  // uses TextInput's shared radius/paddings/width; these `--tag-*` vars cover
  // the field box, chips, and the suggestion panel. The row's line box follows
  // the font, so one font retune carries its height.
  const resolvedRatios = $derived({ ...TAG_INPUT_RATIOS, ...options.ratios() })
  const metrics = $derived(
    dimensionMetrics(
      options.size(),
      withLine({
        font: resolvedRatios.font,
        padX: resolvedRatios.padX,
        padY: resolvedRatios.padY,
        gap: resolvedRatios.gap,
        inputWidth: resolvedRatios.inputWidth,
        inputMinW: resolvedRatios.inputMinW,
        radius: resolvedRatios.radius,
        optionGap: resolvedRatios.optionGap,
        optionRadius: resolvedRatios.optionRadius,
        removePad: resolvedRatios.removePad,
        dot: resolvedRatios.dot,
        panelPad: resolvedRatios.panelPad,
        panelGap: resolvedRatios.panelGap,
      }),
    ),
  )
  const style = $derived(sizeVarStyle('tag', metrics))

  // A disabled field offers no clear action, and while `value` matches
  // `defaultValue` (empty when unset) there is nothing to clear, so the cross
  // hides.
  const showClear = $derived(
    options.clearable() &&
      !tagsEqual(options.value() ?? [], options.defaultValue() ?? []) &&
      !options.disabled(),
  )
  const resolvedClearLabel = $derived(options.clearLabel() ?? i18n.t('common.clear'))
  const resolvedAriaLabel = $derived(options.ariaLabel() || i18n.t('tagInput.suggestions'))
  const resolvedPlaceholder = $derived(options.value().length > 0 ? '' : (options.placeholder() ?? ''))
  const placement = $derived(options.clearPlacement() === 'auto' ? 'inside' : options.clearPlacement())
  const insideField = $derived(options.clearable() && placement === 'inside')
  const outsideField = $derived(options.clearable() && placement === 'outside')
  const clearInside = $derived(showClear && insideField)

  // Inside-clear metrics: the cross rides `TextInput`'s clearable design — a
  // trimmed button box inside the shared clear slot — the inset matches the
  // box's horizontal padding, and the gutter reserves room for the cross, so
  // chips never run under the overlay. The gutter is reserved whenever the
  // inside clear is configured, not only while tags show the button, so the
  // content keeps the same width filled and at default.
  const clearMetrics = $derived(resolveClearMetrics(options.size(), resolvedRatios.padX, resolvedRatios))
  const clearStyle = $derived(sizeVarStyle('clear', clearMetrics))
  // The first tag row's box is the shared line height. Anchoring the clear slot
  // to this height (not the box's own) keeps it on the first row however many
  // the tags span, and centering the button inside it reproduces the single-row
  // placement at any row count.
  const clearRowHeight = 'var(--tag-line)'
  // The outside row resolves the same first-row slot from the tag and clear
  // vars, so its cross sits at the identical height as the inside one.
  const outsideRowStyle = $derived(
    [
      `gap:${metrics.gap}px`,
      style,
      clearStyle,
      !options.fullWidth() ? `width:${metrics.inputWidth}px;max-width:100%` : '',
    ]
      .filter(Boolean)
      .join(';'),
  )
  const boxStyle = $derived(
    [
      style,
      insideField ? clearStyle : '',
      insideField ? 'padding-right:var(--clear-gutter)' : '',
      !outsideField && !options.fullWidth() ? `width:${metrics.inputWidth}px;max-width:100%` : '',
    ]
      .filter(Boolean)
      .join(';'),
  )

  // The built-in chip fills the tag line box exactly through CSS alone: its
  // border-box height is the tag line, with no vertical padding and a centered
  // line box, so any border width fits without parsing caller classes. The
  // caller's `chipStyle` comes last, so it wins any declaration it sets.
  const chipFit = 'box-sizing:border-box;height:var(--tag-line)'
  const chipLine = 'var(--tag-line)'
  const chipPadY = '0px'

  function chipInlineStyle(tag: string): string {
    const custom = options.chipStyle()?.(tag) ?? ''
    return [`${chipFit};--chip-line:${chipLine};--chip-pad-y:${chipPadY}`, custom]
      .filter(Boolean)
      .join(';')
  }

  return {
    get style() {
      return style
    },
    get panelGap() {
      return metrics.panelGap
    },
    get boxStyle() {
      return boxStyle
    },
    get outsideRowStyle() {
      return outsideRowStyle
    },
    get clearMetrics() {
      return clearMetrics
    },
    get clearRowHeight() {
      return clearRowHeight
    },
    get showClear() {
      return showClear
    },
    get resolvedClearLabel() {
      return resolvedClearLabel
    },
    get resolvedAriaLabel() {
      return resolvedAriaLabel
    },
    get resolvedPlaceholder() {
      return resolvedPlaceholder
    },
    get insideField() {
      return insideField
    },
    get outsideField() {
      return outsideField
    },
    get clearInside() {
      return clearInside
    },
    resolveChipClass,
    chipInlineStyle,
  }
}
