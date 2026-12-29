<script lang="ts">
  import TagInput from './TagInput.svelte'
  import type { SizeInput } from '#lib/size-scale.js'

  interface Props {
    value?: string[]
    options?: string[]
    disabled?: boolean
    id?: string
    size?: SizeInput
    palette?: readonly string[]
    chipClass?: string | ((tag: string) => string)
    chipStyle?: (tag: string) => string | undefined
    optionDotStyle?: (tag: string) => string | undefined
    ariaLabel?: string
    placeholder?: string
    onQueryChange?: (query: string) => void
    onChange?: (next: string[]) => void
  }

  let {
    value = $bindable([]),
    options = [],
    disabled = false,
    id,
    size = 'md',
    palette,
    chipClass,
    chipStyle,
    optionDotStyle,
    ariaLabel,
    placeholder,
    onQueryChange,
    onChange,
  }: Props = $props()

  let inputRef = $state<HTMLInputElement | null>(null)
  let tagRef = $state<{ flushPendingCommit: () => void } | null>(null)
  let queuedValue = $state<string[] | null>(null)

  $effect(() => {
    if (queuedValue !== null) {
      value = queuedValue
    }
  })

  export function setValue(next: string[]): void {
    value = next
  }

  export function queueValue(next: string[]): void {
    queuedValue = next
  }

  export function flushPendingCommit(): void {
    tagRef?.flushPendingCommit()
  }
</script>

<TagInput
  bind:inputRef
  bind:this={tagRef}
  {value}
  {options}
  {disabled}
  {id}
  {size}
  {palette}
  {chipClass}
  {chipStyle}
  {optionDotStyle}
  {ariaLabel}
  {placeholder}
  {onQueryChange}
  {onChange} />
<span data-testid="ref-id">{inputRef?.id ?? ''}</span>
