<script lang="ts">
  import { positionPanel } from '#lib/position-panel.svelte.js'

  interface Props {
    open: boolean
    align?: 'left' | 'center' | 'right'
    autoPlace?: boolean
    gap?: number
    presentation?: 'anchored' | 'sheet'
  }

  let { open, align = 'left', autoPlace = true, gap, presentation = 'anchored' }: Props = $props()
  let trigger = $state<HTMLElement | null>(null)
  let panel = $state<HTMLElement | null>(null)

  export function getPanel(): HTMLElement | null {
    return panel
  }
</script>

<button type="button" data-trigger bind:this={trigger}>trigger</button>
<div
  data-panel
  bind:this={panel}
  {@attach positionPanel(() => ({ getTrigger: () => trigger, getOpen: () => open, align, autoPlace, gap, presentation }))}>
  panel
</div>
