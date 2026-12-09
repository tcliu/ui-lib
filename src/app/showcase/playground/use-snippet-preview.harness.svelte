<script lang="ts">
  import { onMount } from 'svelte'
  import { SnippetPreview } from './use-snippet-preview.svelte'

  interface Props {
    seed: string
    scope?: Record<string, unknown>
    // Hands the instance to the test. It is built during component init so the
    // class registers its effects and teardown with this harness.
    ready: (preview: SnippetPreview) => void
  }

  let { seed, scope = {}, ready }: Props = $props()

  const preview = new SnippetPreview({ getSeed: () => seed, getScope: () => scope })
  // Read the prop inside the mount closure so its initial value is not captured.
  onMount(() => ready(preview))
</script>
