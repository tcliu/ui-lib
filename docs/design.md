# Design — UI Library

This document describes what the user sees and does. For how the code is
organized, see `ARCHITECTURE.md`; for behavioral contracts and API specs, see
`docs/spec.md`; for how to write code in this project, see `AGENTS.md`.

## Overview

UI Library is a component showcase: a responsive Svelte 5 / SvelteKit /
Tailwind CSS v4 app cataloguing the shared primitives in
`src/lib/components/` — one route per component
(`src/routes/components/<slug>/+page.svelte`, indexed by
`SHOWCASE_COMPONENTS` in `src/app/showcase/index/showcase-components.ts`) with a live
Show-code playground on every page. It supports multiple themes.

## Layout

### Top bar

The app shell's top bar has:
- **Component-picker toggle** (menu icon button) plus the localized showcase
  **title** on the left
- **Theme** and **language** icon-button menus on the right
- Wrapping header row (`flex-wrap`) on the shared `p-3` band, so the shell
  itself is a `flex h-full min-h-0 flex-col` column inside an app-supplied
  `h-dvh` box; the main region hosts the page (`overflow-y-auto` is only the
  fallback scroll)
- One inset for the whole chrome at every width: the picker's first row and list
  share the header's `px-3` (its content starts at `pt-2`), so the toggle box and
  the field below share a left edge without a negative margin

### Main content

The content area fills the remaining viewport height (`flex-1`, `min-h-0`).
The showcase is an `AppShell` two-pane view:

- **Left pane**: a search box (case-insensitive name filter) above the list of
  components; selecting one routes to its page and marks it active
  (`aria-current="page"`).
- **Right pane**: the selected component's showcase page, which fills the
  `AppShell` content column. The root shell's `content="3xl"` policy caps and
  centers that column at 1920px through `--shell-content-max` while `<main>`
  stays full width, matching the consuming apps' content width; the wrapper
  applies the shared `APP_SHELL_CONTENT_CLASS` (`px-4`/`sm:px-7` gutter), so
  large screens use the width and small screens shrink automatically. The
  sections carry their own scroll (the props body while stacked, the active
  tab's pane while tabbed), never the page column itself.
- **Component page**: a stacked page follows the title with a **Related** row of
  tag chips linking to components that share a browsing group (declared once in
  `SHOWCASE_COMPONENT_GROUPS`; relatedness is symmetric by construction); a
  tabbed page moves the chips into its **Related** tab.
- **Every page is converted**: the shell hosts the Show-code toggle (which
  opens the editor in place while stacked or the Snippet tab while tabbed)
  followed by the history actions in display order **Undo, Redo, Reset** — the
  navigation pair first, then Reset as the destructive restore. They walk all
  page playground state changes, including Reset itself, with Ctrl/Cmd+Z,
  Shift+Ctrl/Cmd+Z, or Ctrl+Y outside text inputs and editors; Reset also
  reconciles a clean page's controlled components so uncommitted drafts clear
  without adding a history step. The props table appends an editable **Value**
  column that shows and sets each prop's current value; each editable row
  appends its own Undo, Redo, and Reset buttons inline inside that cell for just
  that prop;
  every prop the component declares has a row — primitives edit
  inline, snippets through their dialog, and functions stay read-only
  (`options` edits as JSON through an edit dialog; a snippet edits as text or,
  when its own markup is the demo content, through a markup dialog, and a
  snippet row also carries an eye toggle that applies or unapplies it). The
  **Prop**, **Type**, and **Default** columns each carry a header filter that
  narrows the table by that column's text, suggesting the column's values, and
  their filters combine.
  Single-prop editing lives in those columns, so the config panel keeps only
  editors for demo data no single prop covers. An overlay or
  placement demo renders inside a resizable stage so its placement can be
  inspected as the container narrows; the frame clips with a margin so a
  control flush at its edge keeps its focus ring, and the frame's invisible
  resize handles stay out of the tab order (keyboard resizing belongs to the
  Resizable demo).
- **One presentation rule for every page.** A page stacks **Related**, the demo,
  **Snippet**, and **Props**, with the code toggle beside the title so the props
  table can drive the live demo in place; the demo keeps its natural height, so
  the table always keeps room and the page itself does not scroll (a demo that
  outgrows its room clips at the frame's margin instead of scrolling, and the
  page tabs rather than letting it overflow). When the demo
  plus the open code panel would leave the table less than its floor, the page
  presents the four as **Demo**,
  **Snippet**, **Props**, and **Related** tabs instead: each tab takes the full
  content height, the demo and editor stay mounted while you switch, and the
  Demo tab scrolls when the demo is still taller than its pane. Width never
  decides: a narrow but tall window keeps the stacked layout while its content
  fits, and the switch happens at the measured height, not a breakpoint. The
  Snippet tab exists only while the editor is open: the same title-row toggle
  opens it and lands on it in the tabbed layout, and closing the editor drops the
  tab. Hiding the snippet while tabbed returns the page to the stacked layout
  whenever the freed height lets the props table keep its floor. The Undo, Redo,
  and Reset history actions stay in the title row in every mode. The DataTable
  showcase is the one explicit exception: it always requests tabs so its
  fill-height and sticky-pagination stages get a bounded Demo pane at every
  size, and because its tabs are permanent it always lists the **Snippet** tab
  and omits the title-row Show-code toggle.

  Opening the code panel keeps the demo interactive: changes made in the demo
  appear in the code (where the generated source carries that state) until the
  code itself is edited; an edited snippet runs in its place, and the code pane's
  Reset returns to the demo-driven source.
  The Related tab holds the related-component chips that sit under the title on a
  stacked page, without the row's own label since the tab already names it. The
  switch is measured at runtime, so a small screen starts from the stacked base
  and switches as soon as the measurement lands; the demo, its editor, and
  keyboard focus carry across the switch because nothing in the page is rebuilt.
  A pane you are typing in is the one presented when the switch happens, so an
  on-screen keyboard's height change never hides the field and closes the
  keyboard mid-edit.

In `auto` mode the picker floats as an overlay above the dimmed content when
the shell container narrows below the 768px container breakpoint, and docks
beside the content at/above it; `docked`/`floating` pin one behavior at every
width. A floating picker closes itself once you pick a component, so the page it
opens is never left behind the overlay; the docked pane stays open as the
persistent browser it is, and that navigation close is not remembered as a
visibility preference.

## Component interaction

Shared dropdown-style listboxes follow the native control's type-ahead: typing
a printable key jumps to the next option whose label starts with it, wrapping
around, and repeating the key cycles the same-letter options; holding Shift
jumps to the previous match instead. Type-ahead only moves the highlight and
opens the panel — it never commits a value.

A filterable dropdown narrows its list as you type. While a query matches more
than one option the matched part of each label is emphasized, while a lone match
is left plain. Confirming an option writes the confirmed label back into the
input, and reopening the panel filters by that label, so the typed query does not
reappear after a selection. Double-clicking the input selects the whole value,
so typing replaces it instead of editing one word inside it.

An autocomplete field narrows its suggestion list the same way but keeps the
typed text as its value: free text is accepted, picking a suggestion writes that
suggestion's label into the field, and a query that matches nothing hides the
panel instead of falling back to the full list. `Escape` dismisses the
suggestions while keeping focus and the typed text, and typing, clicking the
field, or an arrow brings them back (`ArrowUp` opens onto the last suggestion),
the same gestures a tag field uses.

A tag field keeps its entry after the chips as the last flex item in the row.
Its field box matches a same-size text field in width, height, radius, and
padding, with the built-in chip carrying zero vertical padding and its
border-box height matching the tag line; inside it the entry takes the
remaining width after the chips with a caret-line floor,
so it wraps to the next line only when no room remains. Chips wrap by their own
width, so a newly added value stays on the last line while it fits and moves to
the next line only when it does not, keeping the caret right after the last chip.
`fullWidth` lets the field span its row with the entry filling it. The caret
also lands after the draft on keyboard focus and a plain single click, while
pointer focus keeps the browser's selection. The hint shows only while
no tag occupies the row. `Escape` dismisses the suggestions while keeping focus
and the typed text, typing, clicking the field, or either arrow brings them back
(`ArrowUp` opens onto the last suggestion), and `Enter` with the suggestions
dismissed commits the typed text as a tag instead of reopening the list.

A password field's eye toggle switches between masked and plain text without
moving the caret or changing the selection; when the field had focus before the
click, focus returns to it, so the user keeps their place.

A standalone `Slider` renders the same full-width track, fill, and round thumb
for one value or an ordered list of values; its single-value mode is the shared
native range control used by numeric and date fields, and two or more values render
custom thumbs that cannot cross (equal adjacent values allowed), with an
outer-span fill and step snapping rooted at `snapBase ?? min`. In the composed
numeric and date controls the slider sits just off the input row with its round
thumb close to the border.

A volume control pairs a speaker toggle with that single-thumb slider over a
0–1 value; the toggle mutes to 0 and unmutes back to the last audible level
(or full volume when none was played), and hovering or dragging the slider
shows a whole-percentage tooltip by default.

A number range pairs two numeric fields with an optional dual-thumb slider.
Each field keeps the typed decimal text while editing, clears its end when
emptied, and clears a non-numeric draft on blur; the committed ends stay
ordered, and dragging a thumb to a domain edge clears that side back to
open-ended. Explicit
domain bounds clamp both fields and anchor the slider; omitted or non-finite
bounds open around the current values and expand as values move instead of
capping the range. An out-of-order or out-of-domain
entry (including above max or negative below a non-negative floor) stays
editable until commit, which clamps and snaps it while preserving exact bounds,
so typing `90` over a `25–75` range is never blocked at its first digit. Open ranges
start framed with both ends inset from the track edges when the span allows;
equal or narrower spans keep a usable track and a fixed bound stays anchored.
Each valid manual edit in an open range refits the window right away so the
edited end lands at its inset position while the untouched end keeps its track
position when the resulting span allows; otherwise the window centers the ends
with room to move, and dragging the slider keeps the window steady. Field and
slider steps stay on the step grid even with fractional window edges; external
value updates grow the window only when needed. A fixed floor or ceiling stays
anchored while only the open side refits, clearing one end of an open range
keeps the previous window width where one existed, and equal or nearly equal
ends keep a usable window; refitted edges are rounded to tidy decimals. The slider's bar spans the input row's width while
its thumbs stay fully inside the control box at both ends, and are keyboard
operable with arrows, Home/End, and Page keys, with modifier acceleration
matching the numeric field. A single numeric field's slider uses the same
full-width thin track, cyan fill, and round thumb style, tucked close under its
field. A clearable range shows a cross beside the input row, centered on the
fields, once its bounds differ from its default value; clicking it resets both
ends and returns focus to the lower field.

A multi-value column's filter shows tag chips for the column's values; selected
tags narrow rows to cells whose full text equals any selected value,
case-insensitively, and its clear control resets the selection. A numeric table
column's filter opens that range panel and narrows rows to values inside the
inclusive bounds; an empty end is open-ended, the range's clear cross resets
both ends, and the column carries the same filtered badge as other filtered
columns. A date column's filter opens a clearable date range panel with from/to fields
and calendars; its inclusive ISO day bounds narrow the rows, malformed cells or
bounds never match, its clear button resets both ends, and it carries the same
filtered badge. A date-time column's filter uses the same panel with
hour/minute/second fields and compares inclusive date-time instants, so the
time of day narrows the rows too; malformed values never match. Resizing the
browser closes an open column filter, so a column hidden at the new viewport
does not leave its filter panel floating on screen. When the table hides its
search box, the toolbar drops the clear-filters control too, leaving each
column's own clear to reset its filter.

A date field edits its value as text: typing keeps only the characters the
display format can hold, and a commit that is not a valid date for that format
(a rollover such as Feb 31) is rejected, so the field returns to its last good
value with no error state. A field whose pattern carries a clock also accepts
the pattern in part: the entry may carry the clock in part and the rest
defaults, so "2026-01-12 03" commits "2026-01-12T03:00:00" and the date alone
commits at midnight. A 12-hour clock, or one carrying a meridiem, stays whole —
a clock without its meridiem would be ambiguous. The
calendar affordance beside the field opens the calendar, and picking a day
writes it back while keeping any time the value already carried; with a time
format the calendar carries an hour/minute/second row whose segments carry into
the next unit instead of clamping.

`DateRange` is two such fields around a separator, each behaving as the
single field, with an optional dual-thumb `Slider` under them; `DateInput`
also offers a single-thumb day slider with the same windowing and keyboard
behavior as `NumberInput`. `DateRange`'s `from` and `to` are optional: an empty
field leaves that side open, and reaching a slider domain edge with a thumb
(pointer or keyboard) clears that end to `undefined` and a blank field, like
`NumberRange`. `DateRange`'s slider steps by one day by default;
with `time` enabled, `step={1}` switches it to hourly steps, keeping each
end's minutes and seconds. Committing one end manually while the other end is
already set refits the range slider window so the edited end moves to its inset
position while the untouched end keeps its track position when the resulting
span allows; otherwise the window centers the ends with a usable span (measured
in days, or in hours when `time` is on), and a fixed bound stays anchored;
dragging the slider leaves the window steady. Committing one end while the other is still
empty moves the focus — and the open calendar — to the empty end. The two ends
stay in order: a commit that lands on the wrong side of the other end exchanges
the two values, so the range never inverts. With `highlightRange`, the days
between the two ends are tinted and dotted in each end's calendar. Slider day
picks keep any time the value already carried; optional `min`/`max` day bounds
clamp the track while omitted sides open around the current dates. A clearable `DateInput` shows a cross beside the field (or inside left of the
calendar when asked) once its value differs from `defaultValue`; clicking it
resets to that default or calls `onClear`, and the calendar footer's clear
follows the same rule. A clearable `DateRange` shows a cross after the
fields row, hides while its bounds match its `defaultValue`, and resets both
ends to that baseline (or calls `onClear`) and returns focus to the start.

A bar chart renders one bar per column, stacking a column's segments; each bar's
height is its total against the tallest column (with a small floor so a zero
column stays visible), and a wide series thins the axis labels so they still
fit. Segments take a colour from the shared tone palette, cycling when a segment
names none, and the legend lists one row per labelled segment with its value
summed across columns; a column with a tip shows it on hover. The whole plot
scales with its `size`, and `height` overrides only the plot box when a fixed
footprint is needed.

Text surfaces share the same size step: a hint, a code editor, and a table's
cells scale their text and spacing with the control they belong to, so raising a
button, an editor, or a table raises the hint, the editor text, and the table's
own column floors together instead of leaving one at the old scale. A control's
shape follows too: its corners, internal gaps, and container padding are part of
the same step, so a smaller control reads smaller rather than keeping a larger
control's rounded frame and spacing.

## Theming

The app supports eleven themes; `dark` is the default palette (no `data-theme`
attribute, applied pre-paint by the inline script in `src/app.html`), and the
other ten opt in through `data-theme`:
- **Dark**: `dark` (default), `ember`, `forest`, `graphite` (neutral gray), `nebula`, `plum`
- **Light**: `light`, `mint`, `olive`, `sepia`, `lavender`

Theme selection (plus picker visibility) is persisted as fields of one JSON
object in localStorage under `ui-lib:web-settings`.

## Accessibility

- All focusable controls are keyboard reachable, with visible focus indicators:
  bordered triggers, pagination blocks, and the page-size select use a cyan
  border over neutral hover (the documented exception to generic color-only
  focus limits), while borderless controls keep focus rings
- Accessible names for icon-only buttons
- Non-interactive scroll wrappers are out of the tab order (`tabindex="-1"`)
- Plain-text hints ride the shared `Tooltip` component (`tooltip` prop);
  overlay dialogs portal to `document.body`
- Reduced motion support (`motion-reduce:transition-none`)

## Responsive design

- The shell fills its container (`h-full`) inside an app-supplied `h-dvh` box,
  with one flexible content region
- `AppShell` pane presentation derives from one container-measured `floating`
  boolean (768px container breakpoint), never viewport breakpoint classes
- Overlays clamp to the viewport and flip when crowded; controls keep their
  shared size-step box and matching hit area at every pointer and breakpoint,
  with no phone-only floor or inset hit-area expansion, so mobile and desktop
  align (the Menu phone sheet's ratio-scaled row floor is the exception)
- A text-like field keeps its size-step font at every pointer, so field text,
  line, clear cross, and gutter render identically on both; the field font is
  the intentional exemption from the 16px mobile input minimum, with iOS focus
  auto-zoom as the accepted trade-off
