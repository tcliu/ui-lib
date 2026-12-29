/**
 * Shared chrome props for dropdown / menu / popover panels. Extracted so
 * `SelectDropdown`, `Menu` and `ChipDropdown` stay consistent without
 * copy-pasting the same knobs.
 */

export type DropdownAlign = 'left' | 'right'

// Attachment gap between an anchored trigger and its menu/panel, as a fraction
// of the shared size axis. A tight gap keeps menu panels visually connected to
// their trigger while avoiding a border collision.
export const PANEL_GAP_RATIO = 0.15

export interface DropdownPositionProps {
  /** Which edge of the trigger the panel is anchored to. */
  align?: DropdownAlign
  /** Flip to the opposite side when crowded (viewport clamping). */
  autoPlace?: boolean
}

export interface DropdownPanelProps extends DropdownPositionProps {
  /** Tailwind classes for the floating panel container. Override to theme per use. */
  panelClass?: string
}

/**
 * Default phone-sheet viewport cutoff shared by `Menu` bottom sheets, the
 * `SelectDropdown` phone row-height variant, and an opt-in select sheet
 * (`SelectDropdown` defaults its `phoneSheetMax` to this value; a surface whose
 * layout turns mobile later may pass a wider cutoff).
 * Mirrors `BaseDialog` sheet mode (Tailwind container token `md` = 28rem);
 * keep the two in sync or phone menus and phone dialogs diverge.
 */
export const PHONE_SHEET_MAX = '27.999rem'
export const PHONE_SHEET_QUERY = `(max-width: ${PHONE_SHEET_MAX})`

export const CHIP_PANEL_BASE =
  'fixed left-0 top-0 z-40 max-h-[min(50vh,20rem)] rounded-xl border border-slate-800 bg-slate-900/95 shadow-2xl shadow-slate-950/60 backdrop-blur will-change-transform'

// The tag-suggestion panel keeps one fixed, comfortable width; the dropdown
// menu panel instead tracks its trigger/content (see `ChipDropdown`).
export const DEFAULT_CHIP_PANEL_CLASS = `${CHIP_PANEL_BASE} w-64 overflow-y-auto p-[var(--tag-panel-pad,0.25rem)]`
