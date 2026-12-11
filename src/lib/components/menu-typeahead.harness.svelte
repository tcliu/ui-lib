<script lang="ts">
  import Menu from './Menu.svelte'

  interface Item {
    id: string
    label: string
    disabled?: boolean
  }

  let {
    items,
    onSelect,
    searchable = true,
    itemRole = 'menuitem',
    itemChecked,
  }: {
    items: Item[]
    onSelect: (index: number) => void
    searchable?: boolean
    itemRole?: 'menuitem' | 'menuitemradio'
    itemChecked?: (entry: Item) => boolean
  } = $props()

  const itemLabel = $derived(searchable ? (entry: Item) => entry.label : undefined)
  const disabledOf = $derived((entry: Item) => entry.disabled ?? false)
</script>

<Menu
  {items}
  itemKey={entry => entry.id}
  {onSelect}
  ariaLabel="Actions"
  {itemLabel}
  {itemRole}
  {itemChecked}
  itemDisabled={disabledOf}>
  {#snippet icon()}
    <span>menu</span>
  {/snippet}
  {#snippet item(entry)}
    <span>{entry.label}</span>
  {/snippet}
</Menu>
