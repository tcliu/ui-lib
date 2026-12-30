# AGENTS — ui-lib

Project-specific development conventions for the UI Library web app.

## Agent progress

- For non-trivial tasks, follow `~/.agents/references/agent-progress.md` alongside the primary skill; trivial single-step edits skip it.

## Skill routing

- Trivial single-skill requests invoke the matching skill directly, without routing; route non-trivial, composite, or ambiguous requests through the `skill-routing` skill.
- Honor the selected skills' approval, verification, and scope constraints.

## File editing

- Edit the smallest range: put only the changed lines and their complete final content in the body; on a rejection or a changed file, re-read and issue a new minimal edit instead of retrying.
- An `edit` rejection saying the body "restates" adjacent lines means unchanged context lines leaked into the body: shrink the range to exactly the lines that change and resend; do not retry the same payload.

## Read first

- Read the shared references applicable to the files being edited before
  editing, keeping pre-edit investigation within the read cap in `~/.agents/references/agent-progress.md`.
- Before changing a documented surface, read its managed doc (`ARCHITECTURE.md`, `docs/design.md`); the source wins, and the doc is fixed in the same change.
- Before `read` on a path not seen in prior output or a listing, run `glob` to confirm it instead of guessing names or worktree paths.
- If a `~/.agents/references/...` path is missing, the config root is unconfigured: ask the user for its path once and use it for the session.
- When reviewing completed work, follow the `review` skill and report
  findings with severity, location, rule, and fix.
- When a task is ambiguous, ask the user to clarify or present up to three concrete options before editing, to avoid unwanted changes.

## Shared surface conventions

The repository hosts both the browser app and the npm package: `src/lib` is the
canonical shared source and ships as the package, `src/app` holds app-private
code, and `src/routes/components/<slug>/` hosts the showcase pages. Module map,
entry points, layering, and the package, prune, publish, and parity mechanics
are in `ARCHITECTURE.md`.

### Package and source layout

- Never add an `$app/server` guard import to silence the packaging warning; the
  build prunes server-only output instead (mechanism in `ARCHITECTURE.md`).
- Import through `#lib/*`, `#showcase/*`, `#appLib/*`; shipped source never
  imports `$app/*` (use `#lib/app-environment.js`).
- Read server env from `$app/env/private`; declare each variable in `src/env.ts`
  with `defineEnvVars`, never `$env/*`.
- Write the changelog entry for a version before bumping: `publish:check` fails
  when the newest versioned section (`## [x.y.z]`) does not name the manifest
  version; an `## [Unreleased]` section may sit above it.
- `README.md` is the npm page: package first, showcase below, no links to
  repo-only files.
- A host toolchain needed at runtime is a required peer; a dependency only one
  optional surface needs is an optional peer plus a dev dependency.
- A shared component originates here: a sibling adds it here, republishes, then
  consumes it from the package; fix shared code here first, never fork without
  syncing back.
- A consuming app imports the package by name; the package and app i18n stores
  share one context key, so the app merges its dictionary over the shared one.
- Scripts read the package name from the manifest, never repeat the scope;
  dependencies used only by the app's scripts or server stay in
  `devDependencies`.
- Reuse the existing shared control for a concern; keep app-private UI out of
  the shared directories (inventory in `ARCHITECTURE.md`).
- Give `src/lib` a folder only when two of its members import one another; never
  group by kind.
- An app-only module belongs outside the package source (`src/app`).
- A module only the server runtime and scripts use lives in `src/lib/server/`,
  and the scripts import that same file.
- An app-owned value rides a shared default plus an app-supplied override, so
  the shared module stays byte-identical; a per-app literal is the exception the
  parity gate whitelists.
- A module whose only per-app part is such a value is package-owned; its marker
  survives only for app content no call site can supply.
- A keyed `localStorage` surface layers a generic prefix-chain store under a
  typed domain wrapper; the caller passes its own prefixes, never a module-level
  `configure` call.
- `npm run check` proves shared parity: a change is complete once siblings are
  re-ported or a fork is declared in `shared-parity.json`; a renamed module must
  reach every consumer.
- Keep shared scripts byte-identical: read per-app values from ungated app
  files, never hardcode an app name or path.
- Keep generic cross-project CLIs (worktree, dev-server, e2e runners) in
  `scripts/` as canonical shared copies; `tools/` holds repo-local gates and
  package tooling. Mechanism in `ARCHITECTURE.md`.

### Inputs and fields

- Tag editing stays one shared control (`TagInput`); map an app's richer tag
  object to `string[]` at the call site.
- A tag entry uses `inputMinW` as its caret floor and flexes over the row; the
  field matches TextInput width, height, radius, padding; the chip keeps zero
  vertical pad with border-box height on the tag line. `fullWidth` spans row
  and entry.
- `TagInput`'s `Escape` dismisses the suggestions while keeping focus and the
  draft; typing, a click, and an arrow reopen them.
- The text-entry comboboxes share `combobox-entry.ts` and `handleListboxNavKey`;
  only `Enter` stays per surface.
- The dropdown and menu surfaces compose `use-listbox.svelte.ts` (and
  `ListboxPanel` where it fits) with `use-listbox-selection-sync.svelte.ts`;
  never re-wire the helpers by hand.
- Overlay dismissal runs through the shared stack in `use-dropdown.svelte.ts`:
  registration, containment-based nesting, topmost-only Escape dispatch, and
  outside-click/focusout ownership that includes owned child panels.
- A filterable option list uses `useSelectFilter.svelte.ts` with `fallbackToAll`
  off for a matches-only list, normalizes through `normalizeOptions`, and
  resolves a label through `optionLabel`.
- Free-text suggestions stay one shared control (`AutoComplete`), filtering to
  matches only and hiding the panel when nothing matches.
- Give `DateInput` and `DateRange` their `theme` prop instead of forking them
  for a different palette.
- Extending a shared control keeps the current behavior default, makes new
  behavior opt-in, and mirrors sibling prop names, optionality, callback
  payloads, and edge behavior (`~/.agents/references/ui-patterns.md` Shared
  components).
- `SelectDropdown` derives its trigger label from the committed value; pass
  `buttonLabel` only to override it.
- `SelectDropdown` exposes `leading` and `trailer`; its `trailing` slot belongs
  to the built-in chevron.
- `TextInput` and its single-line composites (`NumberInput`, `SearchInput`,
  `PasswordInput`, `AutoComplete`) extend the shared chrome, `TextAlign`
  utilities, sizing, and `TextEntryProps` (`value`, `ariaLabel`, `placeholder`,
  `textAlign`) contracts in `input-chrome.ts`/`field-props.ts`; `TextArea` and
  the tag row declare their own.
- A single-line field takes `size`, `ratios`, `variant`, `hideOutline`, and
  `fullWidth` from `field-props.ts`'s `FieldChromeProps` (`TextArea` keeps its
  own multi-line set); a composite forwards `fullWidth` so the whole control
  stretches.
- A single-line field forwards `className` (append) and `inputClass` (replace)
  to its inner input; `TextArea` does the same.
- `TextInput`, its composites, and `TextArea` forward `id`, `name`, `disabled`,
  `required`, and `readonly` where their input supports them; `AutoComplete`
  omits `readonly`. The date fields expose prompt/name/ref instead. A custom
  trigger (`SelectDropdown`, `ChipDropdown`) exposes `disabled`.
- A text field exposes its native input as bindable `inputRef` (`DateInput`
  binds the single field and `DateRange` the `from` end), keeping `focus()`
  where it exists.
- A caller-supplied placeholder never names a control: `AutoComplete` exposes
  `id`, `TagInput` and `DateInput` take `ariaLabel` (a date field's `label`
  still names it by default).
- Both filterable dropdowns expose `filterLabel`/`filterPlaceholder` and
  `emptyLabel` (default `dropdown.noOptions`); a disabled `SelectDropdown`
  never opens.
- A bordered single-line field keeps a size-scaled default width
  (`TEXT_INPUT_RATIOS.width`), `NumberInput` a narrower one for its stepper
  column; `fullWidth` opts into the row. `embedded` and caller `inputClass`/
  `inputStyle` leave sizing to the caller; a table cell keeps that width.
- Every ratio-driven component exposes one partial `ratios` prop over its
  exported set and a `componentRatiosField` showcase row; demo snippets emit
  overrides through `ratiosAttrLine` or `ratiosAttributeFragment`, and
  `tools/check-ratio-overrides.mjs` enforces prop, row, and snippet for
  registered surfaces.
- Ratio sets hold independent knobs: derive interdependent metrics in a
  resolver (`withLine`, clear inset, `line` from `font`, ticks/corners from
  `box`, affordances from icon share, `trackArea` from `thumb`), hand inner
  fields their subset via `fieldOverrides`; showcase JSON validates the base
  set.
- `NumberInput`'s `showControls` hides only the stepper overlay; `embedded` is
  what hands the box to the caller, so pair it with `hideOutline` for a
  borderless field.
- A `NumberInput` value it writes back keeps the longest precision among step,
  grid origin, written bound, and entry text; exact bounds stay exact, and a
  valid in-range entry keeps its digits unless a clamp or snap changes it.
- `NumberInput`'s `snapBase` sets the step-grid origin and wins over `min`,
  which remains a clamp; without either the field does not snap.
- `NumberInput` accelerates on a modifier: Ctrl, Alt, or Shift means ten steps,
  any two a hundred, all three a thousand, on the field arrows, steppers, and
  slider keys; Alt/Shift also step the wheel, a shifted wheel reads horizontal,
  ctrl-wheel zooms.
- A clearable field extends the shared `ClearableProps` group (generic when the
  value is not a string), never re-declares it or hand-rolls a cross.
- An in-field affordance (clear cross, stepper, chip remove) never takes pointer
  focus: a press that blurs the field closes the touch keyboard, and refocusing
  reopens it — a resize pair that blinks a height-driven layout.
- A standalone clear action is `ClearButton`, never a default `Button`.
- A clearable multi-row field (`TagInput`, `TextArea`) anchors its cross to the
  first row or line, not the field's height.
- A search field hides the browser's native `::-webkit-search-*` cancel glyph,
  so its only clear affordance is the shared cross.
- A `number` Value cell driving live interaction state stays non-clearable.
- A numeric interval control is one `NumberRange`: two `NumberInput` ends,
  optional `slider`, bindable `from`/`to`, optional open `min`/`max`, with
  pure bounds math in `number-range-core.ts` (behavior in `docs/design.md`).
- Sliders are the standalone `Slider` over ordered `values`, shared by
  `NumberInput`, `DateInput`, `NumberRange`, and `DateRange`; never fork a
  slider (`SLIDER_RATIOS`, `slider-core.ts`).
- Keep slider window math in `slider-window.ts` (shared helpers/types, range
  refit/growth modules re-exported through it); reuse its refit, growth, and
  freeze rules instead of re-deriving them (`docs/design.md`).
- `DateInput` and `DateRange` take `slider` (default off) and optional
  `min`/`max` ISO day bounds; reuse `Slider`, preserve a `time` clock, and
  share the range gap through `SLIDER_GAP_RATIO`.
- Range clearable crosses extend `ClearableProps`: `NumberRange` and
  `DateRange` (no `clearPlacement`) sit after the fields row, `DateRange`
  adding `clearGap`; `DateInput` defaults outside (`inside` left of calendar).
  Follow `docs/design.md` for visibility/reset; numeric `filterRange` filters
  use `NumberRange`'s cross, date filters keep `ClearButton`.
- A composite field uses `TextInput`'s `trailer` slot for content outside the
  field area rather than re-declaring an input.
- `FormField` carries `layout` (`stacked` default, `inline` label column at
  `>=sm`) so a form row aligns labels without forking the wrapper.

### Data views and layout

- Spreadsheet editing stays `DataGrid`; its `size` scales the cells and the
  grid's own geometry from one metric set. Keep its ARIA grid pattern and its one
  scoped `svelte-ignore`; never add another.
- Grid history runs through the shared `useHistory` in manual matrix mode
  (`use-grid-history`), keeps grid-scoped shortcuts and focus restoration, and
  clears stacks by recreating the controller on a controlled value replacement.
- Tabular display stays `DataTable`, with `FieldTable` for `FieldConfig[]`
  props tables; pagination is optional and `dense` is its own ratio set.
- `DataTable`'s `layout` selects `flow`, `sticky` (footer pinned in the
  enclosing scrollport with shell-gap bands), or `fill` (bounded parent, fixed
  header, body-only scroll); never style the shared footer from a wrapper.
- Keep the last row's own bottom cell border in `DataTable`'s `fill`/`sticky`
  layouts so the pinned footer cannot clip the table's bottom line; `flow`
  drops it.
- A pinned `DataTable` sticky footer clips the scrollport to its rounded bottom
  corner above the band; never draw a duplicate border on the footer.
- `FieldTable`'s Value column keeps room for a select trigger, its clear cross,
  and the apply eye; an enum/size toggle row wraps its eye under the select, and
  narrow non-area rows wrap the history group beneath the editor.
- `FieldTable`'s Prop, Type, and Default columns carry `DataTable`'s text header
  filter; Default reads `defaultValue` through `searchValue`.
- Sticky columns are `DataTable`'s per-column `sticky: 'left' | 'right'`; the
  selection column pins with the left run, never a second table.
- Per-column filtering stays `DataTable`'s header filter: `filterable` renders a
  funnel trigger; `filterMultiple` uses a `TagInput` ORing a `string[]`, and
  `filterRange` uses `NumberRange` with `{ min?, max? }` inclusive bounds.
- `filterDateRange` uses `DateRange` with inclusive ISO `{ from?, to? }` days,
  and `filterDateTimeRange` uses it with `time` and inclusive ISO
  `{ from?, to? }` date-time instants; remote tables supply `onFilter`.
- A filterable `DataTable` with `showSearch={false}` omits the clear-filters
  cross and, without `chooserColumns`, the empty filter toolbar row; column
  triggers, per-column clears, and the chooser remain.
- Tree/JSON-shaped display stays `StructureTree`. Per-node Undo/Redo/Reset uses
  `useHistory` via `use-structure-history`, shows all three once edited,
  propagates edits to ancestors/changed descendants, and clears descendant
  histories on structural edits or container reset (positional paths).
- Charted data stays `BarChart`; tones live in `chart-tones.ts` as literal
  palette utilities, and a footprint override is its `height` prop beside
  `size`.
- Two-axis resizing stays `Resizable`, never a reimplementation of pointer
  capture and keyboard nudges.
- Resize handles are focusable `role="separator"` widgets carrying
  `aria-valuenow`/`-min` and `-max` when finite (max omitted for an unbounded
  edge); keep the two documented scoped `svelte-ignore` comments.
- Never combine `align` with `className` on `Buttons`: the custom class replaces
  the row and drops `align`; spell the row out.
- `Buttons` takes `size` for the gap between its buttons (its only metric); a
  custom `className` replaces the row and drops the gap.
- The `AppShell` aside carries no padding; left-pane content owns its spacing.
- The root `AppShell` `content` defaults to `3xl` (1920px; `full` or `md`–`5xl`
  up to 3840px centers the main column), page shells own `px-4`/`sm:px-7`, and
  the showcase sets `content="3xl"` with `ShowcasePage` filling that column.
- The showcase chrome mirrors the consuming apps: the header keeps `flex-wrap`
  on the shared `p-3` band with its drawer toggle in the bordered `secondary`
  box, and the picker row and list share one `px-3` inset at every width.
- `AppShell` pane presentation derives from one container-measured `floating`
  boolean, never viewport breakpoint classes; docked and floating are the only
  presentations (mechanics in `ARCHITECTURE.md`).
- A floating showcase picker dismisses itself on a route change; the docked pane
  stays put, and only the user's own toggle writes a preference.
- An `AppShell` slide reveals the pane by clipping it, never by reflowing it:
  the pane body keeps one settled width (`--pane-fit`) while the wrapper
  animates.

### Size axis, glyphs, and chrome

- Labels resolve as `$derived(prop ?? i18n.t('key'))`; a consuming app's locale
  dictionaries define the shared keys (list in `ARCHITECTURE.md`).
- Component attributes stay camelCase.
- A sized component exposes one numeric size dimension (`xs`–`xl` aliases of
  `SIZE_PX`) and scales every metric by a fixed ratio; derive an interrelated
  metric from its base.
- A composite embedding sized controls exposes `size?: SizeInput` and forwards
  it to every inner sized control, defaulting to `md`.
- `AppShell` takes the shared size axis for its own chrome and hands the step
  to the header snippet; pane widths and pane spacing stay the caller's.
- `SelectDropdown`'s trigger and its option rows take the text field's box;
  never tune the select padding beside the input's.
- `Pagination`'s page blocks match the page-size dropdown trigger's height; a
  page cell is square at rest and widened only by its own label, and the jump
  field puts its caret at the end (`caretAtEnd`).
- `Pagination` takes `variant` (`numbered` default, `compact` summary); compact
  keeps previous/next around the `pagination.pageOf` summary and omits the
  page-size selector.
- A dialog panel's footprint is `BaseDialog`'s `widthVariant`/`heightVariant`
  (or the `size` shorthand; an explicit variant wins), not a size metric scale.
- Size svg primitives take `size` attributes, never classes.
- A `Button` takes the text field's text metrics, so one size step is one label
  size and one row box; `primary`/`danger` carry a transparent 1px border and
  `ghost` stays a bare inline affordance.
- A sized control's icon slot is the size dimension (`icon` ratio `1`) while the
  glyph renders at `ICON_RATIO` (`0.8125`); an icon-only `Button` renders it 15%
  larger (`0.934375`) in the same box.
- An in-field affordance glyph rides a trimmed share of the icon slot (`0.625×`
  for chevrons and clear crosses, `0.6×` for steppers, `0.8×` for the date
  panel's clear, `0.9×` for the search icon).
- `ChipDropdown` scales on the shared axis, calibrating `md` to the original
  chip, and reserves the clear slot so clearing never resizes it.
- `Chip` owns its size-scaled spacing; `chipClass` supplies color and the pill's
  shape.
- A chip color is a named `variant` with `appearance` (`soft` default, `solid`,
  `outline`) from `chip-variants.ts`; `chipClass` stays the full override.
- `FormField` and `Tabs` scale their own chrome on the shared axis; controls
  slotted into a `FormField` stay the caller's to size.
- `Tabs` takes `variant` (`underline` default, `segmented`, `stacked`,
  `footer`), optional per-tab `icon` snippets, and `matchPath="prefix"` for
  subpath-active route links; stacked pane roles and floors ride `pane`
  (`grow`, `minHeight`), and a bar renders nav-only when no tab carries
  `content` or `toolbar`.
- A `Tabs` strip is a `nav` landmark only in route mode; a selection strip is a
  labelled `group`, since its buttons navigate nowhere.
- `Tabs`' `activePath` + `onSelect` make the caller own the selection, so a
  switch can be refused or paired with side effects; `keepMounted` keeps every
  pane mounted and hides the inactive one.
- `Toast` takes a presentation `variant` (`soft` default, `solid`, `outline`)
  beside its severity `type`.
- Date input layout: `DateField` owns the field and calendar; `DateInput`
  renders one field and `DateRange` composes two plus a dual-thumb day
  `Slider`; `size`, `format`, and `theme` live in the field (mechanics in
  `ARCHITECTURE.md`).
- `DateInput`'s day slider reuses the shared single-window math tuned to days
  and preserves a `time` clock; never fork its window logic.
- `DateRange`'s slider spans the fields row, uses `step` defaults (one day, 24
  hours with `time`) and hour ordinals for sub-day steps; its optional
  `from`/`to` callbacks accept `string | undefined` (`docs/design.md`).
- Keep `DateRange`'s empty-end focus hand-off and instant ordering in the pair
  by exchanging a wrong-side commit; never push either into the field.
- A date field edits its value as text: filter to the pattern's characters,
  parse strictly on commit, revert anything else; clock tokens accept partial
  entry with the missing units defaulted.
- A date field's width hugs the `format` pattern in `ch` plus the value→icon gap
  and calendar icon, so the value sits close to its calendar affordance; its
  `fullWidth` is the one opt-out.
- A `time` field's segments carry instead of clamping: 23:59:59 + 1s rolls to
  the next day's 00:00:00.
- Square icon glyphs keep the `0 0 20 20` viewBox with no fit transform;
  `Caret*` keeps its tight 3:2 crop. `npm run check:icons` enforces
  dominant-axis fill over 0.97, containment within 0.6 slack, the 0.01 grid,
  and no transform.
- Every icon composes `IconBase` and forwards `className`/`size`/`scale`;
  `scale` (default `1`, honored within 0.01–100) scales the viewBox around its
  center inside the unchanged box (below `1` insets, above `1` zooms), never a
  transform.
- A glyph whose concept the set already carries is that glyph's `variant`, never
  a second file; register each rendering's stroke treatment.
- Reuse this project's UI primitives; every button is the shared `Button`
  (icon-only through its `icon` snippet), never a raw `<button>`.
- The stepper overlay is a sanctioned raw `<button>` pair: it is pointer-only
  with `tabindex="-1"` because `Button` has no tab-order opt-out, and the field
  arrows plus the slider are its keyboard path.
- A `Button` centers its label and icon on one axis; no per-part translate.
- A composite trigger that renders `Button` (the `Menu` trigger) inherits its
  box, hit area, focus ring, and glyph size, and forwards the shared `size`.
- Icons and buttons take the shared default size: a call site never restates the
  size step, and an icon inside a `Button`'s `icon` snippet carries no `size`.
- Plain-text hints use the `tooltip` prop with `Tooltip`; a disabled `Button`'s
  hint rides its non-disabled wrapper, and a component owning `size` forwards it
  to every hint.

### Cross-cutting

- Ask the user whether to apply changes in the default worktree or a new
  branch/worktree under `.worktrees/`; never pick the location on their behalf.
- Shared components never traverse or manipulate the DOM; the sanctioned
  exceptions and the only permitted `svelte-ignore a11y_*` suppressions are in
  `ARCHITECTURE.md`. Never suppress `state_referenced_locally`.
- Worktree deletion refuses targets with running processes; `--kill` terminates
  and deletes (mechanism in `ARCHITECTURE.md`).
- Z ladder: sticky `z-10`, pinned table headers `z-20`, drawer backdrop `z-30`,
  floating drawer and overlays `z-40`, dev tag `z-50`; a floating pane paints
  above its own backdrop, and overlays stay at or below `z-40`.
- Portal dialogs to `document.body` through `positionPanel` sheet mode.
- Temporary scratch lives in `.tmp/` (plans in `.tmp/plans/`, requirements in
  `.tmp/features/`), never in source or a system temp directory.
- `CodeEditor`/`LazyCodeEditor` load language packs on demand via `docType`;
  `size` reconfigures the theme compartment instead of recreating the view.

### Showcase pages

- Every page gets the same presentation through `Tabs`' `stacked` variant and
  tabs once the props table would drop below its floor; every pane stays
  mounted.
- The DataTable showcase always requests tabs via `forceTabs`, so its Demo pane
  bounds the fill-height and sticky-pagination stages at every size; all other
  demos keep the measured stacked/tabs fit rule.
- A forced-tabs page always lists its Snippet tab and omits the title-row code
  toggle.
- The fit rule reads rendered sizes from the panes, never a constant, and width
  never decides (mechanism in `ARCHITECTURE.md`).
- The fit switch presents the pane holding keyboard focus instead of landing on
  Demo: an on-screen keyboard's viewport shrink would otherwise hide the edited
  field, blur it, and close the keyboard. Track the pane from `focusin`, before
  the post-render landing.
- A tall demo never starves the props table: the props pane holds a `14rem`
  floor and takes the leftover, and the demo pane's `shrink` role is the
  fallback after the measurement.
- `ShowcasePage` pins everything above the props `tbody`, so only the
  `FieldTable` body scrolls and the header band never scrolls away.
- Keep the title-row code toggle in both modes: stacked it opens the editor in
  place, tabbed it opens and closes the Snippet tab (listed only while open), and
  hiding it can release the page back to stacked.
- The Related tab holds the chips that sit under the title on a stacked page.
- The stacked Related row is its own element above the tab host, never an
  `order` move, so exactly one row is exposed and reading order matches.
- An overlay a demo renders portals to `document.body`, never inline.
- The showcase's code panel is a live playground: while the editor matches the
  seed the page demo stays mounted; only a changed draft compiles, and Reset
  returns to the page demo.
- A Show-code snippet reproduces its static demo exactly, never including a
  shell-owned resize frame.
- A demo for a width prop places the field as a direct item of the shell's
  full-width demo row (no page-owned column wrapper), so the flag visibly
  changes the box; the value readout stays a sibling.
- A snippet passes page bindings through `scope`; its own data lives in one
  leading `<script>` block, local names overriding `scope` keys.
- Never assign a constructed collection (`new Set()`/`new Map()`) to snippet
  state; the compiler emits a legacy `init()` that throws at root mount.
- The playground executes arbitrary JavaScript and is not a sandbox: never hand
  it app secrets, stores, or fetch wrappers.
- Register every page in `showcase-components.ts` and start it from a close
  existing page (checklist in `ARCHITECTURE.md`).
- The Icons page indexes every glyph in name order, and the snippet preamble
  imports every glyph; a directory-parity spec fails when either list misses one.
- The variant playground control offers every registered variant; a glyph takes
  the chosen one only when it carries it. The Icons page's `scale` control
  drives the shared prop for every glyph, with default `1` omitted from
  Show-code.
- Every page uses the converted shell and is listed in `CONVERTED_PAGE_SLUGS`.
- When a component's props change, update its showcase page in the same change
  (playground state, props rows, snippet builder, tests).
- Converted-page props table: editable props first (primitives, data, snippets,
  A–Z), then function props (A–Z); a function prop, or an object carrying
  functions, stays read-only.
- Every Snippet-typed prop is editable through the markup dialog; demo data with
  no prop row lives in the settings panel.
- Every dialog-backed prop row renders an eye toggle beside the edit icon; a
  toggle-configured primitive row renders it trailing the input.
- Apply an applied prop as `prop={on ? value : undefined}`, never `{#if}`-gated
  children.
- A row's eye off omits an optional prop from the demo and Show-code but keeps
  committed data; a required prop resets to its default.
- Committing a changed value re-applies the eye; Reset restores data and eyes.
- Every page registers its serializable playground state with
  `usePlaygroundHistory` and passes `history` to `ShowcasePage`; no page keeps
  its own Reset handler.
- `usePlaygroundHistory` adapts the migrated `useHistory` controller (page and
  scoped stacks, window shortcuts); keep engine modules faithful to the
  reference and put page mapping in the wrapper.
- History actions read Undo, Redo, Reset in that order (the navigation pair
  first, then the destructive reset); an editable prop row appends those
  controls inline after its apply eye inside the Value cell.
- A prop row whose state key differs from its name declares `historyScope`;
  wrapper pages map those row scopes to top-level state keys with `resolveScope`.
- Start a new eye on when its curated value is non-default, so the cleared form
  reproduces the curated demo and seed.
- The only eye-free dialog row is data applied elsewhere with nothing to
  preserve (data-table `chooserColumns`); record the reason in a code comment.
- Build a required dialog row's eye with `eyeResetToggle`, an optional row's
  with `eyeToggle`; a row whose demo binds the state uses `eyeResetToggle`.
- Declare a `text`/`number`/`tri` row and let `syncFieldsOf` derive its absent
  fallback; never hand-write a `sync.set` repeating it. `set` stays for a bespoke
  setter: an eye row prefilling a literal default takes a custom `read`/`set`.
- Model a curated playground prop as one `Staged<T>` pair, never a value plus an
  `On` flag: read it with `applied`/`appliedFlag`, wire rows with the eye
  helpers, commit with `stage`, never reassign it.
- A Show-code builder takes the pair per prop and applies the eye gate once
  through the shared attribute-line helper, never re-declaring escaping or
  tri-state helpers.
- A `text`/`number` Value cell with an editor sets `clearable`; the long-value
  `TextArea` cell keeps its absolute-fill layout and adds no clear slot.
- A Value cell's Type takes `?` only when the prop is optional; a Value input's
  placeholder is the literal default when the prop has one, else absent.
- Build a dialog-backed prop row with `snippetField`/`jsonField`/`eyeToggle`/
  `eyeResetToggle`/`snippetDialog`, and a `size`/`text`/`boolean`/`enum` row with
  the matching field helper, never an inline literal; every row is a helper or
  declares its `type`, and dialog rows use `jsonField`/`snippetField`.
- The shell owns the snippet preview: a page passes `scope`/`sync` (plus
  `scopeRefresh`/`scopeRefreshWhen`) to `ShowcasePage`, never constructing a
  `SnippetPreview` itself.
- Seed a dialog-backed Value cell from the fallback-resolved demo value; map the
  untouched default back to unset on commit.
- A dialog-backed row round-trips every editable facet its dialog presents, with
  `dialog.valid` rejecting any shape it cannot reproduce; cover each with a
  round-trip spec.
- Close a props-table task only once `npm run check` passes; its showcase props
  gate fails on a missing row or an editor-less primitive row.
- A playground preset that derives other props fills their panel fields from the
  shared builder constants, so demo, Show-code, and live render stay identical.
- Every `size` prop gets a settings-panel control; a control that drives several
  props is a preset, so the props table mirrors it.
- Wide and container-sensitive demos follow the stage rules in
  `ARCHITECTURE.md`; a demo frame carries no inline-start or top padding.
- A stage frame clips with the shared clip margin, never at its edge, so a flush
  control keeps its focus ring or border; the stage's resize handles stay out of
  the tab order.
- A stacked demo pane on a tab-capable page clips at the shared clip margin and
  never scrolls; only the tabbed Demo pane scrolls, so overhang cannot add a
  phantom scrollbar, while a page with no props table keeps scrolling.
- A paginated demo keeps its footer on screen at phone widths: the tabbed Demo
  pane bounds the stage and the table body shrinks under the page's flex layout.

## UI behavior

- Size and space elements from their own box; never compensate a container's padding or margin with a negative margin on an inner element.
- Overhang with a `before:-inset-*` hit area or a zero-footprint wrapper, and tighten stacks with the stack's own spacing (`~/.agents/references/ui-patterns.md`).
- Use the fewest elements: put borders and spacing on existing elements instead of adding `hr`/`div` wrappers, and merge a single-child wrapper into its parent.
- Keep initial layout in CSS so the first paint is correct on mobile and
  desktop; the showcase's measured fit rule is the one exception, must paint the
  stacked base before it lands, and is never copied into a component.
- A text-like field keeps its size step's font on touch as well as desktop: no
  coarse-pointer 16px bump, so the field — text, line, clear cross, and gutter —
  renders identically on both (iOS focus auto-zoom is the accepted trade-off).
- Controls keep their desktop box on touch and at every breakpoint: no phone-only
  floors on icon-only `Button`s, option rows, the `StructureTree` action gutter,
  or clear slots, so mobile and desktop align.
- Keep focusable controls keyboard reachable with explicit focus styles and accessible names; keep non-interactive scroll wrappers out of the tab order (`tabindex="-1"`).
- Bordered triggers, Pagination blocks, and the page-size select use a cyan
  border focus cue over neutral hover, the documented exception to color-only
  focus limits; borderless controls keep focus rings.
- `AppShell` fills its container (`h-full`), the app supplying the viewport box (`h-dvh` wrapper); never `min-h-screen`, `overflow-hidden` clipping, or chasing mobile keyboard gaps (see `cross-browser.md`).
- Icon-only `Button` padding is the same fixed ratio of its size dimension as every other metric; text buttons keep `px`/`py` distinction. Mechanism in `ARCHITECTURE.md`.
- The `ghost` variant deliberately carries no padding for icons or text, so it stays compact; it is the one variant outside the field-frame height rule, its box being its line rather than a control box.
- A ghost text button restores breathing room through `className`; its box stays the shared size step on touch too.
- `ConfirmDialog` routes dismiss affordances to `onCancel` when passed; a discard confirm passes `confirmOnDismiss` so Escape/overlay/close perform the confirm, while destructive confirms keep the safe cancel.
- A dialog's action row sits `gap-4` below its scrolling body (the panel's own header-to-body gap), never flush against it.

## Theming

- Theme palettes live only in `src/lib/styles.css` as `[data-theme]` overrides of
  the Tailwind palette variables; do not add per-component theme conditionals
  or duplicate palette values.
- Ink on vivid accent fills uses the fixed `text-onaccent` token, never a
  remapped slate grade.
- The shared light-family block remaps every accent family the components use as
  ink (`cyan`, `rose`, `emerald`, `amber`, `violet`, `sky`, `fuchsia`, `red`,
  `indigo`, `teal`, `orange` at grades 100–400).
- Add a missing family or grade in that block rather than at a call site;
  `tools/check-theme-coverage.mjs` proves the coverage.
- A tinted slab, banner, or chip on a light surface takes the vivid grade at
  low alpha (`bg-*-500/10`), never a `-900`/`-950` fill, which stays near-black
  under a light theme.
- Adding or renaming a theme means updating every sync point in one change;
  missed sync points silently fall back to the default palette.

## References

- Follow `~/.agents/references/svelte.md` for Svelte 5 runes and effect rules.
- Follow `~/.agents/references/packaging.md` for the package delivery model (in-place compile, exports map, published manifest, republish flow).
- Follow `~/.agents/references/js-ts.md` for module design (coherent responsibility, one-way dependency flow, domain helpers split from presentation).
- Follow `~/.agents/references/tailwind.md` for literal utility classes and attribute-driven palette remapping.
- Follow `~/.agents/references/accessibility.md` for focus management, keyboard access, labels, and reduced motion.
- Follow `~/.agents/references/responsive-design.md` for breakpoints and overlay drawers; this project keeps desktop control boxes on touch, overriding the 44px phone floors.
- Follow `~/.agents/references/portals.md` for portal and overlay positioning, viewport clamping, and flip-when-crowded placement.
- Follow `~/.agents/references/ui-patterns.md` for dialogs, form dialogs, icons, comboboxes, and the two-arrow table sort pattern.
- Follow `~/.agents/references/svelte-i18n.md` for the locale store, the message-key tree, and label resolution.
- Follow `~/.agents/references/cross-browser.md` for browser-owned viewport and keyboard differences.
- Follow `~/.agents/references/reliability.md` for state safety, async flows, and concurrency guards.
- Follow `~/.agents/references/verification.md` for lint, typecheck, and test validation tiering.
- Follow `~/.agents/references/git.md` for commit message conventions and worktree isolation.
- Follow `~/.agents/references/sql.md` for schema and query conventions.
- Follow `~/.agents/references/logging.md` for server-side structured event logging.
- Follow `~/.agents/references/browser-debugging.md` for browser reproduction and evidence collection.
- Follow `~/.agents/references/request-handling.md` to classify a request as a question versus a change request before acting.

## Keeping references in sync

- When a code change establishes or revises a project-specific convention, update
  this `AGENTS.md` in the same change.
- When a code change establishes or revises a generic reusable convention, update the appropriate `$AI_CONFIG_DIR/references/` file in the same change rather than duplicating it here.
- After a behavior-affecting change, invoke the `doc` skill to reconcile the managed docs (`README.md`, `ARCHITECTURE.md`, `docs/design.md`, `docs/spec.md`) in the same change, per `~/.agents/references/conventions-extraction.md` (Document roles).
- Shared reference files under `$AI_CONFIG_DIR/references/` must stay generic: no project-specific paths, component names, routes, or internal identifiers; put project-level details here instead.
- When recording a convention borrowed from a sibling project, describe only the rule and its content; never name the source project.
- This `AGENTS.md` holds development conventions, not feature narratives: keep each bullet to the rule plus its briefest rationale, and run `node ~/.agents/references/agents-audit.mjs` after editing it; architecture detail belongs in `ARCHITECTURE.md` and user-facing behavior in `docs/design.md`.
- Offer `learn` on a correction, approval, or new convention per `~/.agents/references/learning-flow.md`, the single owner of the correction signals; do not restate them here.

## Quality checks

- Trivial non-behavioral edits (docs, comments, strings) need only a targeted
  check (e.g. `npm run check` or the single affected test).
- Release with `npm version <patch|minor|major>` then `npm publish`; reuse an unpublished patch on a local registry by removing the local copy and reinstalling consumers; bump when the public registry advances; never skip a version.
- This app ships no database: it keeps shared DB scripts but no
  `sql/schema.sql`, so deploy never asks about a schema apply and
  `--apply-schema` degrades to a skip; restore a database by restoring that
  file.
- `npm run deploy` preverifies before any remote mutation — public-registry
  lockfile, local Vercel build, reachable target database — and aborts with the
  remote untouched on failure.
- Run the full suite before finishing behavior-affecting changes or handing
  off a worktree:

```bash
npm run check
npm run build
npm test
```

- `npm run check` is the dev completeness gate: `check:local` then `check:siblings`
  (the shared-parity proof).
- `publish:check` runs `check:local` only: a publish proves the tarball, while
  the sibling proof belongs to the change and must not depend on another
  checkout or the registry.
- Run browser e2e with `npm run e2e` (reuses or starts the dev server for this
  project and branch); never start, poll, and kill your own Vite server per
  Playwright run or call `npx playwright test` directly.
- Measure unit coverage with `npm run test:coverage` (vitest v8 provider); use the summary as evidence for test-coverage findings, never as a percentage target.
- A sized component takes radii, gaps, padding, and its own geometry from its `--*` vars, never a literal left at `md`; `npm run check` enforces it (`tools/check-size-literals.mjs`) and intentional statics need a reasoned allowlist entry. Mechanism in `ARCHITECTURE.md`.
- Browser (e2e) specs live one-per-component/concern under `tests/`, with shared helpers not one growing spec; anchor locators on roles, accessible names, or `data-*` hooks, never DOM nesting.
- A unit test lives beside its module (`foo.test.ts`, fixture `*.harness.svelte`); browser specs stay in root `tests/`, with no test-only directory in `src/`, `scripts/`, or `tools/`. `npm run check` enforces it (`tools/check-test-layout.mjs`); shared parity exempts tests and harnesses. Mechanism in `ARCHITECTURE.md`.
- Unit specs rely on the root `vitest.setup.ts` for the shared jsdom polyfills; keep a local override only for a different result (`matches: true`) or a custom animation-frame collector.
- Portaled overlays render under `document.body`, not the demo hook, so anchor those assertions page-wide; match exactly when one accessible name prefixes another (`~/.agents/references/testing.md`).
- TypeScript rides dual installs: keep `typescript@~6` main (`svelte-check` peers only on 5/6) and `@typescript/native` checking via `--tsgo`; promoting to 7 breaks the gate.
