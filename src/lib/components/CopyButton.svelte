<script lang="ts">
  import Button from './Button.svelte'
  import CopyIcon from '#lib/icons/CopyIcon.svelte'
  import { getI18nContext } from '#lib/i18n/store.svelte.js'
  import { copyToClipboard } from './copy-to-clipboard'
  import type { SizeInput } from '#lib/size-scale.js'

  const i18n = getI18nContext()

  interface Props {
    value: string
    size?: SizeInput
    ariaLabel?: string
    tooltip?: string
    className?: string
  }

  let {
    value,
    size = 'md',
    ariaLabel,
    tooltip,
    className = 'bg-transparent text-slate-400 hover:text-cyan-300',
  }: Props = $props()

  // Derived (not read inline) so a locale switch re-resolves the labels.
  const resolvedAriaLabel = $derived(ariaLabel ?? i18n.t('copy.toClipboard'))
  const resolvedTooltip = $derived(tooltip ?? i18n.t('common.copy'))

  function handleCopy(event: MouseEvent): void {
    event.preventDefault()
    event.stopPropagation()
    void copyToClipboard(value, {
      copied: i18n.t('editor.toast.copied'),
      failed: i18n.t('editor.toast.copyFailed'),
    })
  }
</script>

{#snippet copyGlyph()}<CopyIcon />{/snippet}

<Button
  variant="ghost"
  {size}
  ariaLabel={resolvedAriaLabel}
  tooltip={resolvedTooltip}
  onClick={handleCopy}
  onKeyDown={event => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
  }}
  {className}
  icon={copyGlyph} />
