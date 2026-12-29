<script module lang="ts">
  import { TEXT_INPUT_RATIOS } from './text-input-metrics'

  // The standalone clear cross renders only its box and trimmed button glyph,
  // both riding the shared field's clear metrics.
  export const CLEAR_BUTTON_RATIOS = {
    clearButton: TEXT_INPUT_RATIOS.clearButton,
    clearBox: TEXT_INPUT_RATIOS.clearBox,
  }
  export type ClearButtonRatios = typeof CLEAR_BUTTON_RATIOS
  export type ClearButtonRatioOverrides = Partial<ClearButtonRatios>
</script>

<script lang="ts">
  import Button from './Button.svelte'
  import CloseIcon from '../icons/CloseIcon.svelte'
  import { getI18nContext } from '../i18n/store.svelte.js'
  import type { SizeInput } from '../size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  interface Props {
    // Accessible name; defaults to the shared "Clear" label.
    ariaLabel?: string
    // The field size whose clear cross this button matches.
    size?: SizeInput
    // Partial override of the clear cross's box and button ratios.
    ratios?: ClearButtonRatioOverrides
    disabled?: boolean
    tooltip?: string
    onClick: () => void
  }

  let { ariaLabel, size = 'md', ratios, disabled = false, tooltip, onClick }: Props = $props()

  const i18n = getI18nContext()
  const resolvedLabel = $derived(ariaLabel ?? i18n.t('common.clear'))
  // The standalone cross rides the same metric set as a clearable field's, so
  // its glyph and box stay in lockstep with `TextInput`/`TagInput`/`TextArea`.
  const resolvedRatios = $derived({ ...CLEAR_BUTTON_RATIOS, ...ratios })
  const clearMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const clearStyle = $derived(sizeVarStyle('clear', { box: clearMetrics.clearBox }))
</script>

<span class="inline-flex shrink-0" style={clearStyle}>
  <Button
    variant="ghost"
    size={clearMetrics.clearButton}
    ariaLabel={resolvedLabel}
    className="size-[var(--clear-box)] shrink-0"
    {disabled}
    {tooltip}
    {onClick}>
    {#snippet icon()}<CloseIcon />{/snippet}
  </Button>
</span>
