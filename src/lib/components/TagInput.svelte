<script module lang="ts">
  export {
    TAG_INPUT_RATIOS,
    type TagInputRatios,
    type TagInputRatioOverrides,
  } from './tag-input-ratios'
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import Button from '#lib/components/Button.svelte'
  import Chip from '#lib/components/Chip.svelte'
  import ListboxPanel from '#lib/components/ListboxPanel.svelte'
  import TextInput from '#lib/components/TextInput.svelte'
  import CloseIcon from '#lib/icons/CloseIcon.svelte'
  import { DEFAULT_CHIP_PANEL_CLASS } from '#lib/dropdown-chrome.js'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import type { SizeInput } from '#lib/size-scale.js'
  import { useTagInputAppearance } from './use-tag-input-appearance.svelte'
  import { useTagInputController } from './use-tag-input-controller.svelte'
  import type { ClearableProps } from './clearable-props'
  import type { TagInputRatioOverrides } from './tag-input-ratios'

  interface Props extends ClearableProps<string[]> {
    value?: string[]
    options?: string[]
    onChange?: (next: string[]) => void
    // Called with the current draft on every keystroke, so a caller can supply
    // externally filtered (e.g. async) `options`.
    onQueryChange?: (query: string) => void
    // Accessible name for the entry; the placeholder stays a hint, and an
    // external `<label for={id}>` may name it instead.
    ariaLabel?: string
    placeholder?: string
    disabled?: boolean
    // Stretches the tag row to fill its container; the entry fills the row.
    fullWidth?: boolean
    id?: string
    // Bindable native input element.
    inputRef?: HTMLInputElement | null
    size?: SizeInput
    // Partial override of the container's metric ratios (font, both paddings,
    // gap, the entry's intrinsic width and caret-line floor, and the clear
    // cross's button, gutter, and slot); omitted keys keep the shared defaults.
    // The line box follows `font`, the clear inset follows `padX`, and the clear
    // defaults ride `TextInput`'s clearable design.
    ratios?: TagInputRatioOverrides
    chipClass?: string | ((tag: string) => string)
    // Colour classes per tag when `chipClass` is not given; replaces the
    // built-in palette.
    palette?: readonly string[]
    // Inline style per tag for the chip (the caller owns the colour
    // treatment); the chip's own metrics stay with the shared component.
    chipStyle?: (tag: string) => string | undefined
    // Inline style for the dot that precedes the option label in the
    // suggestion panel; the dot itself is the shared component's, so only
    // its colour is the caller's.
    optionDotStyle?: (tag: string) => string | undefined
    chip?: Snippet<[tag: string, remove: () => void]>
    option?: Snippet<[tag: string]>
    // The cross belongs with the tags, so `clearPlacement` `auto` overlays
    // the box's own right edge; an explicit `outside` sits after the box as
    // a sibling instead.
  }

  let {
    value = [],
    defaultValue,
    options = [],
    onChange,
    onQueryChange,
    ariaLabel,
    placeholder = '',
    disabled = false,
    fullWidth = false,
    id,
    inputRef = $bindable(null),
    size = 'md',
    ratios,
    chipClass,
    palette,
    chipStyle,
    optionDotStyle,
    chip,
    option,
    clearable = false,
    clearLabel,
    clearPlacement = 'auto',
    onClear,
  }: Props = $props()

  const i18n = getI18nContext()
  let uid = $props.id()
  const listboxId = `${uid}-tag-suggestions`

  // The field keeps the template-bound state; the composables own appearance
  // derivation and the interaction/listbox/dismissal machines.
  let draft = $state('')
  let open = $state(false)
  let containerRef = $state<HTMLDivElement | null>(null)
  let panelRef = $state<HTMLDivElement | null>(null)

  const view = useTagInputAppearance({
    size: () => size,
    ratios: () => ratios,
    chipClass: () => chipClass,
    palette: () => palette,
    chipStyle: () => chipStyle,
    clearable: () => clearable,
    clearPlacement: () => clearPlacement,
    defaultValue: () => defaultValue,
    value: () => value,
    disabled: () => disabled,
    fullWidth: () => fullWidth,
    clearLabel: () => clearLabel,
    ariaLabel: () => ariaLabel,
    placeholder: () => placeholder,
  })

  const controller = useTagInputController({
    listboxId,
    value: () => value,
    writeValue: next => {
      value = next
      onChange?.([...next])
    },
    emitValue: next => onChange?.([...next]),
    options: () => options,
    defaultValue: () => defaultValue,
    disabled: () => disabled,
    onClear: () => onClear,
    notifyQuery: query => onQueryChange?.(query),
    inputRef: () => inputRef,
    draft: () => draft,
    setDraftState: next => {
      draft = next
    },
    open: () => open,
    setOpen: next => {
      open = next
    },
    containerRef: () => containerRef,
    panelRef: () => panelRef,
  })

  export function focus(): void {
    controller.focus()
  }

  export function flushPendingCommit(): void {
    controller.flushPendingCommit()
  }
</script>

<svelte:window
  onclickcapture={controller.handleWindowClick}
  onpointerdowncapture={controller.handleWindowPointerDown}
  onpointerupcapture={controller.handleWindowPointerUp}
  onpointercancelcapture={controller.handleWindowPointerCancel}
  onkeydowncapture={controller.handleWindowKeyDown}
  onblur={controller.handleWindowBlur} />
<svelte:document onvisibilitychange={controller.handleDocumentVisibilityChange} />

{#snippet closeIcon()}
  <CloseIcon />
{/snippet}
{#snippet clearControl()}
  <!-- Ghost keeps the cross unobtrusive; it rides the shared clear design (a
       trimmed button box inside its reserved slot) so the tag row's cross
       matches a text field's at every size. -->
  <Button
    variant="ghost"
    size={view.clearMetrics.button}
    icon={closeIcon}
    ariaLabel={view.resolvedClearLabel}
    preventFocusSteal
    onClick={controller.handleClear}
    className="size-[var(--clear-box)] shrink-0" />
{/snippet}
{#snippet tagChip(tag: string, index: number)}
  {#if chip}
    {@render chip(tag, () => controller.removeAt(index))}
  {:else}
    <Chip
      label={tag}
      chipClass={view.resolveChipClass(tag)}
      style={view.chipInlineStyle(tag)}
      size={size}
      removable
      removeLabel={i18n.t('tagInput.remove', { name: tag })}
      onRemove={() => controller.removeAt(index)}
      {disabled}
      removeButtonClass="rounded-full p-[var(--tag-remove-pad)] opacity-60 transition-opacity outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none" />
  {/if}
{/snippet}
{#snippet fieldBox()}
  <div
    bind:this={containerRef}
    data-tag-input-box
    data-escape-capture={open ? '' : null}
    style={view.boxStyle}
    class={`rounded-[var(--tag-radius)] border border-slate-700 bg-slate-950 px-[var(--tag-pad-x)] py-[var(--tag-pad-y)] transition outline-none focus-within:border-cyan-500 motion-reduce:transition-none${fullWidth ? ' w-full min-w-0' : ''}${view.insideField ? ' relative' : ''}`}>
    <div class="flex flex-wrap items-center gap-[var(--tag-gap)]">
      {#each value as tag, index (`${tag.toLowerCase()}-${index}`)}
        {@render tagChip(tag, index)}
      {/each}
      <TextInput
        bind:inputRef
        bind:value={draft}
        id={id}
        {size}
        variant="embedded"
        className="min-w-[var(--tag-input-min-w)] flex-1 text-[length:var(--tag-font)] leading-[var(--tag-line)] text-slate-100 placeholder:text-slate-500"
        placeholder={view.resolvedPlaceholder}
        {disabled}
        role="combobox"
        ariaLabel={view.resolvedAriaLabel}
        aria-expanded={open && controller.suggestions.length > 0}
        aria-controls={open && controller.suggestions.length > 0 ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && controller.suggestions.length > 0
          ? `${listboxId}-option-${controller.activeIndex}`
          : undefined}
        autocomplete="off"
        onfocus={controller.handleFieldFocus}
        onblur={controller.handleFieldBlur}
        onclick={controller.handleFieldClick}
        oninput={controller.handleFieldInput}
        onkeydown={controller.handleKeydown} />
    </div>
    {#if view.clearInside}
      <!-- Overlays the box's own right edge, anchored to the first tag row (not
        the box's height) so wrapping tags never move it; the flex centers the
        button in that row, and the reserved gutter keeps chips clear of it on
        every row. -->
      <span
        class="absolute right-[var(--clear-inset)] flex items-center"
        style={`top:var(--tag-pad-y);height:${view.clearRowHeight}`}>
        {@render clearControl()}
      </span>
    {/if}
  </div>
{/snippet}
{#if view.outsideField}
  <!-- The chips own the box content, so the clear sits after it as a sibling
    (like the dropdown surfaces), anchored to the box's first row. Only the
    button toggles with the value, but its slot is reserved even while empty (an
    inert spacer the size of the cross) so the input keeps the same width empty
    and filled. -->
  <div class={`flex items-start${fullWidth ? ' w-full min-w-0' : ''}`} style={view.outsideRowStyle}>
    <div class="min-w-0 flex-1">{@render fieldBox()}</div>
    {#if view.showClear}
      <span
        class="inline-flex items-center"
        style={`margin-top:calc(var(--tag-pad-y) + 1px);height:${view.clearRowHeight}`}>
        {@render clearControl()}
      </span>
    {:else}
      <span
        aria-hidden="true"
        class="h-[var(--clear-box)] w-[var(--clear-box)] shrink-0"
        style="margin-top:calc(var(--tag-pad-y) + 1px)"></span>
    {/if}
  </div>
{:else}
  {@render fieldBox()}
{/if}
{#snippet panelOption(tag: string)}
  {#if option}
    {@render option(tag)}
  {/if}
{/snippet}
{#snippet panelLeading(tag: string)}
  {const dotStyle = $derived(optionDotStyle?.(tag))}
  {#if dotStyle}
    <span class="size-[var(--tag-dot)] shrink-0 rounded-full" style={dotStyle}></span>
  {/if}
{/snippet}
{#if open && controller.suggestions.length > 0}
  <ListboxPanel
    bind:panelEl={panelRef}
    id={listboxId}
    ariaLabel={i18n.t('tagInput.suggestions')}
    panelClass={DEFAULT_CHIP_PANEL_CLASS}
    gap={view.panelGap}
    optionRowClass="flex w-full cursor-pointer items-center gap-[var(--tag-option-gap)] rounded-[var(--tag-option-radius)] px-[var(--tag-pad-x)] py-[var(--tag-pad-y)] text-left text-[length:var(--tag-font)] leading-[var(--tag-line)] transition-none outline-none"
    panelStyle={view.style}
    optionRowStyle={view.style}
    options={controller.suggestions}
    highlightFlags={controller.highlightFlags}
    isActive={(_tag, index) => index === controller.activeIndex}
    onSelect={tag => controller.addSuggestion(tag)}
    onActivate={index => controller.selectOption(index)}
    setOptionEl={controller.setOptionEl}
    getTrigger={() => containerRef}
    getOpen={() => open}
    activeClass="bg-slate-800 text-cyan-200"
    idleClass="text-slate-300 hover:bg-slate-800 hover:text-cyan-200 focus:bg-slate-800 focus:text-cyan-200"
    optionKey={tag => tag.toLowerCase()}
    labelOf={tag => tag}
    matchParts={tag => controller.labelParts(tag)}
    leading={optionDotStyle ? panelLeading : undefined}
    option={option ? panelOption : undefined} />
{/if}
