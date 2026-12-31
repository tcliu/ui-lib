<script module lang="ts">
  // The line box follows the hint font at 4/3 leading, so a font retune
  // carries the box height.
  export const TOOLTIP_RATIOS = { font: 0.75, padX: 0.5, padY: 0.25, radius: 0.25, gap: 0.5 }
  export type TooltipRatios = typeof TOOLTIP_RATIOS
  export type TooltipRatioOverrides = Partial<TooltipRatios>
  const TOOLTIP_LEADING = 4 / 3
  export function resolveTooltipRatios(ratios?: TooltipRatioOverrides) {
    const base = { ...TOOLTIP_RATIOS, ...ratios }
    return { ...base, line: base.font * TOOLTIP_LEADING }
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import { TOOLTIP_BOX_STYLE, TOOLTIP_CHROME } from './tooltip-chrome'

  interface Props {
    children: Snippet
    align?: 'center' | 'left' | 'right'
    className?: string
    trigger?: HTMLElement | null
    // Scale of the hint box on the shared size axis. Ratios are calibrated so
    // the default `md` reproduces the original `text-xs` box: 12px font with
    // its 16px line, `px-2 py-1` (8/4px) padding, and the `rounded` 4px radius.
    size?: SizeInput
    // Partial override of the hint box's size ratios; omitted keys keep defaults.
    ratios?: TooltipRatioOverrides
  }

  let {
    children,
    align = 'center',
    className: extraClass = '',
    trigger: triggerProp = null,
    size = 'md',
    ratios,
  }: Props = $props()

  const resolvedRatios = $derived(resolveTooltipRatios(ratios))
  const tipMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const tipStyle = $derived(sizeVarStyle('tip', tipMetrics))


  let anchor = $state<HTMLElement | null>(null)
  // Explicit trigger (e.g. Menu positioning) wins; otherwise fall back to the
  // anchor span's parent, preserving existing anchor-based call sites.
  function resolveTrigger(): HTMLElement | null {
    return triggerProp ?? anchor?.parentElement ?? null
  }
  let tooltipEl = $state<HTMLElement | null>(null)
  let visible = $state(false)
  let top = $state(0)
  let left = $state(0)

  const VIEWPORT_MARGIN = 8

  function place() {
    const trigger = resolveTrigger()
    if (!trigger) {
      return
    }
    const rect = trigger.getBoundingClientRect()
    // Size is unknown on the very first pass; the follow-up placement corrects
    // both axes once rendered dimensions are measurable.
    const measured = tooltipEl?.isConnected ? tooltipEl : null
    const width = measured ? measured.offsetWidth : 0
    const height = measured ? measured.offsetHeight : 0

    // Open below by default; flip above when there is no room below and the
    // space above is larger (mirrors the positionPanel auto-placement rule).
    const placementGap = tipMetrics.gap
    let targetTop = rect.bottom + placementGap
    if (
      height > 0 &&
      targetTop + height > window.innerHeight - VIEWPORT_MARGIN &&
      rect.top > window.innerHeight - rect.bottom
    ) {
      targetTop = rect.top - placementGap - height
    }
    if (height > 0) {
      const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - VIEWPORT_MARGIN - height)
      targetTop = Math.min(Math.max(targetTop, VIEWPORT_MARGIN), maxTop)
    }
    top = Math.round(targetTop)

    // Alignment shifts are folded into the left offset instead of CSS
    // transforms so the box can be clamped to the viewport horizontally.
    const start =
      align === 'left' ? rect.left : align === 'right' ? rect.right - width : rect.left + rect.width / 2 - width / 2
    const min = VIEWPORT_MARGIN
    const max = window.innerWidth - VIEWPORT_MARGIN - width
    left = Math.round(Math.min(Math.max(start, min), Math.max(min, max)))
  }

  // Re-place once the tooltip is rendered and measured so first-paint
  // positioning (unknown width) gets corrected.
  $effect(() => {
    if (!visible || !tooltipEl) {
      return
    }
    place()
    const raf = requestAnimationFrame(() => place())
    return () => cancelAnimationFrame(raf)
  })

  function show() {
    hideQueued = false
    place()
    visible = true
  }

  function hide() {
    clearDismissTimer()
    if (!visible) {
      return
    }
    hideQueued = true
    queueMicrotask(() => {
      if (hideQueued) {
        hideQueued = false
        visible = false
      }
    })
  }

  const supportsHover = $derived(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover)').matches,
  )

  const LONG_PRESS_MS = 500
  const TOOLTIP_LINGER_MS = 2000
  let pressTimer: ReturnType<typeof setTimeout> | null = null
  let dismissTimer: ReturnType<typeof setTimeout> | null = null
  let hideQueued = false

  function clearPressTimer() {
    if (pressTimer) {
      clearTimeout(pressTimer)
      pressTimer = null
    }
  }

  function clearDismissTimer() {
    if (dismissTimer) {
      clearTimeout(dismissTimer)
      dismissTimer = null
    }
  }

  $effect(() => {
    const trigger = resolveTrigger()
    if (!trigger || !supportsHover) {
      return
    }
    const enter = () => show()
    const leave = () => hide()
    trigger.addEventListener('mouseenter', enter)
    trigger.addEventListener('mouseleave', leave)
    trigger.addEventListener('focusin', enter)
    trigger.addEventListener('focusout', leave)
    return () => {
      trigger.removeEventListener('mouseenter', enter)
      trigger.removeEventListener('mouseleave', leave)
      trigger.removeEventListener('focusin', enter)
      trigger.removeEventListener('focusout', leave)
    }
  })

  $effect(() => {
    const trigger = resolveTrigger()
    if (!trigger) {
      return
    }
    const startPress = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') {
        return
      }
      clearPressTimer()
      if (visible) {
        clearDismissTimer()
        dismissTimer = setTimeout(() => {
          dismissTimer = null
          hide()
        }, TOOLTIP_LINGER_MS)
        return
      }
      pressTimer = setTimeout(() => {
        pressTimer = null
        show()
        dismissTimer = setTimeout(() => {
          dismissTimer = null
          hide()
        }, TOOLTIP_LINGER_MS)
      }, LONG_PRESS_MS)
    }
    const cancelPress = () => clearPressTimer()
    trigger.addEventListener('pointerdown', startPress)
    trigger.addEventListener('pointerup', cancelPress)
    trigger.addEventListener('pointercancel', cancelPress)
    trigger.addEventListener('pointerleave', cancelPress)
    return () => {
      trigger.removeEventListener('pointerdown', startPress)
      trigger.removeEventListener('pointerup', cancelPress)
      trigger.removeEventListener('pointercancel', cancelPress)
      trigger.removeEventListener('pointerleave', cancelPress)
      clearPressTimer()
      clearDismissTimer()
    }
  })

  $effect(() => {
    if (!visible) {
      return
    }
    const trigger = resolveTrigger()
    const tooltip = tooltipEl
    const reposition = () => place()
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => reposition())
    if (resizeObserver) {
      if (trigger) resizeObserver.observe(trigger)
      if (tooltip) resizeObserver.observe(tooltip)
    }
    const hideWhenAway = (event: PointerEvent) => {
      if (!trigger || (event.target instanceof Node && trigger.contains(event.target))) {
        return
      }
      hide()
    }
    const hideOnBlur = () => hide()
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    window.addEventListener('pointermove', hideWhenAway, true)
    window.addEventListener('pointerdown', hideWhenAway, true)
    window.addEventListener('blur', hideOnBlur)
    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
      window.removeEventListener('pointermove', hideWhenAway, true)
      window.removeEventListener('pointerdown', hideWhenAway, true)
      window.removeEventListener('blur', hideOnBlur)
    }
  })

  function portal(node: HTMLElement) {
    document.body.appendChild(node)
    return () => {
      node.remove()
    }
  }
</script>

<!-- Only the hidden anchor stays in the parent; the tooltip content portals to
  document.body, and no text node sits beside the anchor, so the trigger's own
  inline text (and its layout) is never disturbed. This lets a trigger be the
  anchor's parent with no explicit `trigger` ref. -->
<span bind:this={anchor} class="hidden"></span>{#if visible}<span
    bind:this={tooltipEl}
    {@attach portal}
    role="tooltip"
    class={`${TOOLTIP_CHROME} ${extraClass}`}
    style={`top:${top}px; left:${left}px; opacity:1; ${tipStyle};${TOOLTIP_BOX_STYLE}`}
    >{@render children()}</span>{/if}
