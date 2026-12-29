export type ClickOutsideOptions = {
  enabled?: boolean
  handler: (event: PointerEvent) => void
  include?: Array<HTMLElement | null | undefined>
  /**
   * Additional containment predicate for portalled/nested surfaces whose
   * elements live outside the host subtree. Read per event so an overlay can
   * consult its live children registry without rebinding the action.
   */
  includeTarget?: (target: Node) => boolean
}

export function clickOutside(node: HTMLElement, options: ClickOutsideOptions | (() => void)) {
  const getOptions = (): ClickOutsideOptions => (typeof options === 'function' ? { handler: options } : options)

  function handlePointerDown(event: PointerEvent) {
    const { enabled = true, handler, include = [], includeTarget } = getOptions()
    if (!enabled) return
    const target = event.target as Node
    if (node.contains(target)) return
    for (const extra of include) {
      if (extra?.contains(target)) return
    }
    if (includeTarget?.(target)) return
    handler(event)
  }

  const controller = new AbortController()
  document.addEventListener('pointerdown', handlePointerDown, { capture: true, signal: controller.signal })

  return {
    update(newOptions: ClickOutsideOptions | (() => void)) {
      options = newOptions
    },
    destroy() {
      controller.abort()
    },
  }
}
