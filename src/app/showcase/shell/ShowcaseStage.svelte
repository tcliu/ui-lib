<script lang="ts">
  import type { Snippet } from 'svelte'
  import { STAGE_PANE, STAGE_ROW, STAGE_ROW_FILL } from './resizable-stage'

  // A static demo stage: the demo fills a bounded pane whose size comes from
  // `paneClass`. The width-resizable variant had no caller, so the stage is
  // handle-free and owns no width state.
  interface Props {
    paneClass?: string
    // Fill the stage's parent at every width, for a tabbed Demo pane that
    // bounds the stage; the default stage only fills on phones.
    fill?: boolean
    children: Snippet
  }

  let { paneClass = '', fill = false, children }: Props = $props()
  const rowClass = $derived(fill ? STAGE_ROW_FILL : STAGE_ROW)
</script>

<div class={rowClass}>
  <div class={`${STAGE_PANE} ${paneClass}`}>
    {@render children()}
  </div>
</div>
