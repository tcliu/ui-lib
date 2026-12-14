// Show-code source for the SearchInput demo section. Pure string building over
// the playground form state: the section regenerates the editor text from this,
// so the editor always shows the markup behind the demo above.
import {
  boolAttrLine,
  enumAttrLine,
  escapeAttr,
  sizeAttrLine,
  textAttrLine,
  type TriState,
} from '#showcase/playground/snippet-build.js'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { SearchInputRatioOverrides } from '#lib/components/SearchInput.svelte'

export interface SearchInputSnippetState {
  ariaLabel: Staged<string>
  // Bound query, seeded as script-local state (like the stage size) so the
  // snippet text tracks value edits instead of hiding the value in scope.
  query: Staged<string>
  placeholder: Staged<string>
  size: Staged<string>
  ratios: Staged<SearchInputRatioOverrides>
  wrapperClass: Staged<string>
  inputClass: Staged<string>
  className: Staged<string>
  id: Staged<string>
  name: Staged<string>
  disabled: Staged<TriState>
  required: Staged<TriState>
  readonly: Staged<TriState>
  clearable: Staged<TriState>
  clearLabel: Staged<string>
  clearPlacement: Staged<string>
  defaultValue: Staged<string>
  hideOutline: Staged<TriState>
  fullWidth: Staged<TriState>
  textAlign: Staged<string>
  variant: Staged<string>
}

export const STYLED_WRAPPER = 'rounded-lg border border-cyan-500/40 p-2'
export const STYLED_INPUT =
  'w-56 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 pl-7 text-sm text-cyan-200 outline-none focus-visible:border-cyan-500'

export function buildSearchInputSnippet(state: SearchInputSnippetState): string {
  const { ariaLabel, query, placeholder, size, ratios, wrapperClass, inputClass, className, id, name, disabled, required, readonly, clearable, clearLabel, clearPlacement, defaultValue, hideOutline, fullWidth, textAlign, variant } = state
  const lines = [
    '<script>',
    // JSON.stringify keeps the literal valid no matter what the query holds.
    `  let query = $state(${JSON.stringify(query.value)})`,
    '</script>',
    // A custom label renders as a literal while its eye is on; otherwise the
    // control reads the scope label, so the scope ref stands in.
    ...(ariaLabel.on && ariaLabel.value
      ? [`<SearchInput bind:value={query} ariaLabel="${escapeAttr(ariaLabel.value)}" onkeydown={handleKeydown}`]
      : ['<SearchInput bind:value={query} ariaLabel={applyLabel} onkeydown={handleKeydown}']),
    ...textAttrLine('placeholder', placeholder),
    // Enum rows prefill their component default in the Value column; the
    // builder omits the default so Show-code stays minimal.
    ...sizeAttrLine(size),
    ...ratiosAttrLine(ratios),
    ...textAttrLine('wrapperClass', wrapperClass),
    ...textAttrLine('inputClass', inputClass),
    ...textAttrLine('className', className),
    ...textAttrLine('id', id),
    ...textAttrLine('name', name),
    ...boolAttrLine('disabled', disabled, 'no'),
    ...boolAttrLine('required', required, 'no'),
    ...boolAttrLine('readonly', readonly, 'no'),
    ...boolAttrLine('clearable', clearable, 'no'),
    ...textAttrLine('clearLabel', clearLabel),
    ...enumAttrLine('clearPlacement', clearPlacement, 'auto'),
    ...textAttrLine('defaultValue', defaultValue),
    ...boolAttrLine('hideOutline', hideOutline, 'no'),
    ...boolAttrLine('fullWidth', fullWidth, 'no'),
    ...textAttrLine('textAlign', textAlign),
    ...enumAttrLine('variant', variant, 'bordered'),
    '/>',
    `<span class="text-sm text-slate-400">value: {query || '—'}</span>`,
  ]
  return lines.join('\n')
}
