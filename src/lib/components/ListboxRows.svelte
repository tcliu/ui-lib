<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import { fromAction } from 'svelte/attachments'
  import type { MatchedLabelParts } from '#lib/actions/option-index.js'

  // The option-row body of a listbox surface: the optional empty row and the
  // `role="option"` rows, without the panel container or its positioning. A
  // positioned panel (`ListboxPanel`) and the phone bottom sheet both render
  // the same rows, so row chrome, ids, registration, and the activedescendant
  // markup cannot drift between the two presentations.
  interface Props {
    // Id prefix for each row (`${idPrefix}-option-${index}`), matching the
    // panel id the trigger's `aria-controls`/`aria-activedescendant` points at.
    idPrefix: string
    optionRowClass: string
    // Inline geometry for interpolated owner sizes; the class carries the
    // static chrome either way.
    optionRowStyle?: string
    options: T[]
    /** Per-row highlight flags from the owner's listbox core (O(1) updates). */
    highlightFlags: boolean[]
    /** Whether a row is the committed value (`aria-selected`). */
    isActive: (option: T, index: number) => boolean
    onSelect: (option: T, index: number) => void
    /** Hover/focus moved the highlight to this row. */
    onActivate: (index: number) => void
    /** Register a row element so the owner can reveal the active row. */
    setOptionEl: (index: number, el: HTMLElement | null) => void
    emptyLabel?: string
    emptyRowClass?: string
    emptyRowStyle?: string
    activeClass: string
    idleClass: string
    optionKey?: (option: T, index: number) => string | number
    labelOf?: (option: T) => string
    matchParts?: (option: T) => MatchedLabelParts | null
    // Optional element rendered before the default label (e.g. a colour dot);
    // an `option` snippet still replaces the whole row content.
    leading?: Snippet<[T]>
    option?: Snippet<[T]>
  }

  let {
    idPrefix,
    optionRowClass,
    optionRowStyle,
    options,
    highlightFlags,
    isActive,
    onSelect,
    onActivate,
    setOptionEl,
    emptyLabel,
    emptyRowClass,
    emptyRowStyle,
    activeClass,
    idleClass,
    optionKey,
    labelOf,
    matchParts,
    leading,
    option,
  }: Props = $props()

  // Register each row's element with the owner so its listbox core can scroll
  // the active row into view (the row never receives focus). An action, not a
  // queried lookup, so the rows never traverse the DOM.
  function registerOption(node: HTMLElement, index: number) {
    let current = index
    setOptionEl(current, node)
    return {
      update(next: number) {
        if (next === current) return
        setOptionEl(current, null)
        current = next
        setOptionEl(current, node)
      },
      destroy() {
        setOptionEl(current, null)
      },
    }
  }
</script>

{#if emptyLabel && options.length === 0}
  <div role="presentation" class={emptyRowClass} style={emptyRowStyle}>{emptyLabel}</div>
{/if}
{#each options as entry, index (optionKey ? optionKey(entry, index) : index)}
  {const parts = $derived(matchParts?.(entry) ?? null)}
  <button
    type="button"
    id={`${idPrefix}-option-${index}`}
    role="option"
    tabindex="-1"
    aria-selected={isActive(entry, index)}
    {@attach fromAction(registerOption, () => index)}
    onpointerdown={event => event.preventDefault()}
    onclick={() => onSelect(entry, index)}
    onfocus={() => onActivate(index)}
    onmousemove={() => onActivate(index)}
    class={`${optionRowClass} ${highlightFlags[index] ? activeClass : idleClass}`}
    style={optionRowStyle}>
    {#if option}
      {@render option(entry)}
    {:else}
      {#if leading}
        {@render leading(entry)}
      {/if}
      <span class="min-w-0 truncate">
        {#if parts}
          {parts.before}<span class="font-semibold text-cyan-300">{parts.match}</span>{parts.after}
        {:else}
          {labelOf?.(entry) ?? ''}
        {/if}
      </span>
    {/if}
  </button>
{/each}
