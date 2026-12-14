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
    value = [],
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
</script>

<TagInput
  bind:inputRef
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
