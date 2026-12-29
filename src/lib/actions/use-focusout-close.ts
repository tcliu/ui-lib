// Pointerdown target tracking is a process-wide singleton shared by every
// focusout-close surface: one pointer gesture has one target, and the document
// capture listeners stay attached while at least one surface or overlay holds a
// tracking ref so a target that stops propagation still updates the latch. The
// latch clears on pointerup/click/keydown/pointercancel and is only read while
// a surface is open and handling a focusout.
let pointerDownTarget: Node | null = null
let pointerTargetTimer: ReturnType<typeof setTimeout> | null = null
let pointerTrackingRefs = 0
let pointerTrackingController: AbortController | null = null

function clearPointerDownTarget(): void {
  if (pointerTargetTimer !== null) {
    clearTimeout(pointerTargetTimer)
    pointerTargetTimer = null
  }
  pointerDownTarget = null
}

function schedulePointerTargetClear(): void {
  if (pointerTargetTimer !== null) clearTimeout(pointerTargetTimer)
  pointerTargetTimer = setTimeout(() => {
    pointerTargetTimer = null
    pointerDownTarget = null
  }, 0)
}

function handlePointerDown(event: PointerEvent): void {
  if (pointerTargetTimer !== null) {
    clearTimeout(pointerTargetTimer)
    pointerTargetTimer = null
  }
  pointerDownTarget = event.target instanceof Node ? event.target : null
}

function attachPointerTracking(): void {
  if (pointerTrackingController || typeof document === 'undefined') return
  const controller = new AbortController()
  pointerTrackingController = controller
  const { signal } = controller
  document.addEventListener('pointerdown', handlePointerDown, { capture: true, signal })
  // Keep the press target through the touch compatibility mouse/focus/click
  // sequence (which follows pointerup). A label activation can fire its
  // focusout after the click event, so the click also clears on the next task
  // rather than synchronously; keyboard interaction clears immediately.
  document.addEventListener('pointerup', schedulePointerTargetClear, { capture: true, signal })
  document.addEventListener('pointercancel', clearPointerDownTarget, { capture: true, signal })
  document.addEventListener('click', schedulePointerTargetClear, { signal })
  document.addEventListener('keydown', clearPointerDownTarget, { capture: true, signal })
}

function detachPointerTracking(): void {
  pointerTrackingController?.abort()
  pointerTrackingController = null
  clearPointerDownTarget()
}

/**
 * Retain the document pointerdown latch until the returned release runs; the
 * last release detaches every listener. Callers must release on unmount/close.
 */
export function acquirePointerTracking(): () => void {
  if (typeof document === 'undefined') return () => {}
  pointerTrackingRefs += 1
  if (pointerTrackingRefs === 1) attachPointerTracking()
  let released = false
  return () => {
    if (released) return
    released = true
    pointerTrackingRefs -= 1
    if (pointerTrackingRefs === 0) detachPointerTracking()
  }
}

/** Whether the active pointerdown landed inside the predicate's owned surface. */
export function isPointerInside(isInside: (node: Node) => boolean): boolean {
  return pointerDownTarget !== null && isInside(pointerDownTarget)
}
