<script module lang="ts">
  // The align contract lives beside the shared field chrome; keep the
  // component-path exports for existing consumers.
  export type { TextAlign } from './input-chrome'
  export { TEXT_ALIGN_CLASS } from './input-chrome'
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLInputAttributes } from 'svelte/elements'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import Button from './Button.svelte'
  import CopyButton from './CopyButton.svelte'
  import { dimensionMetrics, sizeVarStyle } from './size-metrics'
  import {
    INPUT_CHROME,
    INPUT_CHROME_NO_OUTLINE,
    INPUT_EMBEDDED,
    INPUT_METRIC_CLASS,
    TEXT_ALIGN_CLASS,
  } from './input-chrome'
  import {
    TEXT_INPUT_RATIOS,
    withLine,
    resolveClearMetrics,
    type TextInputRatioOverrides,
  } from './text-input-metrics'
  import type { ClearableProps } from './clearable-props'
  import type { FieldChromeProps, TextEntryProps } from './field-props'

  const i18n = getI18nContext()

  // A native input passthrough (type, role, aria-*, event handlers, …) plus the
  // shared field/text-entry groups and the decorating hooks below. `value`,
  // `placeholder`, and `ariaLabel` come from `TextEntryProps`, the chrome and
  // sizing from `FieldChromeProps`, and `class`, `style`, the `aria-label`
  // shorthand, and `children` are owned here.
  interface Props
    extends Omit<HTMLInputAttributes, 'value' | 'defaultValue' | 'placeholder' | 'class' | 'style' | 'size' | 'aria-label' | 'children'>,
      ClearableProps,
      FieldChromeProps<TextInputRatioOverrides>,
      TextEntryProps {
    inputRef?: HTMLInputElement | null
    // Inline style appended after the size-metric custom properties, for
    // callers that size the field themselves (runtime widths must not be
    // utilities).
    inputStyle?: string
    // Replaces the whole input class string (the override owns the metrics);
    // `textAlign` and `fullWidth` still append their classes after it — a
    // conflicting width utility in the override is resolved by stylesheet
    // order, and an inline `inputStyle` width wins outright.
    inputClass?: string
    // Extra classes appended after the base (or the inputClass override): gutter
    // offsets such as clearing a leading icon or a trailing adornment, and — for
    // an embedded field — the text rules and metrics it owns.
    className?: string
    // Adds a copy button beside the field.
    copyable?: boolean
    // Adornment blocks rendered inside the field frame, before and after the
    // text. Each positions itself (the frame is `relative`), so the caller owns
    // its absolute placement and the matching gutter offset.
    leading?: Snippet
    trailing?: Snippet
    // Style for the wrapping frame (rendered when the field has an adornment or
    // an inside clear): metric custom properties the input's gutter class and
    // the adornment inherit, plus any frame-level layout a composite needs (the
    // filterable select stretches it so a trailing chevron holds the box edge).
    wrapperStyle?: string
    // Content rendered outside the field area, after it, in a size-scaled row.
    // The field gives up no room to it; the caller owns its look and behaviour.
    trailer?: Snippet
  }

  let {
    value = $bindable(),
    defaultValue,
    ariaLabel,
    size = 'md',
    ratios,
    disabled = false,
    readonly = false,
    inputRef = $bindable(null),
    inputStyle,
    inputClass,
    variant = 'bordered',
    hideOutline = false,
    fullWidth = false,
    className = '',
    textAlign,
    copyable = false,
    leading,
    trailing,
    wrapperStyle,
    trailer,
    clearable = false,
    clearPlacement = 'auto',
    clearLabel,
    onClear,
    ...rest
  }: Props = $props()

  const resolvedRatios = $derived({ ...TEXT_INPUT_RATIOS, ...ratios })
  // The field's own text metrics (no clear/trailer keys leak into `--input-*`);
  // the line box derives from the font through the shared helper, and the
  // default box width rides the size axis with them.
  const metrics = $derived(
    dimensionMetrics(
      size,
      withLine({
        font: resolvedRatios.font,
        radius: resolvedRatios.radius,
        padX: resolvedRatios.padX,
        padY: resolvedRatios.padY,
        width: resolvedRatios.width,
      }),
    ),
  )
  const style = $derived(sizeVarStyle('input', metrics))

  // Clear-affordance metrics: the shared clear design (a trimmed button inside
  // its reserved slot), with the inset following the field's horizontal
  // padding. The box reserves the outside row's clear slot so the input keeps
  // the same width empty and filled.
  const clearMetrics = $derived(resolveClearMetrics(size, resolvedRatios.padX, resolvedRatios))
  const clearStyle = $derived(sizeVarStyle('clear', clearMetrics))

  // The outside row's gap between the field and whatever follows it — the clear
  // cross and/or a caller's trailer.
  const trailerMetrics = $derived(dimensionMetrics(size, { gap: resolvedRatios.trailerGap }))

  // A disabled or read-only field offers no clear action: clearing it is not
  // permitted, and a disabled input cannot take focus back after the cross
  // disappears. While `value` matches `defaultValue` (empty when unset) there
  // is nothing to clear, so the cross hides.
  const showClear = $derived(clearable && (value ?? '') !== (defaultValue ?? '') && !disabled && !readonly)
  const resolvedClearLabel = $derived(clearLabel ?? i18n.t('common.clear'))
  const placement = $derived(clearPlacement === 'auto' ? (trailing ? 'outside' : 'inside') : clearPlacement)
  // The container that hosts the clear button is chosen from `clearable`, not
  // from whether a value is present, so clearing the field does not tear down
  // and recreate the `<input>` (which would drop focus) — only the button
  // itself toggles with the value.
  const insideField = $derived(clearable && placement === 'inside')
  const outsideField = $derived(clearable && placement === 'outside')
  const clearInside = $derived(showClear && insideField)
  const clearOutside = $derived(showClear && outsideField)
  // The outside row appears for an outside clear, a caller's trailer, or the
  // field copy action, and (like the inside frame) persists regardless of the
  // value so the `<input>` is never recreated; only the copy button toggles
  // with the value.
  const copyFieldValue = $derived(copyable && value.trim() !== '')
  const showTrailerRow = $derived(outsideField || Boolean(trailer) || copyable)

  // The gutter is reserved whenever the inside clear is configured, not only
  // while a value shows the button, so the text area keeps the same width empty
  // and filled (no reflow when the first character is typed). It rides an inline
  // override rather than a `pr-*` class, so it wins over the base or the
  // `inputClass` padding by cascade, never by class order.
  const hasAdornment = $derived(Boolean(leading || trailing))
  // The bordered field's compact default box. A caller that replaces the input
  // metrics or sizes the field itself owns the width, and `fullWidth` hands it
  // to the row; an embedded field is sized by its container's caller. The width
  // is a runtime metric, so it rides inline on whichever element is the field's
  // box — the trailer row when a cross/trailer follows, the frame when an
  // adornment renders one, else the input — and is capped by its cell.
  const embedded = $derived(variant === 'embedded')
  const defaultWidth = $derived(!embedded && !fullWidth && !inputClass && !inputStyle)
  const boxWidthStyle = $derived(
    defaultWidth
      ? `width:${dimensionMetrics(size, { width: resolvedRatios.width }).width}px;max-width:100%`
      : '',
  )
  const resolvedStyle = $derived(
    [
      style,
      defaultWidth && !hasAdornment && !insideField && !showTrailerRow ? boxWidthStyle : '',
      inputStyle,
      // `--input-clear-offset` (set by a composite's wrapperStyle) shifts the
      // text clear of an overlay that owns the field's right edge.
      insideField ? 'padding-right:calc(var(--clear-gutter) + var(--input-clear-offset, 0px))' : '',
    ].filter(Boolean).join(';'),
  )

  // The base chrome: the shared bordered chrome (with or without its outline,
  // which the caller may drop for a field inside a caller-owned row), or the
  // chrome-less base for a field embedded in another surface. An `inputClass`
  // override replaces it entirely (the override owns the metrics).
  const baseClass = $derived(
    variant === 'embedded'
      ? INPUT_EMBEDDED
      : `${hideOutline ? INPUT_CHROME_NO_OUTLINE : INPUT_CHROME} ${INPUT_METRIC_CLASS}`,
  )

  const resolvedClass = $derived(
    `${inputClass ?? baseClass}${className ? ` ${className}` : ''}${textAlign ? ` ${TEXT_ALIGN_CLASS[textAlign]}` : ''}${fullWidth ? ' w-full min-w-0' : ''}`,
  )

  // The frame carries the caller's adornment metrics plus the clear metrics, so
  // the input's gutter and the inside button both inherit them. The default
  // width rides the frame only when no trailer row already owns the box; the
  // caller's `wrapperStyle` comes last so it can still resize the field.
  const frameStyle = $derived(
    [defaultWidth && !showTrailerRow ? boxWidthStyle : '', wrapperStyle, insideField ? clearStyle : '']
      .filter(Boolean)
      .join(';'),
  )

  // A provided handler owns the clear (it may write the bound value itself);
  // otherwise the value is reset to the default. Focus returns to the field
  // either way, so the control stays reachable after the cross disappears
  // with it.
  function handleClear() {
    if (onClear) {
      onClear()
    } else {
      value = defaultValue ?? ''
    }
    inputRef?.focus()
  }
</script>

{#snippet control()}
  <input
    bind:this={inputRef}
    bind:value
    {...rest}
    {disabled}
    {readonly}
    aria-label={ariaLabel}
    class={resolvedClass}
    style={resolvedStyle} />
{/snippet}

{#snippet clearIcon()}
  <CloseIcon />
{/snippet}

{#snippet clearControl()}
  <!-- A pointer press on the cross must not take focus: the field is the
       control, so stealing focus would blur it, and on a touch device the
       on-screen keyboard would close and reopen (two viewport resizes that can
       blink a container-height-driven layout). Keyboard users still reach the
       cross through the tab order. -->
  <Button
    variant="ghost"
    size={clearMetrics.button}
    icon={clearIcon}
    ariaLabel={resolvedClearLabel}
    preventFocusSteal
    onClick={handleClear}
    className="size-[var(--clear-box)] shrink-0" />
{/snippet}

{#snippet field()}
  {#if hasAdornment || insideField}
    <!-- The frame is the field's root whenever an adornment or an inside clear
      renders it, so it is the flex item a row stretches; `fullWidth` belongs on
      it, not only on the inner input. -->
    <div class="relative{fullWidth ? ' w-full min-w-0' : ''}" style={frameStyle}>
      {@render control()}
      {#if leading}{@render leading()}{/if}
      {#if trailing}{@render trailing()}{/if}
      {#if clearInside}
        <!-- Overlays the field's own right edge; a `--input-clear-offset`
            (from a composite's wrapperStyle) shifts it left of a trailing
            adornment, and `inset`/`gutter` are the frame-inherited clear
            metrics so the input's reserved padding and this button stay in
            lockstep. -->
        <span
          class="absolute inset-y-0 flex items-center"
          style="right:calc(var(--clear-inset) + var(--input-clear-offset, 0px));">
          {@render clearControl()}
        </span>
      {/if}
    </div>
  {:else}
    {@render control()}
  {/if}
{/snippet}

{#if showTrailerRow}
  <!-- The field already owns its right edge (a `trailing` adornment), so the
      clear and any caller trailer sit after it as siblings, spaced by the
      size-scaled gap. The row hugs the field (no `w-full` of its own) so that,
      as a flex item, it keeps the field's default width instead of occupying
      the whole row; as a block-level flex container it still fills block
      layouts, and `fullWidth` opts into `w-full min-w-0` so the row stretches
      with the field. The row
      persists whenever a clear or trailer is configured so the input is never
      recreated. The clear slot is reserved even while empty: the spacer takes
      the same box metric the cross button pins itself to (`--clear-box`, and
      its touch floor where the button floors), so the input keeps exactly the
      same width empty and filled. -->
  <span
    class="flex items-center{fullWidth ? ' w-full min-w-0' : ''}"
    style={[defaultWidth ? boxWidthStyle : '', `gap:${trailerMetrics.gap}px`, outsideField ? clearStyle : ''].filter(Boolean).join(';')}>
    <span class="min-w-0 flex-1">{@render field()}</span>
    {#if clearOutside}{@render clearControl()}
    {:else if outsideField}
      <span
        aria-hidden="true"
        class="h-[var(--clear-box)] w-[var(--clear-box)] shrink-0"></span>
    {/if}
    {#if copyFieldValue}
      <CopyButton value={value} {size} />
    {/if}
    {#if trailer}{@render trailer()}{/if}
  </span>
{:else}
  {@render field()}
{/if}
