<script module lang="ts">
  // The gap between the speaker toggle and the slider, and the slider's width,
  // are fixed ratios of the size dimension so `md` lands on the 8px gap and a
  // 96px track and every step scales from there.
  export const VOLUME_CONTROL_RATIOS = { gap: 0.5, sliderWidth: 6 }
  export type VolumeControlRatios = typeof VOLUME_CONTROL_RATIOS
  export type VolumeControlRatioOverrides = Partial<VolumeControlRatios>
</script>

<script lang="ts">
  import Button from './Button.svelte'
  import Slider from './Slider.svelte'
  import SpeakerIcon from '../icons/SpeakerIcon.svelte'
  import { getI18nContext } from '../i18n/store.svelte.js'
  import type { SizeInput } from '../size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  interface Props {
    // Controlled normalized volume in 0–1.
    value: number
    // The slider's accessible name.
    ariaLabel: string
    // Slider step; defaults to 0.01.
    step?: number
    size?: SizeInput
    // Partial override of the speaker-to-slider gap and slider width ratios.
    ratios?: VolumeControlRatioOverrides
    disabled?: boolean
    // Accessible name and tooltip for the speaker toggle while audible.
    muteLabel?: string
    // Accessible name and tooltip for the speaker toggle while silent.
    unmuteLabel?: string
    // Formats the hovered or dragged volume for the slider tooltip; defaults
    // to a whole percentage.
    valueTooltip?: (value: number) => string
    // Extra classes appended to the control row.
    className?: string
    // Called with the clamped normalized volume on slider and mute changes.
    onValueChange?: (value: number) => void
  }

  let {
    value,
    ariaLabel,
    step = 0.01,
    size = 'md',
    ratios,
    disabled = false,
    muteLabel,
    unmuteLabel,
    valueTooltip,
    className = '',
    onValueChange,
  }: Props = $props()

  const i18n = getI18nContext()
  const resolvedRatios = $derived({ ...VOLUME_CONTROL_RATIOS, ...ratios })
  const metrics = $derived(dimensionMetrics(size, resolvedRatios))
  const rootStyle = $derived(sizeVarStyle('volume', metrics))
  const currentValue = $derived.by(() => {
    if (!Number.isFinite(value)) {
      return 0
    }
    return Math.min(1, Math.max(0, value))
  })
  const muted = $derived(currentValue === 0)
  const resolvedMuteLabel = $derived(muteLabel ?? i18n.t('volume.mute'))
  const resolvedUnmuteLabel = $derived(unmuteLabel ?? i18n.t('volume.unmute'))
  const resolvedTooltip = $derived(valueTooltip ?? ((next: number) => `${Math.round(next * 100)}%`))
  const resolvedClassName = $derived(
    ['inline-flex min-w-0 shrink-0 items-center gap-[var(--volume-gap)]', className].filter(Boolean).join(' '),
  )

  // Retains the last audible level across silence so the toggle can restore it
  // and keeps external controlled updates in step.
  let lastAudible = $state(1)

  $effect(() => {
    if (currentValue > 0) {
      lastAudible = currentValue
    }
  })

  function updateValue(next: number) {
    if (!Number.isFinite(next)) {
      return
    }
    const clamped = Math.min(1, Math.max(0, next))
    if (clamped > 0) {
      lastAudible = clamped
    }
    onValueChange?.(clamped)
  }

  function toggleMute() {
    if (disabled) {
      return
    }
    if (currentValue > 0) {
      lastAudible = currentValue
      onValueChange?.(0)
    } else {
      onValueChange?.(lastAudible > 0 ? lastAudible : 1)
    }
  }
</script>

<div class={resolvedClassName} style={rootStyle}>
  <Button
    variant="ghost"
    {size}
    {disabled}
    ariaLabel={muted ? resolvedUnmuteLabel : resolvedMuteLabel}
    tooltip={muted ? resolvedUnmuteLabel : resolvedMuteLabel}
    onClick={toggleMute}
    className={muted ? 'text-slate-600' : 'text-slate-400 hover:text-slate-200'}>
    {#snippet icon()}
      <SpeakerIcon variant={muted ? 'off' : 'regular'} />
    {/snippet}
  </Button>
  <div class="min-w-0 shrink-0" style="width: var(--volume-slider-width)">
    <Slider
      min={0}
      max={1}
      {step}
      values={[currentValue]}
      {size}
      {disabled}
      {ariaLabel}
      valueTooltip={value => resolvedTooltip(value)}
      onValuesChange={values => updateValue(values[0] ?? 0)} />
  </div>
</div>
