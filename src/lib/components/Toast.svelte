<script module lang="ts">
  export type ToastPosition = 'top-right' | 'top-center' | 'bottom-right' | 'bottom-center'
  export type ToastType = 'success' | 'info' | 'warning' | 'error'
  export type ToastVariant = 'soft' | 'solid' | 'outline'

  // Continuous text metrics plus the surface's own frame: every metric is a
  // fixed ratio of the size dimension, so the box, its gaps, and the action's
  // padding track the text. The line box follows the font at the toast's
  // 12/7 leading, so a font retune carries the message row height.
  export const TOAST_RATIOS = {
    font: 0.875,
    gap: 0.75,
    padX: 1,
    padY: 0.75,
    radius: 0.375,
    actionPadX: 0.625,
    actionPadY: 0.375,
  }
  export type ToastRatios = typeof TOAST_RATIOS
  export type ToastRatioOverrides = Partial<ToastRatios>
  const TOAST_LEADING = 12 / 7
  export function resolveToastRatios(ratios?: ToastRatioOverrides) {
    const base = { ...TOAST_RATIOS, ...ratios }
    return { ...base, line: base.font * TOAST_LEADING }
  }
</script>

<script lang="ts">
  import Button from '#lib/components/Button.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import { positionPanel } from '#lib/position-panel.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'

  interface Props {
    message: string
    closeLabel: string
    position?: ToastPosition
    size?: SizeInput
    // Partial override of the toast's text and chrome ratios.
    ratios?: ToastRatioOverrides
    type?: ToastType
    // Presentation: `soft` (default) tints the surface, `solid` fills it, and
    // `outline` keeps a dark surface with a type-colored frame.
    variant?: ToastVariant
    // The action button renders only when an action is set.
    action?: { label: string; onClick: () => void }
    onClose: () => void
  }

  let {
    message,
    closeLabel,
    action,
    position = 'bottom-right',
    size = 'md',
    ratios,
    type = 'info',
    variant = 'soft',
    onClose,
  }: Props = $props()

  // Viewport-edge positions in the ToastifierJS style: corners and top/bottom
  // center. On phone widths the toast spans the viewport with safe margins;
  // from `sm` up it docks to the chosen edge.
  const positionClasses: Record<ToastPosition, string> = {
    'top-right': 'top-4 inset-x-4 sm:inset-x-auto sm:top-4 sm:right-4 sm:w-96',
    'top-center': 'top-4 inset-x-4 sm:inset-x-auto sm:top-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2',
    'bottom-right': 'bottom-4 inset-x-4 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96',
    'bottom-center': 'bottom-4 inset-x-4 sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2',
  }

  const resolvedRatios = $derived(resolveToastRatios(ratios))
  const toastMetrics = $derived(dimensionMetrics(size, resolvedRatios))
  const toastStyle = $derived(sizeVarStyle('toast', toastMetrics))

  const SOFT: Record<ToastType, string> = {
    success:
      'border border-transparent border-l-8 border-l-[var(--toast-success-border)] bg-[var(--toast-success-bg)] text-[var(--toast-success-fg)]',
    info: 'border border-transparent border-l-8 border-l-[var(--toast-info-border)] bg-[var(--toast-info-bg)] text-[var(--toast-info-fg)]',
    warning:
      'border border-transparent border-l-8 border-l-[var(--toast-warning-border)] bg-[var(--toast-warning-bg)] text-[var(--toast-warning-fg)]',
    error:
      'border border-transparent border-l-8 border-l-[var(--toast-error-border)] bg-[var(--toast-error-bg)] text-[var(--toast-error-fg)]',
  }

  // A solid toast fills the whole surface with the type's own background and
  // keeps its paired foreground token, so the ink is never a remapped grade.
  const SOLID: Record<ToastType, string> = {
    success: 'border border-[var(--toast-success-border)] bg-[var(--toast-success-bg)] text-[var(--toast-success-fg)]',
    info: 'border border-[var(--toast-info-border)] bg-[var(--toast-info-bg)] text-[var(--toast-info-fg)]',
    warning: 'border border-[var(--toast-warning-border)] bg-[var(--toast-warning-bg)] text-[var(--toast-warning-fg)]',
    error: 'border border-[var(--toast-error-border)] bg-[var(--toast-error-bg)] text-[var(--toast-error-fg)]',
  }

  // An outline toast keeps the page surface and lets the type-colored frame
  // carry the severity.
  const OUTLINE: Record<ToastType, string> = {
    success: 'border border-[var(--toast-success-border)] border-l-8 bg-slate-950/95 text-slate-100',
    info: 'border border-[var(--toast-info-border)] border-l-8 bg-slate-950/95 text-slate-100',
    warning: 'border border-[var(--toast-warning-border)] border-l-8 bg-slate-950/95 text-slate-100',
    error: 'border border-[var(--toast-error-border)] border-l-8 bg-slate-950/95 text-slate-100',
  }

  const variantClasses: Record<ToastVariant, Record<ToastType, string>> = {
    soft: SOFT,
    solid: SOLID,
    outline: OUTLINE,
  }

  // Escape dismisses the toast. Dialogs consume Escape first in the capture
  // phase and stop propagation, so an open dialog keeps precedence.
  $effect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeydown)
    return () => window.removeEventListener('keydown', handleKeydown)
  })
</script>

<!-- Sheet-portal to document.body so the toast is never clipped or trapped
  by an ancestor stacking context (see BaseDialog). -->
<div
  {@attach positionPanel(() => ({ getTrigger: () => null, getOpen: () => true, presentation: 'sheet' }))}
  role="status"
  aria-live="polite"
  style={toastStyle}
  class={`fixed z-40 flex items-start gap-[var(--toast-gap)] rounded-[var(--toast-radius)] px-[var(--toast-pad-x)] py-[var(--toast-pad-y)] shadow-lg shadow-slate-950/25 backdrop-blur-sm ${variantClasses[variant][type]} ${positionClasses[position]}`}>
  <p class="min-w-0 flex-1 font-medium text-[length:var(--toast-font)] leading-[var(--toast-line)]">{message}</p>
  {#if action}
    <Button
      variant="ghost"
      {size}
      onClick={action.onClick}
      className="shrink-0 px-[var(--toast-action-pad-x)] py-[var(--toast-action-pad-y)] font-semibold">
      {action.label}
    </Button>
  {/if}
  <Button
    variant="ghost"
    {size}
    ariaLabel={closeLabel}
    onClick={onClose}
    className="shrink-0 opacity-75 hover:opacity-100">
    {#snippet icon()}
      <CloseIcon />
    {/snippet}
  </Button>
</div>
