import { flushSync, onDestroy } from 'svelte'

export interface TagInputDismissalOptions {
  /** Reactive accessor for whether the suggestion panel is open. */
  isOpen: () => boolean
  /** Current controlled tag list. */
  getValue: () => string[]
  /** Current draft text. */
  getDraft: () => string
  /** Replace the draft and report the new query. */
  setDraft: (next: string) => void
  /** Close the suggestion panel and reset its navigation state. */
  closePanel: () => void
  /** Split a raw draft into trimmed, non-empty tag names. */
  draftNames: (raw: string) => string[]
  /** Merge names into a base list, deduping case-insensitively. */
  appendNames: (base: readonly string[], names: readonly string[]) => string[]
  /** Compare tag lists element-wise (reorder and case edits differ). */
  valuesEqual: (a: string[], b: string[]) => boolean
  /** Write a committed list through the controlled prop and change callback. */
  setValue: (next: string[]) => void
  /** Deliver a teardown flush through the change callback without a prop write. */
  emitOnDestroy: (next: string[]) => void
  /** Drop any pending caret fix on a press, blur, or unmount. */
  cancelCaret: () => void
}

export interface TagInputDismissal {
  isPointerActive(): boolean
  cancelPendingOutsideClose(): void
  requestOutsideClose(): void
  deferOutsideClose(): void
  flushPendingCommit(): void
  handleWindowClick(): void
  handleWindowPointerDown(event: PointerEvent): void
  handleWindowPointerUp(event: PointerEvent): void
  handleWindowPointerCancel(): void
  handleWindowKeyDown(): void
  handleDocumentVisibilityChange(): void
  handleWindowBlur(): void
}

/**
 * TagInput's outside-close and pointer-gesture dismissal machine: it tracks
 * active pointer presses, snapshots the controlled value and draft when a
 * closing gesture starts, and defers the commit until the outside click target
 * has handled its click so a re-render cannot swallow it. The component owns
 * the panel state, draft, and commit wiring; this module owns when the panel
 * closes and whether the snapshotted draft can still land.
 */
export function useTagInputDismissal(options: TagInputDismissalOptions): TagInputDismissal {
  // Pointer ids track an active press: capture-phase window listeners keep the
  // latch from sticking when a target stops propagation, and keyboard,
  // visibility, blur, cancel, and unmount paths clear it when the release never
  // arrives. It drives two gesture rules: a press owns its own caret and
  // selection gesture, and an outside press defers its commit until the click
  // target has handled the click so re-rendering cannot swallow it.
  const activePointerIds = new Set<string>()
  let pendingOutsideClose = false
  let outsideCloseTimer: ReturnType<typeof setTimeout> | null = null
  // Snapshot of the controlled value and draft when an outside-close gesture
  // starts, so a Reset/Unapply or host unmount cannot write a stale draft into
  // the new state, while a host popover teardown can still flush the draft.
  let pendingValueSnapshot: string[] = []
  let pendingDraftSnapshot = ''
  let alive = true

  function cancelPendingOutsideClose(): void {
    pendingOutsideClose = false
    pendingValueSnapshot = []
    pendingDraftSnapshot = ''
    if (outsideCloseTimer !== null) {
      clearTimeout(outsideCloseTimer)
      outsideCloseTimer = null
    }
  }

  function markPendingOutsideClose(): void {
    if (!pendingOutsideClose) {
      pendingValueSnapshot = [...options.getValue()]
      pendingDraftSnapshot = options.getDraft()
    }
    pendingOutsideClose = true
  }

  function controlledValueChanged(): boolean {
    if (!pendingOutsideClose) {
      return false
    }
    // Compare element-wise: a parent re-render may pass a fresh array with the
    // same tags, which is not a state change and must not discard the draft.
    return !options.valuesEqual(options.getValue(), pendingValueSnapshot)
  }

  // Shared tail for both close paths: resolve the pending snapshot, reset the
  // pending state, close the panel, clear the draft, and report the empty
  // query. Returns the base and names to commit, or null when the close is
  // discarded or has no names.
  function takeOutsideCloseCommit(): { base: string[]; names: string[] } | null {
    const hadPending = pendingOutsideClose
    const discard = hadPending && controlledValueChanged()
    const rawDraft = hadPending ? pendingDraftSnapshot : options.getDraft()
    const base = hadPending ? pendingValueSnapshot : [...options.getValue()]
    cancelPendingOutsideClose()
    if (!options.isOpen()) {
      return null
    }
    options.closePanel()
    const names = options.draftNames(rawDraft)
    options.setDraft('')
    if (discard || !names.length) {
      return null
    }
    return { base, names }
  }

  function completeOutsideClose(): void {
    const commit = takeOutsideCloseCommit()
    if (!commit) {
      return
    }
    options.setValue(options.appendNames(commit.base, commit.names))
  }

  function flushPendingCommit(): void {
    if (!alive || !pendingOutsideClose) {
      return
    }
    // Flush a parent update queued by the triggering interaction before
    // deciding whether the snapshot is stale, then re-check in case the host
    // removed the field or resolved the close during that flush.
    flushSync()
    if (!alive || !pendingOutsideClose) {
      return
    }
    completeOutsideClose()
  }

  function flushPendingOutsideCloseOnDestroy(): void {
    if (!pendingOutsideClose) {
      return
    }
    const commit = takeOutsideCloseCommit()
    if (!commit) {
      return
    }
    options.emitOnDestroy(options.appendNames(commit.base, commit.names))
  }

  function finishPendingOutsideClose(): void {
    if (!alive || !pendingOutsideClose) {
      return
    }
    // Flush any parent update queued by the click handler before this
    // microtask so `controlledValueChanged` reads the post-handler prop.
    flushSync()
    if (!alive || !pendingOutsideClose) {
      return
    }
    completeOutsideClose()
  }

  function scheduleOutsideClose(): void {
    if (outsideCloseTimer !== null) {
      clearTimeout(outsideCloseTimer)
    }
    // Wait one task so the gesture's click has run on its original target
    // before this commit re-renders the caller.
    outsideCloseTimer = setTimeout(() => {
      outsideCloseTimer = null
      finishPendingOutsideClose()
    }, 0)
  }

  function pointerKey(event: PointerEvent): string {
    return typeof event.pointerId === 'number' ? String(event.pointerId) : 'pointer'
  }

  function clearActivePointers(): void {
    activePointerIds.clear()
  }

  function isPointerActive(): boolean {
    return activePointerIds.size > 0
  }

  // A focusout away from the field closes once no pointer gesture is holding
  // the press; keyboard Tab closes immediately.
  function requestOutsideClose(): void {
    if (!options.isOpen()) {
      return
    }
    if (isPointerActive() || pendingOutsideClose) {
      markPendingOutsideClose()
      return
    }
    completeOutsideClose()
  }

  // The outside press was a pointer gesture: hold the commit until its click
  // has landed on the pressed control.
  function deferOutsideClose(): void {
    if (options.isOpen()) {
      markPendingOutsideClose()
    }
  }

  function handleWindowPointerDown(event: PointerEvent): void {
    activePointerIds.add(pointerKey(event))
    options.cancelCaret()
  }

  function handleWindowPointerUp(event: PointerEvent): void {
    activePointerIds.delete(pointerKey(event))
    if (pendingOutsideClose) {
      scheduleOutsideClose()
    }
  }

  function handleWindowPointerCancel(): void {
    clearActivePointers()
    finishPendingOutsideClose()
  }

  function handleWindowClick(): void {
    if (!pendingOutsideClose) {
      return
    }
    // Wait a task so the click's own target handler (and its Svelte flush) has
    // run before deciding whether the pending snapshot is stale.
    scheduleOutsideClose()
  }

  function handleWindowKeyDown(): void {
    clearActivePointers()
  }

  function handleDocumentVisibilityChange(): void {
    clearActivePointers()
    if (document.visibilityState === 'hidden') {
      finishPendingOutsideClose()
    }
  }

  function handleWindowBlur(): void {
    clearActivePointers()
    options.cancelCaret()
    finishPendingOutsideClose()
  }

  onDestroy(() => {
    alive = false
    clearActivePointers()
    options.cancelCaret()
    flushPendingOutsideCloseOnDestroy()
  })

  return {
    isPointerActive,
    cancelPendingOutsideClose,
    requestOutsideClose,
    deferOutsideClose,
    flushPendingCommit,
    handleWindowClick,
    handleWindowPointerDown,
    handleWindowPointerUp,
    handleWindowPointerCancel,
    handleWindowKeyDown,
    handleDocumentVisibilityChange,
    handleWindowBlur,
  }
}
