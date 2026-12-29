import { tick } from 'svelte'
import { useDropdown } from '#lib/actions/use-dropdown.svelte.js'
import {
  DATETIME_VALUE_FORMAT,
  DEFAULT_DATE_FORMAT,
  dayAtTime,
  formatDate,
  normalizeDateValue,
  parsePattern,
  patternWidth,
  todayIso,
  valueDay,
  type DateFieldSibling,
  type DateSpan,
} from './date-input-core'

export interface DateFieldStateOptions {
  value: () => string
  format: () => string
  time: () => boolean
  locale: () => string
  label: () => string
  ariaLabel: () => string | undefined
  highlight: () => DateSpan | undefined
  clearable: () => boolean
  clearPlacement: () => string | undefined
  defaultValue: () => string | undefined
  sibling: () => DateFieldSibling | undefined
  closeOnSelect: () => boolean
  onChange: (value: string) => void
  onClear: () => (() => void) | undefined
  getInputRef: () => HTMLInputElement | null
  // Calendar grid actions, ready by the time a panel opens.
  anchorView: (day: string) => void
  focusDayNode: (day: string) => void
  setFocusDay: (day: string) => void
  // Reset the text field's preview / draft (the field exists before clear/close).
  clearPreview: () => void
  setDraft: (text: string) => void
}

// DateField's value presentation, width, clear baseline, and panel lifecycle,
// leaving the component to wire the calendar, text field, and markup.
export function useDateFieldState(options: DateFieldStateOptions) {
  const valueFormat = $derived(options.time() ? DATETIME_VALUE_FORMAT : DEFAULT_DATE_FORMAT)
  const committed = $derived(
    options.value() ? parsePattern(options.value(), valueFormat, options.locale()) : null,
  )
  const single = $derived(committed ? committed.format(DEFAULT_DATE_FORMAT) : '')
  // A value carrying a time means a pick keeps that time when only the day
  // changes.
  const hasTime = $derived(/[Hhms]/.test(valueFormat))
  const hasValue = $derived(!!committed)
  // The day the closed or freshly opened grid anchors on: the field's own
  // value, else the pair's other end, else today.
  const anchorDay = $derived(single || options.sibling()?.day || todayIso())
  const spanStart = $derived(options.highlight()?.from ?? '')
  const spanEnd = $derived(options.highlight()?.to ?? '')
  // The rendered text for the committed value, used by the field and summary.
  const committedText = $derived(
    committed ? formatDate(options.value(), options.format(), options.locale()) : '',
  )
  // The default baseline only holds while it parses under the value format; an
  // invalid default behaves as unset for both the draft comparison and fallback
  // clear, so the field never shows empty while emitting the invalid string.
  const normalizedDefault = $derived(
    normalizeDateValue(options.defaultValue(), valueFormat, options.locale()) ?? '',
  )
  const defaultText = $derived(
    normalizedDefault
      ? formatDate(normalizedDefault, options.format(), options.locale())
      : '',
  )
  const fieldText = $derived(committedText || options.label())
  const fieldLabel = $derived(options.ariaLabel() ?? options.label())
  const fieldAriaLabel = $derived(
    committedText ? `${fieldLabel}: ${committedText}` : fieldLabel,
  )
  // An explicit inside clear sits left of the calendar affordance instead of
  // overlapping it; the calendar button owns the outer inset, so only its box
  // and the gap shift the cross.
  const clearWrapperStyle = $derived(
    options.clearable() && options.clearPlacement() === 'inside'
      ? '--input-clear-offset:calc(var(--pick-icon) + var(--pick-icon-gap))'
      : undefined,
  )
  // The field hugs its own text rather than growing to fill the row: the
  // pattern's width in `ch` plus the chrome the input actually carries — its
  // own horizontal padding, the calendar icon, and the wider value→icon gap —
  // so the value sits close to the affordance with breathing room. An inside
  // clear reserves its gutter instead of the calendar's inset padding.
  const fieldWidth = $derived(
    options.clearable() && options.clearPlacement() === 'inside'
      ? `calc(${patternWidth(options.format())}ch + var(--input-pad-x) + var(--clear-gutter) + var(--pick-icon) + var(--pick-icon-gap) + 2px)`
      : `calc(${patternWidth(options.format())}ch + var(--input-pad-x) + var(--pick-pad-x) + var(--pick-icon) + var(--pick-icon-gap) + 2px)`,
  )

  let open = $state(false)
  let containerRef = $state<HTMLDivElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)

  function close(restoreFocus = false) {
    if (!open) return
    open = false
    // A draft is not a value: dropping the preview restores the value's highlight.
    options.clearPreview()
    // The field input stays mounted while only the panel unmounts, so restore
    // focus synchronously before the shared focusout pass reads activeElement;
    // deferring it lets an enclosing filter panel see focus fall to body and close.
    if (restoreFocus) options.getInputRef()?.focus()
  }

  function openPanel() {
    const anchor = anchorDay
    options.anchorView(anchor)
    open = true
    // The panel is rendered after the flush; focus the selected (or today's)
    // day once its button exists.
    void tick().then(() => options.focusDayNode(anchor))
  }

  // Take the focus and open the panel: the pair's other end hands the focus
  // here once this field is filled, so the calendar opens where the range
  // continues. The anchor day is the one the pair hands over (the end that was
  // filled), else this field's own value, else today.
  function focusAndOpen(day?: string) {
    options.anchorView(day || anchorDay)
    open = true
    // The panel is rendered after the flush; the focus stays in the field, so
    // the user can keep typing into it.
    void tick().then(() => options.getInputRef()?.focus())
  }

  function toggle() {
    if (open) close()
    else openPanel()
  }

  function isSpanEnd(day: string) {
    return !!spanStart && !!spanEnd && (day === spanStart || day === spanEnd)
  }

  function inSpan(day: string) {
    return !!spanStart && !!spanEnd && day > spanStart && day < spanEnd
  }

  function isRangeDay(day: string) {
    return isSpanEnd(day) || inSpan(day)
  }

  function isToday(day: string) {
    return day === todayIso()
  }

  // Commit a value. A field that is filled while the pair's other end is still
  // empty hands the focus over to it: the range continues in the next field.
  function commitValue(next: string, handOff = true) {
    options.onChange(next)
    const sibling = options.sibling()
    if (!handOff || !next || !sibling || sibling.day) return
    // The calendar goes with the focus, so only one panel stays open.
    close()
    sibling.focusAndOpen(valueDay(next, valueFormat, options.locale()))
  }

  function selectDay(day: string) {
    // A field whose value carries a time keeps it when only the day changes.
    // A pick that keeps the panel open (the time row) does not hand the focus
    // over: the user is still working in this field.
    commitValue(
      dayAtTime(day, hasTime ? committed : null).format(valueFormat),
      options.closeOnSelect(),
    )
    if (options.closeOnSelect()) close(true)
    else options.setFocusDay(day)
  }

  // Drop an uncommitted draft back to this field's committed text: a pair
  // clear that leaves this end's value unchanged calls it, since the prop (and
  // the draft-sync effect) would otherwise never run.
  function resetDraft() {
    options.clearPreview()
    options.setDraft(committedText)
  }

  // Clear from the panel footer. With the clearable cross configured (or a
  // caller-supplied clear handler, as a range pair wires to its range clear),
  // the footer clear is the same clear affordance and shares its baseline and
  // onClear hand-off.
  function clear() {
    if (options.clearable() || options.onClear()) {
      handleClear()
      return
    }
    options.onChange('')
  }

  // The shared field's clear cross: a caller handler owns the clear, otherwise
  // reset the committed value to the parsed default baseline and clear the
  // draft at once so the field reflects it before a controlled parent writes
  // back.
  function handleClear() {
    const onClear = options.onClear()
    if (onClear) {
      onClear()
      return
    }
    options.clearPreview()
    options.setDraft(defaultText)
    options.onChange(normalizedDefault)
  }

  useDropdown(() => ({
    isOpen: () => open,
    container: () => containerRef,
    onOutsideClick: () => close(),
    onEscape: () => {
      close(true)
    },
    onFocusOut: () => close(),
    panel: () => panelRef,
  }))

  return {
    get valueFormat() {
      return valueFormat
    },
    get committed() {
      return committed
    },
    get single() {
      return single
    },
    get hasTime() {
      return hasTime
    },
    get hasValue() {
      return hasValue
    },
    get anchorDay() {
      return anchorDay
    },
    get spanStart() {
      return spanStart
    },
    get spanEnd() {
      return spanEnd
    },
    get committedText() {
      return committedText
    },
    get normalizedDefault() {
      return normalizedDefault
    },
    get defaultText() {
      return defaultText
    },
    get fieldText() {
      return fieldText
    },
    get fieldAriaLabel() {
      return fieldAriaLabel
    },
    get clearWrapperStyle() {
      return clearWrapperStyle
    },
    get fieldWidth() {
      return fieldWidth
    },
    get open() {
      return open
    },
    get containerRef() {
      return containerRef
    },
    set containerRef(node: HTMLDivElement | null) {
      containerRef = node
    },
    get panelRef() {
      return panelRef
    },
    set panelRef(node: HTMLDivElement | null) {
      panelRef = node
    },
    isSpanEnd,
    inSpan,
    isRangeDay,
    isToday,
    commitValue,
    selectDay,
    resetDraft,
    close,
    openPanel,
    focusAndOpen,
    toggle,
    clear,
    handleClear,
  }
}
