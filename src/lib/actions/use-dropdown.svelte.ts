import { untrack } from 'svelte'
import { clickOutside } from './click-outside'
import { acquirePointerTracking, isPointerInside } from './use-focusout-close'

export interface DropdownOverlayHandle {
  /** Whether `node` lies in this overlay, its panel, or an overlay nested under it. */
  owns(node: Node | null): boolean
}

export interface UseDropdownOptions {
  /** Reactive accessor for whether the dropdown is currently open. */
  isOpen: () => boolean
  /** Called when a pointerdown lands outside the container and the optional panel. */
  onOutsideClick: (event: PointerEvent) => void
  /**
   * Called when Escape is pressed while open. Return `true` to defer (e.g.
   * when an open dialog should consume Escape first). The initializer handles
   * stopImmediatePropagation and preventDefault itself unless you return `true`;
   * returning `false`/undefined means "I handled it" and the event is consumed.
   * Escape is not closed by default — the caller closes inside this callback
   * (e.g. `close(false)` / `close()` + focus restore).
   */
  onEscape: (event: KeyboardEvent) => boolean | void
  /**
   * Called when focus leaves this overlay's entire owned surface, including
   * any nested overlay it owns. Omit to opt out.
   */
  onFocusOut?: () => void
  /**
   * Reactive accessor for the floating panel element. Clicks on it count as
   * "inside", so the panel can be portalled outside the container DOM tree
   * (see positionPanel) and still survive outside-click detection. Also
   * excluded from scroll-close so an open panel scrolling its own option
   * list does not dismiss itself.
   */
  panel?: () => HTMLElement | null
  /** Reactive accessor for the container the outside-click helper watches. */
  container: () => HTMLElement | null
  /**
   * Called when the trigger becomes hidden (out of viewport or clipped by
   * an ancestor scroll container) after a scroll while open. The panel is
   * portalled to `body`, so hiding avoids a detached floating panel.
   * Scrolling the panel's own list or an unrelated surface where the
   * trigger stays visible does not dismiss. Omit to opt out.
   */
  onScrollClose?: () => void
}

interface OverlayEntry {
  parent: OverlayEntry | null
  children: Set<OverlayEntry>
  elements: () => (HTMLElement | null | undefined)[]
  getOptions: () => UseDropdownOptions
}

// Open dropdown overlays form a stack: a nested panel (a field's date dialog
// or suggestion list inside a filter panel) opens on top of its owner, so the
// innermost overlay handles Escape first, and an owner treats its children's
// portalled surfaces as inside for outside-click and focusout checks. Keeping
// the ownership here means shared components never walk the DOM to discover a
// nested overlay.
const openOverlays: OverlayEntry[] = []
let overlayListenersAttached = false
let overlayController: AbortController | null = null
let releasePointerTracking: (() => void) | null = null

function overlayContains(entry: OverlayEntry, node: Node | null): boolean {
  if (!node) return false
  for (const element of entry.elements()) {
    if (element?.contains(node)) return true
  }
  for (const child of entry.children) {
    if (overlayContains(child, node)) return true
  }
  return false
}

function topOpenOverlay(): OverlayEntry | null {
  for (let index = openOverlays.length - 1; index >= 0; index--) {
    const entry = openOverlays[index]!
    if (entry.getOptions().isOpen()) return entry
  }
  return null
}

function handleOverlayEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  const entry = topOpenOverlay()
  if (!entry) return
  // Read the callback through the accessor so a swapped closure is not missed
  // until the next panel tick; handlers are stable `() => close()` closures in
  // this repo.
  if (entry.getOptions().onEscape?.(event)) return
  event.stopImmediatePropagation()
  event.preventDefault()
}

function handleOverlayFocusOut(event: FocusEvent): void {
  if (openOverlays.length === 0) return
  const target = event.target
  if (!(target instanceof Node)) return
  const candidates = openOverlays.filter(
    entry => entry.getOptions().onFocusOut && overlayContains(entry, target),
  )
  if (candidates.length === 0) return
  // Clicking non-focusable space reports a null relatedTarget, and a pointer
  // press inside an owned surface may hand focus to another control there
  // before document.activeElement settles. Keep open each overlay whose own
  // owned surface holds the pointer, so a focus hand-off within a panel never
  // dismisses it while clicking a parent panel's dead space still dismisses a
  // focused nested child.
  const pointerInside = new Set<OverlayEntry>()
  for (const entry of candidates) {
    if (isPointerInside(node => overlayContains(entry, node))) {
      pointerInside.add(entry)
    }
  }
  queueMicrotask(() => {
    if (openOverlays.length === 0) return
    const active = document.activeElement
    // Close topmost first so a nested surface releases before its owner.
    for (let index = candidates.length - 1; index >= 0; index--) {
      const entry = candidates[index]!
      if (!openOverlays.includes(entry) || !entry.getOptions().isOpen()) continue
      if (pointerInside.has(entry)) continue
      if (overlayContains(entry, active)) continue
      entry.getOptions().onFocusOut?.()
    }
  })
}

function attachOverlayListeners(): void {
  if (overlayListenersAttached) return
  releasePointerTracking = acquirePointerTracking()
  overlayController = new AbortController()
  const { signal } = overlayController
  window.addEventListener('keydown', handleOverlayEscape, { capture: true, signal })
  document.addEventListener('focusout', handleOverlayFocusOut, { capture: true, signal })
  overlayListenersAttached = true
}

function detachOverlayListeners(): void {
  if (!overlayListenersAttached) return
  overlayController?.abort()
  overlayController = null
  releasePointerTracking?.()
  releasePointerTracking = null
  overlayListenersAttached = false
}

function registerOverlay(entry: OverlayEntry): void {
  // Parentage comes from DOM containment when possible, so opening a sibling
  // overlay in between never re-parents a nested one under the sibling.
  const container = entry.getOptions().container()
  let parent: OverlayEntry | null = null
  if (container) {
    for (let index = openOverlays.length - 1; index >= 0; index--) {
      const candidate = openOverlays[index]!
      if (overlayContains(candidate, container)) {
        parent = candidate
        break
      }
    }
  }
  entry.parent = parent
  parent?.children.add(entry)
  openOverlays.push(entry)
  attachOverlayListeners()
}

function unregisterOverlay(entry: OverlayEntry): void {
  const index = openOverlays.indexOf(entry)
  if (index >= 0) {
    openOverlays.splice(index, 1)
  }
  // Re-home still-open children so an earlier sibling closing cannot orphan
  // the ownership chain of a nested overlay that opened before its teardown.
  for (const child of entry.children) {
    child.parent = entry.parent
    entry.parent?.children.add(child)
  }
  entry.children.clear()
  entry.parent?.children.delete(entry)
  entry.parent = null
  if (openOverlays.length === 0) {
    detachOverlayListeners()
  }
}

/**
 * Shared open/close lifecycle for dropdown-style menus. Wires outside-click
 * dismissal, a window-level Escape
 * capture, and (optionally) scroll-close while the dropdown is open. Call
 * once per component:
 *
 *   useDropdown(() => ({ isOpen: () => open, panel: () => panelRef, ... }))
 *
 * The initializer registers its own `$effect` internally, so the `.svelte.ts`
 * filename is required — it scopes `$effect` to the importing component.
 * The caller still owns its own initial focus effect because each surface
 * focuses a different element on open (first item, input, etc.).
 */
export function useDropdown(get: () => UseDropdownOptions): DropdownOverlayHandle {
  const entry: OverlayEntry = {
    parent: null,
    children: new Set(),
    elements: () => {
      const options = get()
      return [options.container(), options.panel?.()]
    },
    getOptions: get,
  }
  // Outside-click include must track the portalled panel ref. The panel
  // mounts inside {#if open}, so the initial include may be null; a
  // sibling effect keeps the action current when the ref resolves.
  let clickAction: ReturnType<typeof clickOutside> | null = null

  // Register the open overlay on the shared stack; Escape dispatch and nested
  // ownership read this stack, never the DOM tree.
  $effect(() => {
    const { isOpen } = get()
    if (!isOpen()) return
    // Registration scans sibling overlays for DOM containment; keep those
    // other components' refs out of this effect's dependency set.
    untrack(() => registerOverlay(entry))
    return () => unregisterOverlay(entry)
  })

  $effect(() => {
    const { isOpen, panel } = get()
    if (!isOpen() || !clickAction) return
    if (!panel) return
    const currentPanel = panel()
    // Read handler via accessor so a swapped closure is not missed until the
    // next panel tick; handlers are stable `() => close()` in this repo but
    // the accessor keeps the generic helper correct.
    clickAction.update({
      enabled: true,
      handler: get().onOutsideClick,
      include: currentPanel ? [currentPanel] : [],
      includeTarget: target => overlayContains(entry, target),
    })
  })

  $effect(() => {
    const { isOpen, onOutsideClick, panel, container, onScrollClose } = get()

    if (!isOpen()) {
      return
    }

    const host = container()
    if (!host) return

    const include = panel ? [panel()] : []
    clickAction = clickOutside(host, {
      enabled: true,
      handler: onOutsideClick,
      include,
      includeTarget: target => overlayContains(entry, target),
    })

    function isHostHidden(host: HTMLElement): boolean {
      if (!host.isConnected) return true
      if (typeof host.checkVisibility === 'function') {
        // A throwing checkVisibility is inconclusive; fall through to the
        // rect/geometry checks below rather than swallowing the error.
        let visible: boolean | null = null
        try {
          visible = host.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })
        } catch {
          visible = null
        }
        if (visible === false) return true
      }
      const rect = host.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return true
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth)
        return true
      let el: HTMLElement | null = host.parentElement
      while (el) {
        const style = getComputedStyle(el)
        const overflow = `${style.overflow}${style.overflowX}${style.overflowY}`
        if (/(auto|scroll|hidden|clip)/.test(overflow)) {
          const parentRect = el.getBoundingClientRect()
          if (
            rect.bottom < parentRect.top ||
            rect.top > parentRect.bottom ||
            rect.right < parentRect.left ||
            rect.left > parentRect.right
          ) {
            return true
          }
        }
        el = el.parentElement
      }
      return false
    }

    let pendingFrame: number | null = null
    function handleScroll(event: Event) {
      if (!get().isOpen()) return
      const target = event.target
      const panelEl = get().panel?.()
      if (target instanceof Node && panelEl?.contains(target)) return
      // Defer the visibility check until after scroll layout, but keep only the
      // latest frame so a scroll burst queues one callback instead of one per
      // event (and teardown can cancel it).
      if (pendingFrame !== null) cancelAnimationFrame(pendingFrame)
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = null
        if (!get().isOpen()) return
        const hostEl = get().container()
        if (!hostEl) return
        if (isHostHidden(hostEl)) {
          get().onScrollClose?.()
        }
      })
    }
    const scrollController = new AbortController()
    if (onScrollClose) {
      window.addEventListener('scroll', handleScroll, {
        capture: true,
        passive: true,
        signal: scrollController.signal,
      })
    }

    return () => {
      clickAction?.destroy()
      clickAction = null
      scrollController.abort()
      if (pendingFrame !== null) cancelAnimationFrame(pendingFrame)
    }
  })

  return {
    owns(node: Node | null): boolean {
      return overlayContains(entry, node)
    },
  }
}
