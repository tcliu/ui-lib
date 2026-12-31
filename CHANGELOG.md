# Changelog

All notable changes to this package are documented here. Each published
version has one section, newest first; the format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[semantic versioning](https://semver.org/spec/v2.0.0.html). While the package
is pre-1.x it uses semver's 0.x rule: the public API is not yet stable, so
breaking component or export changes may ship in a patch or minor release and
are recorded under Changed or Removed.

## [0.5.1] - 2026-12-31

### Changed

- `AppShell` keeps `<main>` full width so its scrollbar (and any page-owned
  inner scrollport's scrollbar) sits at the shell edge, and publishes the
  `content` width as `--shell-content-max` (`full` resolves to `none`) and
  exports `APP_SHELL_CONTENT_CLASS` (`mx-auto w-full
  max-w-[var(--shell-content-max)] px-4 sm:px-7`); callers apply it to the
  non-scrolling content column so the cap never traps a nested scrollport.
- `Tooltip` and `Slider` share `TOOLTIP_CHROME` utilities and inline
  `TOOLTIP_BOX_STYLE` metric declarations from `tooltip-chrome.ts`; the legacy
  `.st-tooltip` component class is removed from the shared stylesheet.
- `DataTable` derives its pagination band gap (`pagerGap`) from `shellGap`, so
  `pagerGap` is no longer a `TABLE_RATIOS` knob and a `shellGap` override moves
  the frame seam and pager band together.
- `Button`, `Checkbox`, and `ChipDropdown` keep their size-step boxes without
  negative-inset hit-area expansion, so decorative overhang cannot spill into
  scrollable ancestors; `Button` no longer carries `relative`, so callers can
  position it through `className`.
- `Slider` gains `ariaValueText`, an optional string or per-thumb formatter
  that sets `aria-valuetext` on the native single-thumb range or each
  multi-thumb slider, falling back to the numeric value.
- The DataTable showcase demo marks its ID column sortable and gives Notes a
  free-text substring filter without derived options.

### Fixed

- `BaseDialog`'s close button stays pinned in the panel's top-right corner and
  renders its glyph at the trimmed `0.8` scale beside the title.
- `DataTable`'s fill-layout pagination band is backgroundless so the enclosing
  dialog or page surface shows through; the sticky layout keeps its opaque
  backdrop where it pins over the table.
- `DataTable` date-range column filters use `DateRange`'s clearable control, so
  all date and date-time filters share the same clear affordance and reserved
  slot width.

## [0.5.0] - 2026-12-29

### Added

- `VolumeControl` combines the volume slider with a speaker mute toggle that
  renders the `SpeakerIcon` `off` variant while silent and restores the last
  audible level on the next toggle.
- `SpeakerIcon` gains an `off` variant: the speaker and its sound waves gain a
  top-left-to-bottom-right slash with a knockout gap for silent playback
  toggles.
- Showcase pages gain title-row history actions in the order **Undo, Redo,
  Reset** for all page playground state, with Reset as an undoable step (and a
  clean Reset still reconciling controlled components without recording) and
  Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, and Ctrl+Y shortcuts outside text editors.
- Showcase props tables append per-prop Undo, Redo, and Reset controls inline
  inside each editable row's **Value** cell (top-aligned with the eye on tall
  area editors) and add `rowHistory` support on `FieldTable`; pages keep no
  per-page reset handler.
- Showcase props tables filter by **Prop**, **Type**, and **Default** through
  the shared column header filter; Default matches each row's `defaultValue`.
- Showcase page state management now runs on the migrated shared `useHistory`
  controller and its patch-event modules (page and per-prop stacks, changed-path
  ops instead of snapshots, dirty tracking, hotkeys, and sealed reset steps);
  `usePlaygroundHistory` is the thin page adapter and exposes prop-level undo,
  redo, and reset through `historyScope`/`resolveScope` mapping. The shared
  history modules now live in `src/lib/history.ts` and
  `src/lib/use-history.svelte.ts`.
- `DataGrid` now runs its undo/redo history through the shared `useHistory`
  controller via a manual-mode committed-matrix adapter, preserving its
  100-step cap, commit batching, grid-scoped shortcut handling, focus
  restoration, and controlled-value stack reset.
- `StructureTree` gains per-node undo/redo/reset: an edited row's
  hover-revealed action cluster shows Undo, Redo, and Reset after Copy; it
  records node value edits and key renames through the shared `useHistory`
  controller (propagating each edit to the edited node's ancestor histories and
  changed descendant histories), clears affected descendant histories on
  structural edits (key/array-shape changes, renames), keeps a container
  undoable after one of its edited children is undone, restores a node's
  initial value with Reset as an undoable step (clearing descendant histories),
  and resets a node's history when an external tree replacement changes its
  value.
- `Slider` gains `valueTooltip`, a formatter for a custom shared-chrome tooltip
  shown while a single slider is hovered or dragged, or a multi thumb is
  hovered, focused, or dragged.
- `DateInput` and `DateRange` support the shared `ClearableProps`
  (`clearable`, `clearLabel`, `defaultValue`, `onClear`; `DateInput` also
  `clearPlacement`), clearing to the default value or delegating to `onClear`;
  `DateRange` shows one cross after the fields row and resets both ends. The
  showcase demos seed `DateInput` with today and `DateRange` with today ± 3
  days, and expose the DateRange clear rows through the shared prop helpers.

### Changed

- **Breaking:** `DataTable` replaces `fillHeight`, `bodyScroll`, and
  `stickyPagination` with one `layout` prop (`'flow' | 'sticky' | 'fill'`):
  `flow` is the natural page-flow table, `sticky` pins the footer in the
  enclosing scrollport, and `fill` fills a bounded flex parent with a fixed
  header band, body-only scroll, and footer at the available bottom.
- A filterable `DataTable` with its search box hidden omits the clear-filters
  control and, when no `chooserColumns` is supplied, the empty filter toolbar
  row, so search-less tables keep no stray cross above the header; the column
  triggers, per-column clears, and the chooser remain.
- Showcase pages can request `forceTabs` when a stage needs the bounded Demo
  pane; the DataTable demo always requests it, filling the full pane for
  `layout="fill"` and giving `layout="sticky"` a natural-height stage whose Demo
  pane scrolls with the footer pinned.
- Data split-header tables paint the fixed header band with the same
  `bg-slate-900/95` surface as the header cells, so the padded gutter above the
  body scrollbar matches the header instead of showing the frame background.
- Split-header fill-height tables size the frame to their rows and cap it at
  the available height, so a short page keeps its footer directly under the
  table while a long page shrinks and scrolls the body with the footer at the
  bottom; table header labels truncate within their column (`shrink-0` controls)
  and a header-band horizontal scroll mirrors back into the body.
- Table header labels truncate within their column while the sort/filter
  controls stay fixed (`shrink-0`), so narrow columns never let one header's
  controls spill over the next header and block its clicks.
- Split-header tables mirror a header-band horizontal scroll back into the
  body scrollport, so focus or `scrollIntoView` on an offscreen header control
  cannot leave the fixed header and body bands misaligned.
- `Pagination`, `DataTablePagination`, and `createTableModel` include `'all'`
  as the last default page-size option (labelled by the new `pagination.all`
  locale key) and report it through `pageSize`/`onPageSizeChange` to render
  every filtered row on one page; existing numeric choices stay unchanged.
- `npm run check:local` now runs the icon viewport spec through
  `npm run check:icons`, so an underfilled, overhanging, transformed, or
  off-grid glyph fails the fast gate before the full test suite.
- The showcase props gate now rejects inline rows that declare neither a shared
  field helper nor a `type`, and rejects dialog-backed rows outside
  `jsonField`/`snippetField`.
- `Tabs`' underline header row takes its bottom margin from the size ratio set
  (`headerMargin`, 8px at `md` matching `mb-2`) instead of a fixed `mb-3`, so
  it scales with `size` and callers no longer override it.

### Fixed

- `DataTable` keeps the sort-arrow stack above the adjacent filter trigger's
  hit-area expansion, so clicks near the sort arrows sort instead of opening
  the column filter.
- Overlay focus tracking keeps a pointerdown inside an open panel through the
  click-triggered focus hand-off (e.g. a portalled column chooser label), so
  pointer toggles no longer dismiss the panel before they apply.

## [0.4.12] - 2026-12-24

### Added

- `AppShell` gains a `content` width prop defaulting to `3xl` (1920px):
  `full` fills the main column edge-to-edge, and named steps `md` 768px,
  `lg` 1024px, `xl` 1280px, `2xl` 1536px, `3xl` 1920px, `4xl` 2560px, and
  `5xl` 3840px (4K) cap and center it. Applied directly on `<main>` through a
  `--shell-content-max` variable, it keeps percentage heights, sticky
  positioning, and internal scrollports untouched; horizontal padding stays
  with the page caller. The showcase layout uses `content="3xl"`, and the
  AppShell showcase page exposes the enum through a dropdown row.
- `StarIcon`: outlined default and filled `solid` favorite star variants.
- `Slider`: the shared control over an ordered `values` array (one value:
  native single-thumb range; two or more: custom thumbs that cannot cross while
  equal neighbors are allowed), with `onValuesChange(values, changedIndex)`,
  outer-span fill, neighbor thumb bounds, derived accessible names,
  keyboard/pointer operation, and step snapping on `snapBase ?? min`;
  `NumberInput`, `DateInput`, `NumberRange`, and `DateRange` compose it.
- `DateRange`: the from/to date control split out of `DateInput` (`DateInput`
  is now the single field only); optional `slider` rides the shared `Slider`
  over UTC day ordinals with `min`/`max` day bounds, writes both ends in order,
  keeps a date-time end's clock while moving its day, spans the fields row
  width without altering the inputs, and sits the same `SLIDER_GAP_RATIO`
  above the slider as `NumberRange`. Manual from/to commits refit the slider
  window through the shared `slider-window.ts` logic: an open-both edit puts
  the edited end at 25%/75% while the untouched end keeps its track position
  when the resulting span meets the minimum window (10 days, or 240 hours with
  `time`); otherwise the window centers the ends with at least the minimum
  span, and a fixed bound stays anchored. `step` defaults to one day (24 hours
  with `time`), and a sub-day step such as `step={1}` with `time` maps
  whole hour ordinals while preserving each end's minutes and seconds; bare-day
  `min`/`max` bounds cover the whole day (`00:00`–`23:00`). Its bindable
  `from`/`to` ends are optional (callbacks receive `string | undefined`), and
  dragging a thumb to its domain edge clears that end to `undefined` like
  `NumberRange`.
- `DateInput` gains `slider` (default off) and optional `min`/`max` day bounds
  for a single-thumb day `Slider` using the shared single-window logic from
  `slider-window.ts`; time values keep their clock across slider day moves.
- `DateRange`'s slider defaults to one-day steps (24-hour steps with `time`);
  `step` customizes the step in days (or hours with `time`), e.g.
  `step={1}` for hourly steps, keeping each end's minutes/seconds and
  using the matching day/hour window tuning.
- Slider window math is shared in `slider-window.ts` across
  `NumberInput`/`DateInput` and `NumberRange`/`DateRange`, with date-specific
  tuning for day ordinals.
- `NumberRange`: numeric interval control pairing two `NumberInput` ends with
  an optional dual-thumb slider (`slider`, default on) over optional `min`–`max`
  bounds; omitted bounds open around the values
  and grow instead of imposing a default cap; field and slider steps snap on a
  stable step base while open-both windows start framed at 25%/75% when the
  span allows (equal or narrow ranges keep the minimum window); every
  valid field edit refits immediately, putting the edited end at 25% min /
  75% max while the untouched end keeps its track position when the resulting
  span meets the minimum window, and otherwise centering the ends with at
  least the minimum span while equal or nearly equal ends keep a usable minimum
  window (out-of-order and out-of-range drafts stay editable
  until commit, which clamps and snaps them; invalid drafts clear on blur), a
  single explicit bound anchors its side while containing the other end,
  clearing one end keeps the previous window width when present (otherwise the
  edited end lands on its quarter), non-finite bounds are treated as omitted,
  and refitted bounds round to tidy input/step precision. Bounds are bindable `from`/`to`
  (with `onFrom`/`onTo`), committed bounds stay ordered while out-of-order drafts
  remain editable, inverted external
  bounds project in order, the slider thumbs are keyboard operable with
  modifier acceleration, and `clearable` adds an outside cross over
  `ClearableProps` that hides at `defaultValue` and resets both bounds.
- `NumberInput`'s `slider` uses the shared `Slider` (same `SLIDER_RATIOS` thin
  track, cyan fill, round thumb, and focus ring as `NumberRange`), with a
  tighter field-to-slider gap (`0.04`).
- `NumberInput` gains `snapBase` so a caller can set the step-grid origin while
  `min`/`max` stay clamps (`snapBase` wins over `min`; without either the field
  does not snap; `NumberRange` passes its fixed floor or 0). Exact bounds stay
  exact even when off-grid, and written values keep the longest precision among
  step, grid origin, bound, and entry.
- `DataTable` accepts `stickyPagination`: pins the pagination footer to the
  bottom of its scrollport as a sticky band with matching 12px gaps above and
  below the pager, so long pages keep the pager reachable without manual
  scrolling and callers no longer style the footer through wrapper child
  selectors.
- `DataTable` column filters support multi-value selection per column: set
  `filterMultiple: true` on a `filterable` column to show a `TagInput` over the
  column's values in the filter panel. Selected tags match rows whose full cell
  text equals any selected value, case-insensitively (OR within the column, AND
  across columns), and a multi-value column
  carries a `string[]` in `filters`, through `onFilter`, and through
  `model.setFilter`. Single-value columns keep the free-text autocomplete.
- `DataTable` column filters support a numeric range per column: set
  `filterRange: true` with optional `filterNumber` (defaults to parsing the
  cell text) and `filterMin`/`filterMax`/`filterStep` to show `NumberRange` in
  the panel. The filter value is `{ min?, max? }`, matched inclusively against
  finite numbers, and the range's clearable cross resets it to `{}`. The
  showcase Amount column uses the adaptive open window so typed bounds refit
  the slider. Date-range filters use `filterDateRange: true` with an optional
  `filterDate` ISO day accessor, rendering a `DateRange` panel over
  inclusive `{ from?, to? }` `YYYY-MM-DD` bounds (malformed cells and bounds
  never match). Date-time-range filters use
  `filterDateTimeRange: true` with an optional `filterDateTime` accessor,
  rendering the range panel with `time` over inclusive ISO
  `YYYY-MM-DDTHH:mm:ss` bounds; the showcase `Updated` column is a date-time
  with that filter, and its `Due` column carries the date range.

### Changed

- Every ratio-driven component now exposes a partial `ratios` prop over its
  exported base ratio set and its showcase page exposes the shared
  `componentRatiosField` row with matching demo and Show-code wiring;
  `tools/check-ratio-overrides.mjs` enforces the contract.
- Ratio sets expose only causal knobs and derive interdependent metrics in
  resolvers: line boxes follow their fonts (`Button`, `Chip`, `ChipDropdown`,
  `BarChart`, `DataGrid`, `DataTable`, `StructureNode`, `Toast`, `Tooltip`),
  `Checkbox` derives its tick and corner from `box`, `Chip`/`ChipDropdown`
  derive the remove/clear slot and row-gap aliases from `font`/`icon`/`gap`,
  date pickers derive `iconGap` from `gap`, `SearchInput` derives its leading
  inset/gap from `icon`, sliders (standalone, `NumberInput`, `NumberRange`)
  share `trackHeight`/`thumb` with `trackArea` following `thumb`, `NumberInput`
  derives its stepper corner from `radius`, and `FieldTable` keeps only its own
  cell-padding/row-gap knobs while forwarding cell padding to its table.
- `NumberInput`, `NumberRange`, `DateInput`, and `DateRange` reduce the
  slider-to-field gap (`0.04`, 0.64px at `md`) with the slider root hugging the
  round thumb.
- Date fields narrow the value-to-calendar-affordance gap from `0.75` to `0.6`
  of the size dimension (`12px` → `9.6px` at `md`) for both date and date-time
  modes.
- Calendar day picks keep the portalled date panel open when focus moves
  within it (e.g. from one day button to another), and a pick clicked while the
  panel is focused now commits back into the field instead of dismissing on the
  focus hand-off.
- The showcase's app shell applies `content="3xl"` (the 1920px default) so
  every component page's right pane uses the shared 1920px content column and
  shrinks automatically on small screens; `ShowcasePage` owns the
  `px-4`/`sm:px-7` horizontal gutter.
- The AppShell showcase page's `className` row seeds a bordered cyan example
  override with its eye on, so the live demo and Show-code start restyled and
  turning the eye off returns the shell to its default frame.
- `ColumnFilters` values, `onFilter`, and `TableModel.setFilter` accept
  `string | string[] | NumberRangeFilter | DateRangeFilter`; filter values are
  cloned so a model never shares mutable arrays or objects.
- All anchored menu-like panels (`SelectDropdown`, `AutoComplete`, `TagInput`,
  `Menu`, `ChipDropdown`, `ColumnChooser`, `ColumnFilter`, and the `DateField`
  picker) sit `PANEL_GAP_RATIO` (`0.15`) of the size axis below their field
  (2.4px at `md`) instead of the fixed 8px viewport margin; `positionPanel`
  accepts an optional `gap` for callers that need another spacing. DataTable
  column-filter suggestions inherit the same gap through `AutoComplete`.
- `SelectDropdown`'s trigger highlight uses a neutral hover and one cyan border
  for mouse-click and keyboard focus (replacing the keyboard-only ring),
  matching the filterable input's `focus-within` border. `ChipDropdown` triggers
  and Pagination page/icon controls also use the cyan border focus treatment
  instead of stacking a ring; Pagination keeps hover styling neutral so the
  cyan border stays the keyboard focus cue, and the Pagination jump field keeps
  a neutral resting border and switches to cyan on focus-visible, while
  borderless controls keep their rings.
- All icon components compose the shared `IconBase` shell and accept a `scale`
  prop (default `1`) that scales the artwork inside the unchanged icon box; the
  Icons showcase page exposes a `scale` control (step `0.01`) for the gallery.
  `DataTable` column-filter triggers use `FilterIcon`'s new `thin` variant —
  three decreasing bars with 2.5-unit stripes — at `scale={0.8}`, while the
  earlier heavier three-bar rendering remains available as the `sheets` variant.
- `NumberInput` blur keeps a valid in-range value at its own decimal precision
  (only canonicalizing separators) instead of padding it to the step; the step
  precision is applied only when a clamp, snap, or step changes the value, so
  focusing and blurring an untouched fractional-step value no longer appends
  trailing zeros.
- `TagInput` now shares `TextInput`'s width, height, radius, and padding: its
  field box takes the shared default width directly, its built-in chip carries
  zero vertical padding with its border-box height matching the tag line, and
  its entry flexes over the remaining row with a caret-line floor. It accepts `fullWidth` to span the row with the entry
  filling it. Chips wrap by their own width, so a value stays on the last line
  while it fits and moves to the next line only when it does not; the caret stays
  right after the last chip. The showcase demo drops its resizable stage so
  `fullWidth` can span the full demo row, focuses its entry on mount, and places
  the caret after the draft on keyboard focus and a plain single click while
  pointer focus keeps the browser's selection. The multi-value column
  filter keeps TagInput's default width, with its filter panel hugging the
  field instead of leaving extra space after it; the panel passes a slightly
  tighter chip gap and clear gutter so two region chips share a row.

### Removed

- `DateInput`'s `range`, `from`, `to`, `onFrom`, `onTo`, and `highlightRange`
  props: the from/to pair now lives on `DateRange`, with bindable optional
  `from`/`to` and `onFrom`/`onTo` callbacks receiving `string | undefined`.
- `DataTable`'s redundant `columnFilters` boolean prop: any `filterable` column
  now enables the header filter triggers and toolbar clear automatically.

## [0.4.11] - 2026-12-15

### Added

- `Tabs` takes an optional per-tab `icon` snippet, `variant="footer"` adds the
  equal-cell icon-over-label bottom bar (below the panes when tabs carry
  content), and `matchPath="prefix"` marks a link active on its slash-delimited
  subpaths; one longest match owns the current page and marks a matched ancestor
  with `aria-current="true"`.
- `Tabs` renders a nav-only bar (a `display: contents` root with no pane
  wrapper) when no tab carries `content` or `toolbar`, and a bar takes caller
  `className` on itself.

### Changed

- `Tabs`' `segmented` variant now uses neutral compact styling (`bg-slate-900/70`
  nav, active pill `bg-slate-800 text-cyan-200`) instead of the accent-filled
  pill; a bar receives `className` on the bar itself rather than a header-row
  wrapper.

### Fixed

- `DataTable`'s built-in search field now sets `fullWidth`, so it fills its
  filter row up to the column chooser and filter controls instead of keeping
  the default fixed field width.

## [0.4.10] - 2026-12-14

### Added

- `SelectDropdown`, `TextInput`, `NumberInput`, `SearchInput`, `PasswordInput`,
  `AutoComplete`, `DateInput`, and `DateField` accept `fullWidth`, stretching
  the field to its container for a flex or grid row instead of requiring a
  wrapper; the date field trades its pattern-hugging width for the container's.
- `SearchInput` and `PasswordInput` accept the shared `variant`, so an embedded
  variant drops their bordered chrome like the other text fields.
- `PasswordInput` accepts `ariaLabel`, forwarded to its field, so a standalone
  use can name the input (previously only through an external `<label for>`).
- `SearchInput`, `PasswordInput`, `NumberInput`, `AutoComplete`, and `TextArea`
  forward the native `id`/`name`/`disabled`/`required`/`readonly` their input
  supports; `SelectDropdown` accepts `disabled` and never opens while set.
- `PasswordInput`, `NumberInput`, `TagInput`, `DateField`, and `DateInput`
  expose their native input as bindable `inputRef` (`DateInput` binds the
  single field or the range's `from` end); `PasswordInput`/`NumberInput`/
  `TagInput` keep `focus()`, and `DateField` keeps `focusAndOpen()`.
- `TagInput`, `DateInput`, and `DateField` accept `ariaLabel`; `AutoComplete`
  accepts `id`, so a placeholder never has to serve as the accessible name.
- `SelectDropdown` accepts `filterLabel`, `filterPlaceholder`, and `emptyLabel`;
  an omitted empty label defaults to the shared "No options" like
  `ChipDropdown`, and its filter input falls back to the shared search name and
  placeholder.

### Changed

- The field chrome and sizing props — `size`, `ratios`, `variant`,
  `hideOutline`, `fullWidth` — come from one `FieldChromeProps` contract, and
  `defaultValue` joins `ClearableProps` (now generic for array values), so a new
  knob is declared once instead of per component.
- The single-line text-entry props — `value`, `ariaLabel`, `placeholder`, and
  `textAlign` — come from one `TextEntryProps` contract, with `TextAlign` and
  `TEXT_ALIGN_CLASS` beside the shared field chrome (still re-exported from
  `TextInput`), so a text field declares them once instead of per component.
- Every single-line field and `TextArea` takes `className` (append) and
  `inputClass` (replace), so a caller styles any field the same way;
  `SearchInput` gains `className`, `PasswordInput`/`NumberInput` gain
  `inputClass`, and `AutoComplete`/`DateInput`/`DateField` gain both.
- A date field's width counts separators at their own advance instead of a full
  `ch`, and its value→calendar gap is 50% wider, so a date-time pattern no
  longer reserves several columns of slack while the value stays clear of the
  icon.
- `NumberInput`'s `readonly` stops the steppers, wheel, arrows, and slider from
  writing the value.
- `ChipDropdown`'s `emptyText` is renamed `emptyLabel` to match `SelectDropdown`
  and the shared listbox (breaking for callers using the old name).
- `TextInput` and the single-line fields that compose it start at a
  size-scaled default width (`TEXT_INPUT_RATIOS.width`, about 18% narrower than
  the native 20-character input) capped at their cell; `NumberInput` keeps a
  narrower `NUMBER_INPUT_RATIOS.width` for its stepper column. `fullWidth` hands
  the width to the row, `embedded` and a caller's `inputClass`/`inputStyle` keep
  their own, and the showcase props table keeps text and number cells at that
  width instead of stretching them.

### Fixed

- `NumberInput`'s `caretAtEnd` preserves double-click, triple-click, and drag
  selections, moving the caret to the end only on focus and a plain single
  click.
- `SearchInput`'s icon gutter is emitted as a static class, so Tailwind
  generates the padding that keeps its placeholder clear of the search glyph.
- `SearchInput` hides the browser's native `::-webkit-search-cancel-button`
  and `::-webkit-search-decoration`, so `clearable` shows one shared cross
  instead of the native glyph plus the cross.

## [0.4.9] - 2026-12-11

### Added

- `NumberInput`'s open-ended slider starts with a half-width from its first value
  (`5` → `[0, 10]`, zero or empty → `±100`) and keeps that window while the value
  stays inside it; it grows only at an edge, so `5 → 10` gives `[0, 20]`,
  `10 → 8` stays `[0, 20]`, and `8 → 0` gives `[-20, 20]`.
- `NumberInput`'s slider accelerates keyboard steps on modifiers like the
  steppers: Ctrl, Alt, or Shift moves ten steps, any two move a hundred, and all
  three move a thousand.
- `NumberInput`'s slider shows the shared cyan keyboard focus ring instead of
  the removed native outline.
- `Tabs` accepts `keepMounted`: every pane stays rendered and the inactive ones
  are hidden, so a pane's live state (an editor, a table's scroll) survives a
  switch instead of being recreated. A hidden pane uses the `hidden` display
  utility rather than the attribute, so a host can re-present the same panes
  (the showcase stacks them on a wide container).
- `Tabs` takes `variant="stacked"`: no strip, every pane in one column, each
  sized by its own `pane` data — `grow` keeps the natural height, yields to a
  filling pane, or takes the column's leftover; `minHeight` is the caller's
  floor; `hidden` keeps a pane out of the column and is ignored while tabbed.
  The same pane element survives a variant switch, so mounted content moves
  without a remount.
- Every showcase page follows one presentation rule: the shell stacks Related,
  Demo, Snippet, and Props while the props table keeps its floor, and presents
  them as Demo, Snippet, Props, and Related tabs once the table's remaining
  runtime height would fall below it. The remaining height is the page's content
  box minus the chrome, the demo's rendered content block, the open editor pane,
  and the visible panes' gaps; width never decides, so a narrow but tall window
  keeps the stacked layout while its content fits, and a demo that reflows
  taller as it narrows flips the mode through its measured height rather than a
  breakpoint. No page pins a layout of its own: DataGrid, DataTable, Icons, and
  AppShell now follow the same rule. The Snippet tab holds the editor and fills
  the pane while the title-row toggle opens and closes it in either mode, and the
  Related tab holds the
  related-component chips that sit under the title on a stacked page, without
  its redundant label. The measurement is interaction state, so the first paint
  is the stacked base; every pane stays mounted, so a demo's state, its editor,
  and focus survive the switch.
- In the stacked layout the demo never starves the props table: the props table
  keeps a 14rem floor and takes the leftover height, while the demo keeps its
  natural height with a shrink fallback for content that changes after the
  measurement (its body clips at the shared clip margin, or its stage caps to
  the pane). Content that
  does not fit at all — the demo or an open editor above the table's floor —
  moves the page to tabs, released again when the container grows enough.
- `ArrowUpIcon`, `ArrowDownIcon`, `ArrowLeftIcon`, and `ArrowRightIcon` add the
  set's shaft-and-head direction marks for reordering and navigation; the Icons
  index and snippet playground list them with the set.
- `SelectDropdown` accepts `phoneSheetTitle` to present its list as a titled
  phone bottom sheet (and `phoneSheetMax` to widen the cutoff when the host
  layout stays mobile past the shared phone breakpoint), and `Pagination` uses
  it so the page-size picker opens as a sheet through the mobile layout's
  breakpoint instead of a narrow popover; the sheet and the anchored panel share
  their option rows through `ListboxRows`.

### Changed

- `NumberInput`'s slider no longer re-centers when both `min` and `max` are set:
  a fully bounded field uses the fixed `[min, max]` track, while an open-ended
  field keeps the doubling window that re-centers after a pointer release.
- The Show-code panel keeps the page demo interactive until the editor text
  differs from the generated seed, so demo edits (a DataGrid cell, a typed
  value, a tree edit) now update the snippet source wherever the generated
  source carries that state; a page whose source reads the value from `scope`
  has nothing to rewrite. An edited draft still compiles in place, and the code
  pane's Reset returns to the demo-driven source.
- The AppShell showcase frame caps at its parent height, so a short tabbed Demo
  pane shrinks the shell to fit instead of clipping its bottom; the page block
  now reserves bottom padding for the same edge, and the showcase's
  `--stage-phone-reserve` sizing token is gone because the tabbed Demo pane
  bounds the stage instead.
- DataGrid's Show-code seeds the current cell data as local `$state`, so the
  snippet is self-contained and its controlled editing works without a scope
  binding, matching DataTable's rows.
- DataGrid's demo stage sizes to the grid's own content, capped at
  `min(70vh, 44rem)`: a short grid no longer reserves `70vh` of empty space at
  the props table's expense, and a tall one scrolls inside its body.
- The showcase title-row code toggle now stays visible in the tabbed layout: the
  Snippet tab exists only while the editor is open, opening it from the toggle
  lands on that tab, and hiding the snippet there drops the tab and returns the
  page to the stacked layout whenever the freed editor height lets the props
  table keep its floor.

### Removed

- The showcase title row's demo-visibility eye toggle is gone. The tabbed
  layout's Demo/Props switch already hides the demo, so the stacked title row now
  carries only the code toggle and Reset. The unused `showcase.showDemo` and
  `showcase.hideDemo` message keys are removed from the shipped dictionaries,
  narrowing `MessageKey`, so a consumer that used them must drop the reference.

### Fixed

- `NumberInput`'s slider track stays inside the field's own bounds: a negative
  value with no minimum extends the track downward instead of being clipped at
  zero, and a configured maximum shorter than one step is no longer widened
  past. Keyboard stepping keeps the frozen track until blur (`change` no longer
  releases it), so the thumb advances instead of re-centering on every key.
- A stepper or wheel value that leaves `NumberInput`'s open slider window now
  moves the thumb into the grown track instead of leaving it clamped at the old
  edge.
- `NumberInput`'s slider grows its open window when an accelerated keyboard
  step would leave it, instead of truncating the step at the edge, and resets
  the window when `min`, `max`, or `step` changes.
- A stacked showcase demo no longer shows a phantom vertical scrollbar: its
  body clips at the shared clip margin instead of scrolling, so a control's
  invisible `::before` hit-area overhang (Button, Checkbox, the BaseDialog close
  affordance, ChipDropdown, …) is no longer counted as overflow. Only a tabbed
  Demo pane scrolls.
- The showcase's fit switch presents the pane holding keyboard focus instead of
  always landing on Demo, so an on-screen keyboard that shrinks the layout
  viewport no longer hides the props Value cell being edited, drops its focus,
  and closes the keyboard (which undid the resize and flipped the page back).
- A pointer press on an in-field affordance — `NumberInput`'s steppers, the
  shared clear cross, or a chip's remove button — no longer takes focus from the
  field. On touch the blur used to close the on-screen keyboard and the
  handler's refocus reopened it, a viewport resize pair that blinked any
  height-driven layout (the showcase's own fit rule) on every press.
- `NumberInput`'s steppers keep the field's height on touch: the coarse-pointer
  minimum height is gone and each button can shrink to its half of the column,
  so the lower button is no longer clipped by the column's `overflow-hidden`.
- `colorThemeExtensions` follows the widened theme roster: `graphite` and
  `plum` use the dark editor base and `olive` uses the light base, instead of
  the retired `midnight`/`sky` names.

## [0.4.8] - 2026-12-03

### Added

- `MinusIcon` renders the horizontal bar used for decrement and zoom-out
  affordances; the Icons index and snippet playground list it with the set.
- `TextInput`'s `copyable` renders a copy action beside a normal field. The
  field keeps the same `<input>` and focus when the value gains its first
  character or is cleared.

### Fixed

- `NumberInput`'s `embedded` variant no longer sets its own text color, so the
  caller's `className` owns the text rules as documented.

## [0.4.7] - 2026-12-03

### Added

- `TextInput` takes `textAlign` (`start` / `center` / `end`; logical values that
  follow the writing direction), and `NumberInput`, `SearchInput`,
  `PasswordInput`, and `AutoComplete` forward it. A right-aligned value no
  longer needs a `text-right` class at the call site.

### Fixed

- `NumberInput` keeps a gap of 75% of the field's own horizontal padding
  (`padX`, 6.75px at `md`) between the value and the stepper column, so a
  right-aligned value sits slightly closer to the steppers than a left-aligned
  one sits from the border. The column, its hit area, and the glyph keep their
  size.

## [0.4.6] - 2026-12-03

### Fixed

- `DataTable`'s data scrollports are size containers: a column sized in container
  units now measures the table's real available width (the scrollport's content
  box, net of the card border and a classic scrollbar), so an eight-column
  `12.5cqw` layout fills the scrollport exactly instead of leaving it a
  permanent two-pixel horizontal scrollbar.

## [0.4.5] - 2026-12-02

### Fixed

- `SelectDropdown` keeps the arrow keys on its listbox after a mouse click on
  the trigger in a browser that does not focus a button (WebKit): the open
  panel takes focus, so the page behind it no longer scrolls instead. The
  published `0.4.4` tarball predates this fix, so it ships here.

## [0.4.4] - 2026-12-02

### Added

- `DataTable` columns take `sticky: 'left' | 'right'`: pin a column to that edge
  while the table scrolls horizontally, with the selection column pinned
  alongside the left run. A sticky cell's offset is measured from the rendered
  header cells and re-measured when the scrollport or a pinned cell resizes.
- `Tabs` takes `activePath` + `onSelect` for a controlled selection: the caller
  owns the active path and receives each click, so a switch can be refused (an
  invalid draft) or paired with side effects. Omitting them keeps the internal
  selection, and `pathname` still wins for link mode.

### Fixed

- `DataTable` pinned columns paint above the columns scrolling underneath:
  pinned headers outrank the sticky header band (the selection header too), and
  a pinned body cell keeps its opaque base under the hover tint, so a covered
  column's header or cell content never shows through the pinned column.
- `Tabs` paints the underline strip's baseline across the header row's content
  box, so a caller's horizontal padding keeps its insets and a toolbar above the
  line never clips it. The nav keeps its single-line content basis, so a toolbar
  that no longer fits drops to its own row instead of squeezing the tabs, and a
  toolbar on the row clears the baseline by the tabs' own vertical padding, so
  the gap scales with `size`.

## [0.4.3] - 2026-12-02

### Fixed

- `AppShell` reveals and hides a pane by clipping it instead of squeezing it:
  the pane body keeps one settled width (`--pane-fit`, from the new
  `resolvePaneBodyWidth` and `APP_SHELL_PANE_GUTTER`) while the slide animates
  the wrapper's width, so the pane's text no longer rewraps and its
  `@container` queries no longer flip mid-slide. The body anchors to the moving
  seam, so the left pane slides in from the left and the right pane from the
  right. At rest the body still matches the wrapper exactly, including
  `mode="docked"` in a narrow container.

## [0.4.2] - 2026-11-23

### Added

- `AppShell` takes `size` (the shared `SIZE_PX` axis, default `md`): it scales
  the top bar as a unit — header/footer padding, the band gap, the icon-to-title
  gap, the title font, and (through the header snippet's `api.size`) the drawer
  toggle's icon and box — so the band height follows. The panes keep their own
  widths and spacing, and `md` reproduces the previous values exactly.
- `AppShell` takes `motion` (default `true`): `false` swaps a pane open and
  closed without the sideways slide, for a shell whose drawer should appear
  instantly; a user's reduced-motion preference still forces the instant swap.
- `CollapseIcon` and `ExpandIcon` join the icon set: the rounded panel split by
  a divider, with a chevron inside the left pane pointing at the edge it
  collapses toward (`Collapse`) or into the panel (`Expand`), so a drawer
  toggle swaps the pair as its pane opens and closes.
- `NumberInput` accelerates its step on a modifier: Alt or Shift with
  ArrowUp/Down, the wheel, or a stepper click moves `step × 10` at once, and
  both modifiers move `step × 100`, keeping the same clamp, snapping, and
  written decimals as a single step. A shifted wheel arrives as a horizontal
  delta, so the focused field reads that axis instead of scrolling the page
  sideways.
- `NumberInput` takes `slider` (default `false`): an inline range under the box
  scrubs a long numeric range, starting at the field's minimum and doubling from
  the current value on the right. The bounds freeze for the whole interaction so the
  thumb maps linearly instead of compounding, and the range shares the field's
  clamp, step, disabled state, and `oninput`.
- `Menu` takes `triggerVariant` (default `secondary`): the trigger's shared
  `Button` skin, so a `ghost` menu sits borderless in a row of icon actions
  without restating the Button's variant utilities in `triggerClass`.

### Changed

- `AppShell`'s header and footer bands use `p-3` at every width instead of
  `px-3 py-3 sm:px-4`, so a consumer's panes can share the same 12px inset at
  every breakpoint and the header's drawer toggle sits flush with the pane
  content with no negative margin.
- `NumberInput`'s stepper chevrons shrink by 20% (`stepperIcon` `0.75` → `0.6`,
  9.6px in the md stepper slot), so they read lighter beside the value while
  the gutter, radius, and button boxes stay unchanged.
- `Button` centers its label and icon on one axis: the inner row's
  `items-center` replaces the former `0.1×` label nudge, so a button's label
  sits on the same text axis as an adjacent text field and no per-part
  translate offsets the glyph.
- `EditableText`'s field padding is 20% tighter than the shared field chrome
  (`padX` and `padY`): a name fits a compact row beside its actions while the
  shared font, line, radius, and alignment stay unchanged.

### Fixed

- `NumberInput` reads a caller-provided grouped value (`25,291.00`) from its
  full amount instead of stopping at the first comma, so a stepper click,
  Arrow key, wheel, or blur steps `25,291` to `25,292` rather than `26`.
- `EditableText`'s hover-only edit and copy actions no longer reserve the row's
  action gap in display mode: the label's own horizontal padding already
  separates them, so a name that fits the field is no longer truncated by
  controls that appear only on hover.

## [0.4.1] - 2026-11-20

### Added

- `ClearButton`: the standalone clear affordance, sharing the clearable
  field's trimmed cross (`0.625×` of the size axis) and reserved pointer box
  (`1×`), with a localized “Clear” accessible name and optional `size`,
  `disabled`, and `tooltip` props.
- `DataTable` column filters: `columnFilters` adds a funnel trigger to every
  `filterable` column's header, opening a portalled panel with a free-text
  autocomplete of that column's values (`filterOptions` overrides them).
  `filters` is bindable and `onFilter` reports every change, so a remote table
  filters server-side while a table that owns its full rows filters locally; a
  `ClearButton` beside the search box clears them all.
- `DataTable`'s sort arrows stay visible at rest, so the active direction reads
  without hovering, and the column-filter funnel rides right beside them.
- `FilterIcon` gains a `sheets` variant — three decreasing bars, the lighter
  spreadsheet-style filter mark the table header uses; `regular` stays the solid
  funnel. A filtered column keeps the bar mark, switching it to the accent ink
  with a small dot badge, so the glyph's shape never changes with state.
- `createTableModel` takes `initialFilters` and exposes `filters`,
  `setFilter`, `clearFilters`, `activeFilterCount`, and `allRows`; column
  filters run ahead of the search in the filter → sort → page pipeline.
- `DataTable` keeps loaded rows visible while `loading`, setting `aria-busy`
  and overlaying a spinner, and clamps an out-of-range `currentPage` by
  reporting `onPageChange(totalPages)` once when a remote total shrinks.
- `AutoComplete` reports its live text through `onInput` (typing, clearing, or
  an option pick), beside `onSelect`.

### Changed

- `Button` takes the text field's text metrics — font, radius, line box, and
  vertical padding — so one size step gives the same label size and the same
  outer box across controls: the label is the field's `0.875` ratio (14px at
  `md`) instead of the compact `0.8125`. The glyph keeps the shared icon ratio
  (13px at `md`). A borderless variant (`primary`, `danger`) carries a
  transparent `1px` border, so its outer box matches a bordered variant and a
  text field instead of landing 2px shorter beside them.
- `Button`'s label carries a small optical nudge (`0.1×` the size) so text
  without descenders centers in the box instead of sitting high; the box height
  and padding are unchanged.
- An icon-only `Button` renders its glyph 15% larger while the button box and
  icon slot stay unchanged.

### Fixed

- `NumberInput` writes a value back with as many decimal places as the step or
  the entry it replaces, whichever is longer: a fractional step pads a coarse
  entry (`1` with `step={0.5}` renders `1.0`) and a finer entry keeps its digits
  (`1.25` stepped by `0.5` renders `1.75`) instead of rounding to the step.
- `DataGrid` cell text sits on the row's own box: the cell editor is a block
  element, so a cell no longer grows by the line box's descent below the text
  and the value centers in both the header and body rows.

## [0.4.0] - 2026-11-19

### Added

- `DataTable` managed mode: pass a `model` from `createTableModel`
  (`components/use-table-model.svelte`) and the controller owns the search
  filter, the sort order, the page slice, the selection set, and the footer,
  while the component only renders them. The pipeline is filter (searchable
  columns) -> sort (`sortValue`, or the row property; numeric-aware locale
  compare, missing values last in either direction) -> page, the search term
  resets the page, and the selection is pruned to the filtered rows. A managed
  table marks every data column sortable by default (`sortable: false` opts
  out), matching the list-table convention.
- `DataTable` batch toolbar: `toolbar`, `batchActions`, and `toolbarEnd`
  snippets over the selected rows plus a clear-selection callback, the
  `selectionCountPosition` summary, and the built-in Export/Clear pair
  (`selectionActions`, on by default in managed mode, with an optional
  `fileName` and export mapper).
- `DataTableColumn` takes `sortValue` and `searchValue` accessors, so a
  computed cell sorts and filters by its underlying value instead of its
  rendered markup.
- Shared `table.selected`, `table.export`, `table.exportSelected`, and
  `table.clearSelection` labels.
- `SelectDropdown` takes `leading` and `trailer` snippets: a leading block in
  the trigger's flex row and content outside the trigger. The trigger's
  `trailing` slot stays internal to the chevron, so no caller adornment
  competes with the marker.
- `TextArea` takes the shared `ClearableProps` (`clearable`, `clearLabel`,
  `clearPlacement`, `onClear`) plus `defaultValue`: the shared clear cross
  overlays the first line, reserves the same gutter and outside slot as
  `TextInput`, and resets to the baseline, with the same disabled/read-only
  behavior.
- `Tooltip` takes `size`: the hint box's font, line, padding, and radius follow
  the shared axis while `md` keeps the previous `text-xs` box, and the shipped
  `.st-tooltip` class reads the same custom properties with `md` fallbacks.
  `Button`, `Chip`, `BarChart`, `StructureNode`, and `DataTable` forward their
  own `size` to every hint they render.
- `CodeEditor` and `LazyCodeEditor` take `size`: the editor's font, content
  padding, playback-mark radius, and frame radius follow the axis, and a size
  change reconfigures the colour theme so the caret, scroll position, and
  selection survive. The lazy surface forwards it and scales its loading text.
- `DataTable` and `DataGrid` cells follow the size axis: text, line, padding,
  the selection column, the width-engine floor, the row handles, and the label
  row all read one metric set, and `md` keeps the previous cells plus the
  exported width constants.

### Changed

- `Tabs`'s default `variant` is `underline`; the segmented pill row is opt-in
  with `variant="segmented"`.
- `DataTable`'s `rows` and `rowId` are optional, because managed mode supplies
  both; a custom footer in managed mode follows the model's "another page
  exists" rule unless `showPagination` is set.
- `DataTable`'s managed controller defaults to 20 rows per page, and
  `Pagination` (so the table footer) offers `100` as its last default page-size
  choice: `[10, 20, 50, 100]`.
- `Pagination`'s footer gaps scale with `size`: the row gap and the extra
  section gap before the page-size group replace fixed utilities, and the
  section gap takes a 20% trim.
- `SelectDropdown`'s trigger and option rows now consume the input chrome's own
  `--input-*` text metrics instead of a parallel `--sel-*` set, and the
  filterable trigger renders its chevron as the field's `trailing` adornment.
  `SELECT_RATIOS` gains `chevronTextGap` for the label→chevron gap.
- `AutoComplete` and `TagInput` now share one entry and navigation policy: focus,
  a click, or typing reopens a dismissed suggestion list, and an unmodified arrow
  drives it on the dropdown and text-entry combobox surfaces (an `ArrowUp` on a
  closed list opens it onto the last row). `TagInput` now leaves a modified arrow
  (Shift/Ctrl/Alt, Home/End) to the text field, like the other surfaces.
- `TagInput`'s `Escape` dismisses the suggestion panel while keeping focus and the
  typed draft (it used to clear the draft first); typing, clicking the field, and
  either arrow reopen the panel, and `Enter` with it dismissed commits the draft as
  tag(s) instead of taking a list row.
- Every sized control's own chrome now follows its axis instead of staying at
  `md`: corner radii, internal gaps, container padding, and the grid/table shell
  geometry. `DataTable`'s `dense` step is its own ratio set rather than a
  multiplier of the normal cell.

### Fixed

- `ArrowUp` on a closed listbox opens it onto the last row and reveals it, so
  `TagInput`'s `Enter` accepts that row after the explicit navigation instead of
  committing the draft. `SelectDropdown`, `ChipDropdown`, and `AutoComplete`
  share the same behavior.
- `TagInput` keeps its entry beside the last chip while the row has room: the
  input's minimum width is now a size ratio (`inputMinW`, `0.75`) instead of a
  fixed `6rem`, so a row with space no longer wraps the caret onto an empty line
  and a partially filled row no longer doubles the box's height. The hint renders
  only while no tag occupies the row, so a narrow remainder never clips it.
- `TagInput` renders at the same height as a same-size `TextInput` or
  `SelectDropdown` trigger: the container's vertical padding now carries the
  remainder of the shared field padding instead of adding the inner input's
  share on top of it, so an empty tag row no longer sits taller than the fields
  beside it, and the empty and filled boxes keep one height.
- `TagInput`'s clear cross rides the shared `TextInput` clear affordance: the
  same trimmed button inside its reserved slot and gutter, anchored to the first
  tag row so wrapping tags never move or enlarge it.

## [0.3.1] - 2026-11-14

### Added

- `Tabs` takes `variant` (`segmented` default, `underline`), replacing the
  second tab component.
- `Chip` takes named `variant` (`cyan` default, plus sky, violet, amber,
  fuchsia, emerald, rose, and neutral) and `appearance` (`soft` default,
  `solid`, `outline`) tokens; `chipClass` stays the full override.
- `Pagination` takes `variant` (`numbered` default, `compact` summary).
- `Toast` takes `variant` (`soft` default, `solid`, `outline`) beside its
  severity `type`.
- A showcase props coverage gate in `npm run check`: every prop a component
  declares has a props-table row, and every primitive-typed row has an editor.

### Changed

- `TextInput`, `NumberInput`, `SelectDropdown`, and `TextArea` share one
  `variant` axis (`bordered` default, `embedded`); `AutoComplete`, `DateInput`,
  and `DateField` forward it, so a field no longer re-declares another
  control's chrome.
- `TagInput`'s default palette cycles the shared chip tokens instead of keeping
  a second palette.
- Every primitive prop in the showcase props tables is editable, including the
  previously read-only Chip `active`, Copyable `copyText`, Button `form`,
  Resizable `pointerOnlyHandles`, DataTable `bordered`, and BaseDialog
  `ariaLabel` and `dismissDisabled`.

### Fixed

- `DataTable` and `DataGrid` sort arrows sit on a 4px gap.

## [0.3.0] - 2026-11-03

### Changed

- The CodeMirror packages used by the editor are optional peers, so a consumer
  that never renders the editor no longer installs them.
- The README leads with the package instead of the showcase app, and the package
  ships a changelog.
- Tailwind CSS v4 is a declared peer dependency, because the stylesheet imports
  Tailwind rather than shipping compiled CSS.

### Fixed

- The shared-parity gate resolves SvelteKit 3 subpath imports (`#lib/*`) from
  each app's manifest, so a migrated app's references no longer read as dead
  ports.
- The test-layout gate no longer requires the generated `.svelte-kit/tsconfig.json`
  that SvelteKit 3 stopped writing.

## [0.2.1] - 2026-11-03

### Added

- Partial `ratios` overrides on every sized input-family control, so a caller
  can retune one metric without replacing the whole set.
- A ratios row on every sized input showcase page.

### Fixed

- Ratio resolution is shared between the field controls instead of repeated
  per control, closing the gaps where an override reached only some metrics.
- The showcase rejects non-positive ratio overrides.

## [0.2.0] - 2026-11-01

### Changed

- The app-private root is split into `state/` (theme, web settings) and
  `showcase/` (shell, playground, index), and the shared i18n store and storage
  helpers live in their own `src/lib` folders.
- The shared-parity gate resolves a consumer's package imports back to canonical
  source and fails on a path the tarball no longer ships.

## [0.1.10] - 2026-11-01

### Added

- `DataGrid` accepts an app storage prefix for persisted column widths.
- The shared surface publishes in place: `svelte-package` compiles `src/lib`,
  the build prunes server-only source and tests, `publint` lints the result, and
  `publish:check` installs the packed tarball into a scratch consumer.
- A caret-at-end keyboard-focus action for fields that edit a label in place.

### Changed

- The showcase shell moved out of the package source into the app-private root.
- `SelectDropdown`'s trigger and option rows take the text field's box, so a
  select sits level with a `TextInput` in one row.

## [0.1.7] - 2026-10-25

### Added

- Initial public release: the shared Svelte 5 components (inputs, selects,
  dialogs, tables, grid, tree, charts, editor), the icon set, actions, the i18n
  store, and the size and persistence helpers, with the showcase app that
