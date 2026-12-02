import type { Listbox } from './use-listbox.svelte'

export interface ListboxSelectionSyncConfig<T> {
  /** Reactive accessor for the caller-owned open state. */
  isOpen: () => boolean
  /** The visible options, already filtered by the caller. */
  options: () => readonly T[]
  /** Called when the list identity changes; default resets the highlight. */
  onOptionsChange?: () => void
  /** Gate the reset/sync only; the clamp still follows `isOpen`. Default true. */
  syncWhen?: () => boolean
}

export interface ListboxSelectionSync {
  /** Mark the current list as seen, so opening does not reset a selection the
   *  caller just made (call after `syncToActive` in `openPanel`). */
  markCurrent(): void
}

/**
 * Keep a listbox's highlight in step with its visible options: reset to the top
 * (or run a surface's own sync) when the list identity changes, and clamp when
 * it shrinks so `aria-activedescendant` never dangles. The caller keeps its open
 * state, filtering, and value commit.
 */
export function useListboxSelectionSync<T>(
  listbox: Listbox<T>,
  config: ListboxSelectionSyncConfig<T>,
): ListboxSelectionSync {
  // The caller-visible list is replaced, not mutated, so an identity check
  // catches a filter pass or an options swap exactly once.
  let lastSeen: readonly T[] | null = null

  $effect(() => {
    if (!config.isOpen() || (config.syncWhen && !config.syncWhen())) return
    const options = config.options()
    if (lastSeen !== options) {
      lastSeen = options
      if (config.onOptionsChange) {
        config.onOptionsChange()
      } else {
        listbox.selection.reset()
      }
    }
  })

  $effect(() => {
    if (!config.isOpen()) return
    listbox.selection.clamp(config.options().length)
  })

  return {
    markCurrent() {
      lastSeen = config.options()
    },
  }
}
