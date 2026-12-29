<script lang="ts">
  import { useDropdown, type DropdownOverlayHandle } from './use-dropdown.svelte.js'

  interface Props {
    id: string
    log: string[]
  }

  let { id, log }: Props = $props()
  let open = $state(false)
  let container = $state<HTMLDivElement | null>(null)
  let panel = $state<HTMLDivElement | null>(null)

  const handle = useDropdown(() => ({
    isOpen: () => open,
    container: () => container,
    panel: () => panel,
    onOutsideClick: () => {},
    onEscape: () => {
      log.push(`escape:${id}`)
    },
    onFocusOut: () => {
      log.push(`focusout:${id}`)
    },
  }))

  export function setOpen(next: boolean): void {
    open = next
  }

  export function getHandle(): DropdownOverlayHandle {
    return handle
  }

  export function containerElement(): HTMLDivElement | null {
    return container
  }

  export function panelElement(): HTMLDivElement | null {
    return panel
  }
</script>

<div data-overlay-probe={id} bind:this={container}>
  {#if open}
    <div data-overlay-panel={id} bind:this={panel}>
      <button type="button" data-overlay-button={id}>action {id}</button>
    </div>
  {/if}
</div>
