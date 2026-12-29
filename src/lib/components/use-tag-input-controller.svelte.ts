import { tick } from 'svelte'
import { useListbox } from '#lib/actions/use-listbox.svelte.js'
import { useListboxSelectionSync } from '#lib/actions/use-listbox-selection-sync.svelte.js'
import { createComboboxEntry } from '#lib/actions/combobox-entry.js'
import { matchLabelParts } from '#lib/actions/option-index.js'
import { useCaretAtEnd } from './use-caret-at-end.svelte'
import { useTagInputDismissal } from './use-tag-input-dismissal.svelte'
import { appendNames, draftNames, tagsEqual } from './tag-input-core'

export interface TagInputControllerOptions {
  listboxId: string
  value: () => string[]
  writeValue: (next: string[]) => void
  emitValue: (next: string[]) => void
  options: () => string[]
  defaultValue: () => string[] | undefined
  disabled: () => boolean
  onClear: () => (() => void) | undefined
  notifyQuery: (query: string) => void
  inputRef: () => HTMLInputElement | null
  draft: () => string
  setDraftState: (next: string) => void
  open: () => boolean
  setOpen: (next: boolean) => void
  containerRef: () => HTMLDivElement | null
  panelRef: () => HTMLDivElement | null
}

// TagInput's interaction controller: suggestion derivation, draft/selection
// actions, caret/entry gestures, listbox navigation, and dismissal wiring.
export function useTagInputController(options: TagInputControllerOptions) {
  let navigated = false
  let fieldFocused = false
  let optionEls = $state<(HTMLElement | null)[]>([])

  function setOptionEl(index: number, el: HTMLElement | null): void {
    optionEls[index] = el
  }

  const query = $derived(options.draft().trim().toLowerCase())
  const suggestions = $derived.by(() => {
    const selected = new Set(options.value().map(tag => tag.toLowerCase()))
    return options.options().filter(
      tag => !selected.has(tag.toLowerCase()) && (!query || tag.toLowerCase().includes(query)),
    )
  })
  // Emphasize the typed part only while the query is ambiguous: with two or
  // more matches the user needs to see which part matched, while a lone match
  // is already the only row and needs no extra emphasis.
  const highlightMatches = $derived(query !== '' && suggestions.length > 1)

  function labelParts(tag: string) {
    return highlightMatches ? matchLabelParts(tag, query) : null
  }

  function placeCaretAtEnd(input: HTMLInputElement): void {
    const end = input.value.length
    input.setSelectionRange(end, end)
  }

  // Keyboard focus defers the caret write one frame so it lands after the
  // browser's own select-all placement; a pointer press owns its caret gesture.
  const caret = useCaretAtEnd({
    element: () => options.inputRef(),
    focused: () => fieldFocused,
  })

  function focus(): void {
    const input = options.inputRef()
    if (!input) {
      return
    }
    input.focus()
    placeCaretAtEnd(input)
  }

  function setDraft(next: string): void {
    options.setDraftState(next)
    options.notifyQuery(next)
  }

  function commitDraft(): void {
    const names = draftNames(options.draft())
    setDraft('')
    navigated = false
    if (!names.length) {
      return
    }
    options.writeValue(appendNames(options.value(), names))
  }

  function addName(name: string): void {
    const trimmed = name.trim()
    if (!trimmed) {
      return
    }
    if (options.value().some(tag => tag.toLowerCase() === trimmed.toLowerCase())) {
      return
    }
    options.writeValue([...options.value(), trimmed])
  }

  function addSuggestion(tag: string): void {
    setDraft('')
    navigated = false
    addName(tag)
    tick().then(() => focus())
  }

  function removeAt(index: number): void {
    options.writeValue(options.value().filter((_, i) => i !== index))
    tick().then(() => focus())
  }

  const dismissal = useTagInputDismissal({
    isOpen: () => options.open(),
    getValue: () => options.value(),
    getDraft: () => options.draft(),
    setDraft,
    closePanel: () => {
      options.setOpen(false)
      navigated = false
    },
    draftNames,
    appendNames,
    valuesEqual: tagsEqual,
    setValue: options.writeValue,
    emitOnDestroy: options.emitValue,
    cancelCaret: () => caret.cancel(),
  })

  // A host closing its popover can flush the pending outside-close commit
  // before unmounting the field; a state-change teardown still flushes only
  // while the controlled value it snapshotted is unchanged.
  function flushPendingCommit(): void {
    dismissal.flushPendingCommit()
  }

  // A provided handler owns the clear; otherwise the list resets to a copy of
  // the default (never the prop array itself). Focus returns to the field, so
  // the control stays reachable after the cross disappears with it.
  function handleClear(): void {
    const onClear = options.onClear()
    if (onClear) {
      onClear()
    } else {
      options.writeValue([...(options.defaultValue() ?? [])])
    }
    focus()
  }

  function openPanel(): void {
    if (options.disabled()) {
      return
    }
    dismissal.cancelPendingOutsideClose()
    // Opening starts a fresh list: no stale highlight and no stale navigation
    // from a panel the user already dismissed.
    selectionSync.markCurrent()
    navigated = false
    listbox.selection.reset()
    options.setOpen(true)
  }

  // Entry and navigation gestures are the shared text-combobox ones: focus,
  // a click, or typing brings a dismissed panel back, and the arrow keys drive
  // the listbox. Enter stays this field's own (commit the draft, or take the
  // highlighted row after an explicit navigation).
  const entry = createComboboxEntry({
    isOpen: () => options.open(),
    openPanel,
    move: direction => listbox.moveHighlight(direction),
    count: () => suggestions.length,
    onInput: () => {
      navigated = false
      options.notifyQuery(options.draft())
    },
    onNavigate: () => {
      navigated = true
    },
  })

  function handleFieldFocus(): void {
    entry.handleFocus()
    fieldFocused = true
    // A pointer press owns its own caret/selection gesture; only keyboard
    // focus moves the caret after the browser's own select-all placement.
    if (dismissal.isPointerActive()) {
      caret.cancel()
      return
    }
    caret.placeCaretAtEnd()
  }

  function handleFieldBlur(): void {
    fieldFocused = false
    caret.cancel()
  }

  function handleFieldClick(event: MouseEvent): void {
    entry.handleClick()
    // A plain single click places the caret after the last value; double and
    // triple clicks and drag selections keep the browser's selection.
    if (event.detail !== 1) {
      return
    }
    const input = event.currentTarget
    if (!(input instanceof HTMLInputElement)) {
      return
    }
    if (input.selectionStart !== input.selectionEnd) {
      return
    }
    caret.cancel()
    placeCaretAtEnd(input)
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (entry.handleKeydown(event)) {
      return
    }
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (
        event.key === 'Enter' &&
        options.open() &&
        suggestions.length > 0 &&
        (navigated || !options.draft().trim())
      ) {
        const selected = suggestions[listbox.selection.index] ?? suggestions[0]
        if (selected === undefined) {
          return
        }
        addSuggestion(selected)
        return
      }
      commitDraft()
    } else if (event.key === 'Backspace' && !options.draft() && options.value().length > 0) {
      removeAt(options.value().length - 1)
    }
  }

  const listbox = useListbox({
    isOpen: () => options.open(),
    onClose: () => {
      dismissal.requestOutsideClose()
    },
    openPanel,
    options: () => suggestions,
    optionLabel: tag => tag,
    getContainer: () => options.containerRef(),
    getPanel: () => options.panelRef(),
    getOptionEl: index => optionEls[index],
    onOutsideClick: () => {
      dismissal.deferOutsideClose()
    },
    onEscape: () => {
      // Escape dismisses the suggestions, keeping focus and the draft so the
      // next Enter commits what the user typed; typing, a click, or an arrow
      // brings the list back.
      dismissal.cancelPendingOutsideClose()
      options.setOpen(false)
    },
    onScrollClose: () => {
      dismissal.cancelPendingOutsideClose()
      options.setOpen(false)
    },
  })

  // Reset the highlight whenever the visible suggestion list changes (filter
  // typing, add/remove) so arrows never start from a stale row, and clamp when
  // it shrinks so `aria-activedescendant` never dangles.
  const selectionSync = useListboxSelectionSync(listbox, {
    isOpen: () => options.open(),
    options: () => suggestions,
  })

  return {
    get suggestions() {
      return suggestions
    },
    get activeIndex() {
      return listbox.selection.index
    },
    get highlightFlags() {
      return listbox.highlight.flags
    },
    labelParts,
    setOptionEl,
    focus,
    flushPendingCommit,
    handleClear,
    addSuggestion,
    removeAt,
    handleFieldFocus,
    handleFieldBlur,
    handleFieldClick,
    handleFieldInput: entry.handleInput,
    handleKeydown,
    selectOption(index: number): void {
      navigated = true
      listbox.selection.set(index)
    },
    get listboxId() {
      return options.listboxId
    },
    handleWindowClick: dismissal.handleWindowClick,
    handleWindowPointerDown: dismissal.handleWindowPointerDown,
    handleWindowPointerUp: dismissal.handleWindowPointerUp,
    handleWindowPointerCancel: dismissal.handleWindowPointerCancel,
    handleWindowKeyDown: dismissal.handleWindowKeyDown,
    handleWindowBlur: dismissal.handleWindowBlur,
    handleDocumentVisibilityChange: dismissal.handleDocumentVisibilityChange,
  }
}
