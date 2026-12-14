// The prop groups shared by the text-field family — TextInput and the
// composites that wrap it — plus SelectDropdown and the date fields, so a new
// knob is declared once instead of copy-pasted per component (see
// `clearable-props.ts` and `input-chrome.ts` for the same pattern).

import type { SizeInput } from '#lib/size-scale.js'
import type { TextAlign } from './input-chrome'

export interface FieldChromeProps<R = unknown> {
  // Control scale; numbers are icon-scale pixels interpolated between the size
  // steps.
  size?: SizeInput
  // Partial override of the field's metric ratios; omitted keys keep the shared
  // defaults.
  ratios?: R
  // Chrome variant: `bordered` (default) keeps the shared box; `embedded` drops
  // the border, surface, and focus styles for a field inside another surface
  // (`TextInput`'s embedded base leaves the font and padding to the caller too).
  variant?: 'bordered' | 'embedded'
  // Drops the bordered chrome's outline while keeping its surface, metrics, and
  // text rules.
  hideOutline?: boolean
  // Stretches the field to its container's width, for a field placed in a flex
  // or grid row instead of a block column; a date field trades its
  // pattern-hugging width for it.
  fullWidth?: boolean
}

// The text-entry contract every single-line text field shares; a field with a
// native `HTMLInputAttributes` base omits `value`, `placeholder`, and
// `aria-label` there so this group owns them. `ariaLabel` is optional so a
// field named by an external label may omit it; a control that requires a name
// re-declares it as required.
export interface TextEntryProps {
  // The field's text value (bindable at the call site).
  value: string
  // Accessible name for the control; a field with an external `<label>` may
  // omit it.
  ariaLabel?: string
  // Placeholder shown while the value is empty.
  placeholder?: string
  // Text alignment of the value and placeholder. `start`/`end` follow the
  // writing direction; unset keeps the browser default.
  textAlign?: TextAlign
}
