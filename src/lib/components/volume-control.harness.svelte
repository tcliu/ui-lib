<script lang="ts">
  import { untrack } from 'svelte'
  import VolumeControl from './VolumeControl.svelte'

  let { initial = 0.4, disabled = false } = $props()

  let value = $state(untrack(() => initial))

  export function getValue() {
    return value
  }
</script>

<VolumeControl
  value={value}
  ariaLabel="Volume"
  muteLabel="Mute"
  unmuteLabel="Unmute"
  {disabled}
  onValueChange={next => (value = next)} />
