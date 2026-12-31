# Architecture — UI Library

This document describes how the code is organized so you can navigate and
trace behavior quickly. For what the system does and the contracts it obeys,
see `docs/spec.md`; for what the user sees and does, see `docs/design.md`;
for how to write code in this project, see `AGENTS.md`.

## Stack

- **Svelte 5** (runes) + **SvelteKit** (routing, server endpoints)
- **Tailwind CSS v4** (utility-first styling, theme via CSS variable overrides)
- **Vercel** deployment by default (`@sveltejs/adapter-vercel`, Node.js runtime), or **Cloudflare Workers** (`@sveltejs/adapter-cloudflare`, selected by `CF_WORKERS=1`)

## Project structure

```
ui-lib/
├── src/
│   ├── app.html                  # HTML shell, pre-paint theme script
│   ├── env.ts                    # Runtime env declarations (`$app/env/private`)
│   ├── routes/
│   │   ├── +layout.svelte        # App shell: top bar, two-pane showcase, dev tag
│   │   ├── +layout.server.ts     # Passes the DEV_TAG env to the layout
│   │   ├── +page.ts              # Redirects / to the first showcase component
│   │   ├── _chrome/              # App-private UI (this app's chrome; never shared)
│   │   ├── components/
│   │   │   └── <slug>/+page.svelte # One showcase page per component
│   │   └── api/
│   │       └── info/+server.ts    # GET /api/info — project self-card for discovery
│   ├── app/                      # App-private code; never published
│   │   ├── state/                # Runtime app state (theme, web-settings storage)
│   │   └── showcase/             # Showcase harness: the demo shell, not the package
│   │       ├── shell/            # ShowcasePage/ShowcaseStage, nav, stage metrics
│   │       ├── playground/       # Snippet playground (build/sync/source/staged, page-history adapter)
│   │       └── index/            # Component registry + picker
│   └── lib/
│       ├── components/           # Presentational UI components (canonical shared surface)
│       ├── actions/              # Shared interaction helpers (type-ahead, option match, list key-nav)
│       ├── icons/                # Shared icon glyphs
│       ├── i18n/                 # App i18n store and the dictionaries it loads
│       │   ├── store.svelte.ts   # Store, context, label resolution
│       │   └── locales/          # i18n dictionaries (en, zh-CN, zh-TW)
│       ├── storage/              # Keyed localStorage stores
│       │   ├── persist-storage.ts # Generic prefix-chain store
│       │   └── column-width-storage.ts # Typed column-width store over it
│       ├── history.ts            # Shared patch-event history core
│       ├── use-history.svelte.ts # Shared useHistory controller
│       ├── server/               # Server-only: SvelteKit keeps this out of the client bundle
│       │   ├── card.ts           # Shared card contract (normalize + resolve)
│       │   ├── cron-expression.ts # Shared cron parser (scheduler apps)
│       │   ├── logging.ts        # Server-side structured event logging
│       │   ├── log-format.mjs    # Shared log-line formatter (server runtime + scripts)
│       │   ├── sql-rewrite.mjs   # Postgres→SQLite token rewrite (app runtime + scripts)
│       │   └── d1-binding.mjs    # D1 binding name (deploy flow + runtime selector)
│       ├── app-shell.ts          # AppShell geometry, content-width policy, drawer-mode ruler (768px)
│       └── styles.css            # Tailwind entry, theme palette overrides
├── static/
│   └── favicon.svg               # Served as-is (browser tab mark)
├── scripts/
│   ├── deploy.mjs                # Deploy entry (availability/preflight -> interview -> preverify -> pipeline)
│   ├── deploy.config.mjs         # Loads the repo-root deploy.config.json (project-owned selection)
│   ├── _deploy/                  # Pipeline core, preflight/preverify, backend selection, targets + plugins
│   ├── sync-vercel-env.mjs       # Push .env.vercel values to the Vercel project
│   ├── sync-cloudflare-env.mjs   # Push .env.cloudflare values to the Worker
│   ├── heartbeat.mjs             # Liveness heartbeat
│   ├── log-event.mjs             # Structured event logger
│   ├── worktree-manager.mjs      # Shared TUI worktree manager
│   ├── create-worktree.mjs       # Worktree creation CLI
│   ├── register-worktrees.mjs    # Register worktrees with git
│   ├── delete-worktrees.mjs      # Delete worktree branches and checkouts
│   ├── copy-worktree-config.mjs  # Copy gitignored local config into a worktree
│   ├── find-running-apps.mjs     # Probe for running dev servers
│   ├── run-e2e.mjs               # E2E entry point (resolve or start a server)
│   ├── _worktrees.mjs            # Worktree library
│   ├── _terminal.mjs             # Terminal utilities
│   ├── _tui.mjs                  # TUI rendering utilities
│   ├── _interactive-shell.mjs    # Interactive shell utilities
│   ├── env-file.mjs              # Shared dotenv parser
│   ├── db-config.mjs             # Database connection config
│   └── apply-schema.mjs          # Apply the SQL schema
├── tools/                        # Repo-local gates and package tooling (not parity-gated)
├── tests/                        # Playwright browser specs (*.spec.ts)
├── docs/
│   ├── design.md                 # User-facing behavior
│   └── spec.md                   # Behavioral contracts, API specs, constraints
└── .worktrees/                   # Git worktrees (gitignored)
```

`src/lib` groups only modules that import one another (`i18n/` with the
dictionaries it loads, `storage/` with the typed store over the generic one); a
module with no intra-folder import stays at the `src/lib` root. A new folder
needs two members that import one another; never add one that groups by kind
alone (`types/`, `utils/`).

## Entry points to trace

1. **`src/routes/+layout.svelte`** — the app shell and two-pane showcase host.
   Read this first to see the top bar (picker toggle, title, theme/language
   menus), the searchable component list, and the AppShell that separates them.

2. **`src/app/showcase/index/showcase-components.ts`** — the showcase index (`SHOWCASE_COMPONENTS`)
   and browsing groups (`SHOWCASE_COMPONENT_GROUPS`); `/` redirects to
   `/components/base-dialog`. Helpers in `src/app/showcase/` (`ShowcasePage`,
   `SnippetPreview` +
   `snippet-playground.ts`, `FieldTable` rows) compose each page.

## Layering

Showcase pages are thin composition over the shared surface:

```
Route (components/<slug>/+page.svelte + colocated demo-snippet.ts)
  │  composes
  ▼
Showcase shell (src/app/showcase/) + FieldTable rows
  │  drive
  ▼
Shared components (src/lib/components/) + actions/i18n/theme helpers
  │  served by
  ▼
Server endpoint (api/info/+server.ts via src/lib/server/card.ts)
```

- **Routes** are declarative page markup plus a `demo-snippet.ts` builder that
  regenerates the Show-code source from page state. They contain no shared
  control logic.
- **Showcase shell** owns the demo/stage/playground/props-table machinery shared
  by every page.
- **Shared components** are dependency-free presentational controls; they never
  traverse or manipulate the DOM outside the sanctioned infrastructure helpers.
- **Server endpoints** handle HTTP concerns (validation, caching headers); the
  only route is `GET /api/info`.

## Server-only modules

SvelteKit treats a directory named `server` as server-only: an import of
`src/lib/server/**` from client code is a build error, so a module in that
directory can never reach a client bundle. Every module that only the server
runtime and the Node scripts use therefore lives there — the card contract, the
event logger, the log-line format, the Postgres→SQLite rewrite, and the D1
binding name.

The scripts import the same files by relative path (`scripts/db-config.mjs` →
`../src/lib/server/sql-rewrite.mjs`), so the app runtime and the tooling share
one implementation instead of drifting. The shared ones are carried
byte-identically by the consuming apps through the parity gate's server list.

Runtime env is declared, not read ad hoc: server code imports
`$app/env/private`, whose variables `src/env.ts` declares with `defineEnvVars`.
`$env/*` carries only those declarations, so a new server variable is added
there; an undeclared read resolves to `undefined`.

## Key patterns

- **Composable factories** — `useXxx()` functions returning reactive state
  via Svelte 5 runes. Each owns one domain concern. They accept dependencies
  as arguments to avoid circular imports.
- **Shared listbox interactions** — the dropdown surfaces build on one set of
  helpers in `src/lib/actions/`: `typeahead.ts` (native type-ahead; Shift
  reverses), `option-index.ts` (the shared string-or-object option
  normalization, the committed-value label lookup, plus the lowercased option
  index, match test, and matched-label split), `listbox-keynav.ts` (modified-key test plus
  `handleListboxNavKey`, the arrow/Home/End routing the dropdown surfaces and
  text-entry comboboxes share: an arrow opens a closed panel — `ArrowUp` straight
  onto the last row, which is then revealed — and otherwise moves the highlight,
  while a modified navigation key stays with the text field), `combobox-entry.ts`
  (the entry gestures the two text-entry comboboxes share: focus, a click, and
  typing reopen a dismissed panel), and `use-active-highlight.svelte.ts` (O(1)
  per-row highlight flags). `use-listbox.svelte.ts` composes them into the navigation and dismissal
  core shared by `SelectDropdown`, `ChipDropdown`, `TagInput`, `AutoComplete`,
  and `Menu` (active
  index, held-key moves with optional disabled-skipping, type-ahead, and the
  `useDropdown` lifecycle); each surface keeps its own open state
  and value commit, a filterable one shares `useSelectFilter` (the needle, match
  highlighting, and the `fallbackToAll` policy — full-list fallback for a select,
  matches-only for an autocomplete or chip menu), and dismissal is the core's
  `onEscape` — close the panel, keep the text — so `Enter` alone differs (an
  autocomplete accepts the active row, a tag field commits its draft). The
  aria-activedescendant surfaces
  render `use-active-highlight` flags; `Menu` focuses the active item instead.
  An open `SelectDropdown` keeps focus on its trigger (a mouse click in WebKit
  does not focus a button), so the arrow keys always drive the listbox instead
  of scrolling the page behind it.
  `SelectDropdown`, `TagInput`, and `AutoComplete` share the panel chrome through
  `ListboxPanel.svelte` (positioning and the `role="listbox"` container), and the
  panel and the phone sheet render the same rows through `ListboxRows.svelte`
  (option rows, empty row, the `leading` element rendered before the default
  label, and the `option` snippet for row content). Its option panel sits
  `panelGap` below the field/trigger (`0.15` on the size axis, 2.4px at `md`;
  `positionPanel`'s `gap` defaults to the 8px viewport margin for other
  overlays). The same 0.15 ratio attaches `Menu`, `ChipDropdown`,
  `ColumnChooser`, `ColumnFilter`, and the `DateField` picker, so all anchored
  menu-like panels read closely attached to their field without colliding with
  its border.
  `use-listbox-selection-sync.svelte.ts` keeps a surface's highlight in
  step with its visible options: reset to the top when the list identity changes
  (or run the surface's own `syncToActive`), then clamp when it shrinks so
  `aria-activedescendant` never dangles. Every open dropdown/date overlay
  registers on one shared overlay stack in `use-dropdown.svelte.ts`; containment
  (panel/trigger/owned children) defines nesting, Escape routes only to the
  topmost open overlay, and outside-click plus focusout checks include owned
  child panels — including portalled calendars and nested listboxes — so an
  inner overlay consumes its own Escape before the parent closes and a parent
  survives focus moving within its child. Focusout dismissal belongs only to
  this shared stack: `use-focusout-close.ts` tracks document pointerdowns under
  a ref-counted lease while an overlay or surface needs it and detaches its
  listeners when the last holder releases.
- **Thin routes** — `+page.svelte` is mostly declarative markup; all logic
  lives in composables and `page/` helpers.
- **Theme system** — themes are CSS variable overrides in `src/lib/styles.css`
  under `[data-theme='…']`. A pre-paint inline script in `app.html` applies
  the stored theme before first paint.
- **AppShell responsive presentation** — one `floating` boolean, measured from
  the shell's own container via a `ResizeObserver` against
  `APP_SHELL_DESKTOP_BREAKPOINT`, drives every pane decision: flex direction,
  aside borders, which splitters render (the far-side right-pane splitter is
  `invert`ed so its handle tracks the cursor while the pane widens), the
  overlay/backdrop, `inert` on the main column, Escape dismissal, and the slide
  axis. There is no viewport
  breakpoint class and no stacked docked state; one `AppShellPane` per pane keeps the
  pane mounted across the docked/floating switch — the opaque surface and the
  explicit `w-[var(--pane-w)]` (capped at `max-w-[calc(100%-3rem)]`) live on the
  wrapper, while the aside holds one settled width (`--pane-fit`, from
  `resolvePaneBodyWidth`: the configured size capped by that wrapper's room) and
  refuses to shrink (`shrink-0`). The wrapper's width animates on a slide, so
  freezing the body makes the clip, not a reflow, reveal and hide the pane:
  line boxes and container queries stay put mid-slide, the body anchors to the
  seam (the left pane overflows left, the right pane right), and at rest
  `--pane-fit` equals the wrapper's width so nothing overflows it. The content
  row keeps a `min-width` floor from `min` so a narrow container squeezes the
  pane instead of clipping or overlapping it. The pane's
  aside clips its own content (`overflow-hidden`) and is a query container
  (`@container`), so nothing paints across the splitter and pane content can
  adapt to the pane's own width (the demo drops its left-pane label in the rail).
  Rail collapse docks while wide and floats as an open-or-closed overlay (no rail
  strip) below the breakpoint. Both panes share one per-side controller
  (`use-app-shell-drawer.svelte.ts`). Nested shells publish an `AppShellNesting`
  context callback and visibility-hide their own floating panes (kept mounted,
  `open` preserved) while an ancestor overlay is open, so an outer overlay
  always covers an inner one. The shell's own chrome rides the shared size axis:
  `size` (default `md`) resolves `APP_SHELL_SIZE_RATIOS` into
  `--shell-pad`/`--shell-gap`/`--shell-title-gap`/`--shell-title` — header/footer
  padding and band gap, the header's icon-to-title gap, and the title font — and
  the header snippet receives the step as `api.size` for its own controls (the
  drawer toggle's icon and box). The panes keep their own spacing and widths, so
  the step never reaches pane content. `<main>` stays full width so its own
  scrollbar sits at the shell edge; the `content` enum publishes the content
  column width as `--shell-content-max` on `<main>` and the mode as
  `data-shell-content`: `full` resolves `--shell-content-max` to `none`, and
  the named `APP_SHELL_CONTENT_WIDTHS` steps (`md` 768px, `lg` 1024px, `xl`
  1280px, `2xl` 1536px, `3xl` 1920px default, `4xl` 2560px, `5xl` 3840px 4K)
  cap and center a content-column wrapper via the exported
  `APP_SHELL_CONTENT_CLASS` recipe (`mx-auto w-full
  max-w-[var(--shell-content-max)] px-4 sm:px-7`). The wrapper goes inside the
  page's scrollport so the cap never traps an inner scrollbar; horizontal
  padding stays with the page/caller. Styling `<main>` directly leaves
  percentage heights, sticky positioning, and internal scrollports untouched.
- **App-owned values** — a shared module takes a shared default plus an
  app-supplied override (a configure call, or a data file the call site reads),
  so the module stays byte-identical across apps. A per-app literal inside
  shared source is the exception the parity gate has to whitelist; a module whose
  only per-app part is such a value is package-owned, and the marker survives
  only for app content (dictionary bodies, project config, a package entry)
  that no call site can supply.
- **Keyed storage** — `createPersistStore(...prefixes)` owns the prefix chain:
  the first prefix writes, later ones are migrated read fallbacks, and removal
  clears all of them. A domain module (`useColumnWidthStorage`) owns parsing and
  appends its canonical prefix, and the caller passes its own prefixes, so no
  module-level `configure` call or global registry makes behavior depend on
  startup order.
- **Deploy preverify** — `scripts/_deploy/preverify.mjs` runs after target
  selection and before any remote mutation: each lockfile tarball must resolve
  from a public registry, a Vercel deploy must pass a local production build
  (Cloudflare builds locally in its own pipeline before `cf deploy`), and a
  configured target database must answer `select 1` (Neon pool or D1 API). A
  failure aborts the deploy while remote env, schema, and deployment stay
  untouched.

## Worktrees

Worktrees live under `.worktrees/` (created with
`node scripts/create-worktree.mjs <branch>`). Deletion
(`scripts/delete-worktrees.mjs`) refuses a target holding running processes — or
whose process status is unreadable — and deletes it only with `--force` (which
discards uncommitted work). `--kill`/`-k` instead offers to terminate the
guarding processes first (SIGTERM then SIGKILL, default No), re-scans, and
deletes the now-unguarded targets; a non-interactive run needs both `--kill` and
`--yes`.

## Shared parity gate

`npm run check` runs the local gates (`check:local`) and then the sibling proof
(`check:siblings`, `tools/check-shared-parity.mjs --strict`). The proof derives
the gated surface (everything under `src/lib` and `scripts/`, minus the
app-owned files and tests) and byte-compares it against each
registered sibling, resolving each sibling's own module references so a
present-but-unreferenced port is flagged as dead. It reads each app's Node
subpath imports (`#lib/*`) from that app's manifest, so a SvelteKit 3 app's
references stay live; legacy `$lib` maps still resolve. It fails on a divergence
or a dead port. It also resolves a sibling's imports of the published package to the
source file the tarball ships that path from (the prune rules it applies live in
`tools/lib/package-surface.mjs`), so renaming a module fails the gate for every
consumer still asking for the old path instead of breaking that app's build after
the publish. The gate carries no path list: a file that owns a per-app value marks its own
header `// parity: app-owned — reason`, and an app that must diverge declares the
fork and its reason in its own `shared-parity.json`. A declaration that matches
canonical again is reported as stale. The proof belongs to the change, not the
release: `publish:check` runs `check:local` only, so publishing never depends on
another checkout or on the machine-local project registry. A rename or removal
still fails the dev gate until every consumer stops asking for the old path.
`check:siblings` fails closed when no registry exists, because it cannot verify
parity it has no data for; that failure now blocks only the dev gate.

## The publishable package

`src/lib` is the canonical shared surface and the package source; the root
`package.json` is the package manifest as well as the app's manifest. The app's
own scripts and server dependencies stay out of the published dependency set.

```
src/lib/**                       canonical shared source
  └─ npm run package             tools/build-package.mjs
       svelte-package            #lib/* → relative; #lib/app-environment → shim
       dist/src/                  compiled runtime + stylesheet; server-only + tests pruned
       dist/types/                declarations (components as `*.d.svelte.ts`)
```

- **The surface** — `svelte-package` compiles all of `src/lib`; the root
  `exports` exposes the shared directories plus the `app-environment` shim the
  compiled `BaseDialog` imports, `files: ["dist"]` limits the tarball, and
  `npm run package` (`tools/build-package.mjs`) prunes `src/server/`,
  `types/server/`, and tests from `dist/` after compiling, then runs `publint`.
  `@sveltejs/package` v4 splits the output into `dist/src/` runtime (with the
  stylesheet at `dist/src/styles.css`) and `dist/types/` declarations; Svelte
  component declarations are `*.d.svelte.ts` while rune module declarations stay
  `*.svelte.d.ts`. The tool also filters `svelte-package`'s server-only guard
  warning, which fires for every `.server.` file and every file under a `server/`
  directory before the prune can show they never ship: the warning is dropped
  only when every path it lists is absent from the pruned `dist/`, it names those
  paths, and it fails when one survives or when any warning remains that it cannot
  prove moot. The alternative — the `$app/server` guard import the warning
  suggests — would put a SvelteKit runtime import into shared source that
  plain-`node` scripts import. The app-private `app/` (state and showcase) lives
  outside `src/lib`.
  The exports map is seven patterns: `.`, `./*`, `./components/use-*.svelte`,
  `./components/*.svelte`, `./icons/*.svelte`, `./styles.css`,
  `./package.json`. Runtime targets resolve under `dist/src/` and declaration
  targets under `dist/types/`. The more specific `use-*` pattern outranks the
  directory wildcard for a rune module under `components/`, resolving it to
  `.svelte.js`; root, `actions/`, and `i18n/` rune modules ride the `./*`
  catch-all. A rune module outside those shapes needs an explicit entry, and the
  package check catches the miss because every shipped file must resolve.
- **The manifest** — the root `package.json` carries the package identity,
  `exports` (patterns), `files`, `svelte`, `sideEffects: ["**/*.css"]`,
  `publishConfig`, `peerDependencies.svelte`, and the runtime dependencies. It is
  not generated, so `npm publish` reads exactly what the repository carries.
- **The import paths** — SvelteKit 3 replaced `$lib` and `kit.alias` with Node
  subpath imports declared in the root `package.json`: `#lib/*` → `src/lib`,
  `#showcase/*` → `src/app/showcase`, `#appLib/*` → `src/app`. `svelte.config.js`
  is gone; `svelte-package` resolves those `#` entries from the manifest itself,
  so packaging needs no alias configuration. The shipped `BaseDialog` imports
  `#lib/app-environment.js` (which re-exports `esm-env`) instead of the
  framework's `$app/env`, so the published output carries no `$app` import; the
  app-private showcase code may still use `$app/env`.
- **The dependencies** — every shared runtime package stays in `dependencies`;
  packages used only by the app's scripts or server tooling
  (`@neondatabase/serverless`, `better-sqlite3`) stay in `devDependencies`, so
  a consumer never installs them. The editor's CodeMirror packages are the one
  exception to runtime meaning `dependencies`: they are optional peer
  dependencies (and dev dependencies for this repo's own build), so a consumer
  that never renders `CodeEditor` installs none of them. `@babel/runtime` stays
  a dependency because the theme package imports it at runtime. `svelte` and
  `tailwindcss` (v4) are required peers: the components are Svelte and the
  stylesheet imports Tailwind rather than shipping compiled CSS.
- **The stylesheet** — `src/lib/styles.css` ships as `dist/src/styles.css` and
  carries `@source "./"`, which points the consumer's Tailwind at the package
  (Tailwind does not scan `node_modules`).
- **The README, changelog and license** — npm packs the root `README.md`,
  `CHANGELOG.md` and `LICENSE` beside `dist/` (`files` names the changelog;
  npm adds the README and license itself). The README is written for the
  package first — install, stylesheet, imports, i18n, versioning — and keeps the
  showcase's setup and deployment below those sections, because the npm page
  renders the root file. All three are tracked, because a publish from a clean
  checkout packs only files the repository carries.
- **`npm run publish:check`** — runs the local app gates (`check:local`, not the
  sibling parity proof), builds the package, asserts
  that no test and no app-only alias ships, that every import, export target and
  TypeScript type declaration resolves, that the README and changelog ship, that
  the newest version section in `CHANGELOG.md` names the manifest version, and
  that the stylesheet keeps its side effect; it then packs the tarball and
  builds a scratch consumer twice: without the optional editor peers (every
  other component) and with them (every component).
- **`npm publish`** — the standard publish path: write the changelog entry for
  the version, bump to it with `npm version <x.y.z>` (or a
  `patch`/`minor`/`major` word), then publish; npm's `prepublishOnly` hook runs
  `tools/check-publish-auth.mjs` (a registry credential preflight that fails
  fast, skipped on a dry run) and then `npm run publish:check` before anything
  is uploaded. The preflight resolves the manifest's `publishConfig.registry`
  first, because npm's lifecycle env carries the `.npmrc` default whether or not
  `--registry` was explicit; `PUBLISH_REGISTRY` declares an explicit
  `--registry`. `publishConfig.access` already marks the scoped package public,
  so the command needs no flags. A version already on the registry fails at
  npm, so there is no registry-diff or auto-bump step.

The i18n store is the one module the package owns and the app also uses: the
context key comes from the global symbol registry (`Symbol.for('ui-lib:i18n')`),
so the app's copy and the package's copy name the same context. A consuming app
merges its own dictionary over the shared one and sets the store through
`setI18nContext`; for a component rendered outside the provider tree (a test, an
island) it registers its store factory with `setDefaultI18nStore`, so the
fallback reads the app's labels rather than the shared dictionary alone.

## Shared UI primitives

`src/lib/components/` holds the reusable controls; keep the source here
canonical (siblings vendor it via the `unify` skill). Reuse one of these instead
of building a parallel control.

- **Input family** — `TextInput` is the canonical field: it renders the
  `<input>` and owns the base chrome, which lives in `input-chrome.ts`
  (`INPUT_CHROME` surface/border/focus/disabled/read-only/motion,
  `INPUT_CHROME_NO_OUTLINE` the same surface without the border/focus border,
  `INPUT_EMBEDDED` the chrome-less base for a field inside another surface,
  `INPUT_METRIC_CLASS` the `--input-*` metric classes (split into
  `INPUT_TEXT_METRIC_CLASS` for the shared font/line/vertical padding,
  `INPUT_PAD_X_CLASS` for the symmetric inset, and `INPUT_RADIUS_CLASS`, so a
  box with its own asymmetric inset composes the text metrics without
  re-declaring them), `FIELD_RATIOS` the
  tunable text ratios a field's `ratios` prop overrides — font, radius, and both
  paddings, with the font taken from `FONT_RATIO` — and `INPUT_RATIOS` the same
  set plus the line box derived through `INPUT_LEADING`). The field font is the
  size step's font on every pointer (no coarse-pointer 16px bump, the
  intentional exception to the shared responsive-reference mobile font-size
  minimum), so a field — text, line, clear cross, and gutter — renders from one
  ratio set at every size. `text-input-metrics.ts`
  carries the field's independent ratio set: `TEXT_INPUT_RATIOS` spreads
  `FIELD_RATIOS` and `CLEAR_RATIOS` (the clear affordance's trimmed button, its
  reserved slot, and the gutter) and adds the trailer gap, and `TextInput` merges
  a caller's partial `ratios` override over it, with the line box derived from
  `font` and the clear inset from `padX`. A composite that renders the same clear
  cross on its own edge spreads `CLEAR_RATIOS` too (`TAG_INPUT_RATIOS`,
  `AUTOCOMPLETE_RATIOS`), so one definition sizes every clear cross. Every clear
  cross keeps that size step's box at every pointer and breakpoint (no separate
  floor widens it), so the glyph's inset matches the field's own metrics. Three
  helpers own the shared derivation and forwarding so no component repeats them:
  `resolveClearMetrics` resolves the button, slot, gutter, and the padX-derived
  inset for a control's own clear cross;
  `withLine` merges the font-derived line box into a resolved set, and
  `fieldOverrides` picks the field subset a composite hands its inner field from
  `TEXT_INPUT_RATIOS` (only the keys that set carries), so a new field metric
  cannot be dropped by a hand-copied list. No
  input-family set exposes the line box as a key: every field, trigger, tag row,
  and picker derives it from its own font, so one font retune moves every row's
  height together. Every text-field-family control exposes the same
  partial `ratios` prop over its own base set (`FIELD_RATIOS` for
  `EditableText`, `TEXT_INPUT_RATIOS`, `TEXT_AREA_RATIOS`, `SELECT_RATIOS`,
  `PICKER_RATIOS`, `TAG_INPUT_RATIOS`, and each composite's
  field-plus-adornment set), and a composite forwards the field subset to its
  inner `TextInput`, so one object tunes the field and its adornment together and
  its set carries only the keys it renders (a composite with no trailer row
  leaves the trailer gap out; `AutoComplete` and `TextArea` carry it because an
  outside clear renders that row). `PasswordInput`, `SearchInput`,
  and `NumberInput` compose `TextInput` and forward its `ratios` prop, passing
  their adornment (eye toggle, search icon, steppers)
  through its `leading`/`trailing` snippets; every input-family control forwards
  `hideOutline`, which drops the bordered outline while keeping the surface,
  padding, and text metrics. The same family carries one `variant` axis —
  `bordered` (default) or `embedded` — so `TextInput`, `NumberInput`,
  `SearchInput`, `PasswordInput`, `SelectDropdown`, and `TextArea` drop the
  border, surface, and focus ring together for a field inside another surface
  (the text field's embedded base leaves its font and padding to the caller);
  composites (`AutoComplete`, `DateInput`/`DateRange`/`DateField`) forward those props to
  their inner field instead of re-declaring chrome. `TextInput` and the composites that wrap it —
  `NumberInput`, `SearchInput`, `PasswordInput`, and `AutoComplete` — share one
  `TextEntryProps` contract in `field-props.ts` (`value`, `ariaLabel`,
  `placeholder`, and `textAlign`), with `TextAlign` and its `TEXT_ALIGN_CLASS`
  utilities beside the field chrome in `input-chrome.ts`; `TextInput` keeps
  re-exporting both from its component path for existing consumers. `ariaLabel`
  is optional in the group so an external label can name the field;
  `SearchInput` and `NumberInput` require it. The same module carries
  `FieldChromeProps` (`size`, `ratios`, `variant`, `hideOutline`, and
  `fullWidth`), so no single-line field re-declares the chrome or sizing it
  shares (`TextArea` keeps its own multi-line set). A bordered field starts at
  the shared size-scaled default width (`TEXT_INPUT_RATIOS.width`, about 18%
  under the native 20-character input) capped at its cell; `fullWidth` adds
  `w-full` to the field's own box (its input, adornment frame, trigger, or leaf
  base; the select adds `min-w-0` on its root) so it fills a flex or grid cell
  instead of needing a wrapper, a composite forwards it to the inner field, and
  the date field replaces its pattern-hugging `ch` width with the container's.
  `embedded`, `inputClass`, and `inputStyle` hand sizing back to the caller. The composites forward
  `textAlign` (`start`, `center`, or `end`; logical values follow the writing
  direction), so a right-aligned value never needs a `text-right` class, and
  `AutoComplete`'s own `align` stays the option-panel edge; `TextArea` and the
  tag field keep their own `value`/`placeholder`. `TextInput`, its composites,
  and `TextArea` take `className` (append) and `inputClass` (replace), forward
  the native `id`/`name`/`disabled`/`required`/`readonly` their input supports,
  and expose the input as bindable `inputRef`; `AutoComplete` omits `readonly`
  because a pick writes the value. The date fields expose their prompt/name,
  class hooks, and `inputRef` instead. `PasswordInput`, `NumberInput`, and
  `TagInput` keep a `focus()` convenience, `DateField` a `focusAndOpen()` wired
  between `DateRange`'s ends, and `DateInput`/`DateRange` bind `inputRef` to
  the single field / the `from` end. A caller-supplied placeholder never names a
  control: `AutoComplete` takes `id`, `TagInput` and `DateInput` take
  `ariaLabel`, and `DateField` defaults its `ariaLabel` to the visible `label`.
  `TextArea` is a `<textarea>`, so it
  cannot compose an `<input>` and imports the same base directly, adding
  `h-full` so it fills its container height by default. It takes the same
  `ClearableProps` and renders the shared clear cross anchored to its first line,
  so a multi-row editor never drifts the cross when it grows or is resized. A wrapper sets
  its adornment metrics on the frame with `wrapperStyle` and clears the adornment
  with an appended `className` gutter; a caller that owns the whole visual
  replaces the base with `inputClass`, while a field rendered inside another
  surface (a tag row, a select trigger, a stepper-less numeric field) takes
  `variant="embedded"`, where the container owns the border, the background, and
  the focus ring and the field adds only the text rules it owns. `NumberInput`
  chooses that box with its own `variant` and toggles the stepper overlay with
  `showControls` independently, so hiding the steppers leaves the bordered box
  intact (the stepless demo is `showControls={false}` plus `hideOutline`).
  Its bordered box keeps a narrower default width
  (`NUMBER_INPUT_RATIOS.width`, 1.2× a NumberRange field, well under the native
  20-character input)
  because the stepper column shares the box; the plain text fields sit at the
  shared `TEXT_INPUT_RATIOS.width`. `fullWidth` hands it
  the row, `variant="embedded"` leaves sizing to the caller, and the props
  table's number editor is not stretched to the cell.
  Every in-field affordance — the clear cross, `NumberInput`'s stepper pair, a
  chip's remove cross, the password reveal, and the date trigger — cancels its
  pointerdown, so a press never moves focus out of the field. Without that, a
  touch press blurs the entry, the on-screen keyboard closes, and the handler's
  refocus reopens it: a resize pair that re-runs every container-height layout
  (the showcase's fit rule) on each press, blinking the rows beside the field.
  A value it writes back — clamping or snapping on blur, or moving by a step —
  keeps the longest precision among step, grid origin, written bound, and entry
  text: a fractional-step clamp pads a coarse entry (`5` clamped to `10` with
  `0.5` renders `10.0`) while a finer entry keeps its digits (`1.25` stepped by
  `0.5` renders `1.75`) instead of rounding to the step. Exact or clamped
  `min`/`max` bounds stay exact even when off-grid; rounding clamps back into
  range after snapping. `snapBase` sets the step-grid origin and wins over
  `min` (which stays a clamp); without either origin the field does not snap,
  and slider pointer input plus unmodified arrow keys snap on the same grid. A
  valid in-range
  entry keeps its own decimal precision across focus/blur (canonicalizing
  separators but not padding to the step) unless a clamp or snap changes it. A modifier accelerates a step: Ctrl, Alt, or Shift
  with ArrowUp/ArrowDown, a stepper click, or a slider keyboard step moves ten
  steps at once, any two move a hundred, all three move a thousand, and the
  accelerated value keeps the same clamp, snapping, and decimals; the multiplier
  is internal. A wheel notch accelerates on Alt or Shift; a shifted wheel arrives
  as a horizontal delta, so the focused field reads that axis instead of leaving
  it to the page, and ctrl-wheel stays browser zoom. `NumberInput` also takes
  `slider` (default
  `false`), rendered by the shared `Slider` under the box to scrub a long
  numeric range. With both
  `min` and `max` set the track is that fixed range and never re-centers. With
  neither bound the track starts with a half-width from its first value (a zero
  or empty first value uses ±100) and keeps that window while the value stays
  strictly inside it (the dual-thumb range window is the one that counts its
  endpoints as inside); the first value that reaches or leaves either edge —
  typing included — grows the window, so it still contains the previous range
  and centers the new value. A floor-only
  field anchors at its minimum and doubles upward; a ceiling-only field anchors
  at zero and doubles outward, capped at `max`. A configured bound is the track's hard
  limit. The open track freezes for the whole pointer or keyboard
  interaction — a pointer release ends only its own freeze, while a keyboard step
  re-freezes until blur — so the thumb maps linearly to the value instead of
  compounding on every input; a modified arrow moves ten, a hundred, or a
  thousand steps like the steppers. The range shares
  the field's `min`, `max`, `step`, `disabled`, and value, writes through the
  text field's own `input` path so a caller's `oninput` sees every move, and
  uses the same `SLIDER_RATIOS` track bar, cyan fill, and round thumb chrome as
  `NumberRange` (the native range stays transparent for behavior and hit
  testing; the visible thumb and bar are drawn beneath it). Its `sliderGap` is
  `0.04` with the slider root hugging the thumb, so `NumberInput`,
  `NumberRange`, `DateInput`, and `DateRange` keep a 0.64px gap at `md` above
  the round thumb.
  `EditableText`
  rides `TextInput` the same way and keeps its own skin — an outline ring
  standing in for the text — through that override, since it paints its own
  surface rather than sitting inside another one. Its editing field caps at
  the viewport's right edge and at its `maxWidth` prop; a host narrower than the
  viewport (a pane, a splitter, a table cell) passes the width it can afford, so
  the field never outgrows the host. An adornment over
  the field's border (the number steppers) paints no border of its own: it reserves
  the ring with a transparent border so the base border, focus, and disabled
  colors stay in lockstep. The input reserves 75% of the field's own horizontal
  padding (`padX`, 6.75px at `md`) between the value and that column, so a
  right-aligned value sits slightly closer to the steppers than a left-aligned
  one sits from the border; the column and its hit area keep their size. `SelectDropdown`'s trigger and option rows (also
  `AutoComplete`'s) consume the input chrome's own text metric classes
  (`INPUT_TEXT_METRIC_CLASS`, `INPUT_PAD_X_CLASS`) and emit the same
  `--input-*` values, so text, search, and select sit on one box — the same
  height and text inset — in a shared row. Its filterable trigger is the shared
  `TextInput` (`embedded`) with the chevron in its `trailing` slot; the field
  frame stretches to the trigger box so the marker holds the box edge while the
  input reserves the glyph plus the label→chevron gap. The trigger's mouse-click
  and keyboard focus highlights share one cyan border (`focus` on the button,
  `focus-within` on the filterable field) instead of a ring, matching the
  focused field's treatment while hover stays neutral. The trigger also takes a
  `leading` block (in flow, before the text) and a `trailer` block (outside the
  trigger, after the clear affordance); its `trailing` slot stays internal to
  the chevron, so a caller never supplies a competing trailing adornment.
  Bordered chip triggers and pagination controls share the same cyan-border
  focus cue instead of stacking a ring; Pagination keeps hover neutral so the
  cyan border is the keyboard focus cue, while borderless controls keep their
  focus rings. This cyan-border cue over neutral hover is the project's
  documented exception to generic color-only focus limits. A date picker's
  single-mode field _is_
  this `TextInput` (with the calendar affordance in its `trailing` slot), and its
  range trigger reuses the same field font, line, and padding (`INPUT_RATIOS`),
  so both sit level with a field too. `clearable` renders one shared clear
  affordance: it overlays the field's own right edge (`inside`) or sits after it
  as a sibling (`outside`, chosen automatically when a `trailing` adornment
  already owns that edge; override with `clearPlacement`), and the field reserves
  a size-scaled gutter so text never runs under the inside button. The outside
  row reserves a matching slot while empty — the cross's own box (`--clear-box`)
  — so the input keeps the same width empty and filled.
  A multi-row field (`TextArea`) keeps the same clear affordance but anchors its
  cross to the first line, not the field's height, so growing or resizing the
  field never moves it.
  `trailer` renders
  caller content outside the field area, sharing the same size-scaled row the
  outside clear uses; a field whose right edge is already taken shifts the inside
  clear with the `--input-clear-offset` custom property. A `number` Value cell
  that drives live interaction state (its setter ignores blank input —
  pagination `currentPage`/`pageSize`/`total`, resizable `width`, splitter
  `value`) stays non-clearable.
- **Slider** — the shared slider control over an ordered `values` array, a
  required `min`/`max` domain, and `step` (default 1). One value (or an empty
  array) renders the native single-thumb range with `onKeydown` and
  interaction start/end hooks; two or more render keyboard-operable
  `role="slider"` thumbs with pointer drag/capture, nearest-thumb track picks,
  page/arrow/Home/End stepping with modifier acceleration, outer-span fill,
  neighbor bounds in `aria-valuemin`/`max`, and thumb names derived from
  `ariaLabel` (min/max endpoints, index for interior). Thumbs cannot cross
  (equal values are allowed; off-grid neighbors clamp inward), every
  change reports `onValuesChange(values, changedIndex)`, and snapping uses
  `snapBase ?? min`. `slider-core.ts` owns pure snapping with exact bounds
  (generalized array snapping plus range-end snapping for wrappers), value
  projection, and ratio mapping; `slider-window.ts` owns the shared
  single-thumb open/frozen/grown window, with shared window types/helpers in
  `slider-window-shared.ts`, the dual-thumb initial/refit 25%/75% window math
  in `slider-range-window.ts`, and remembered range growth in
  `slider-range-grow.ts` (all tuned to days for the date controls);
  `slider-ratios.ts` owns
  `SLIDER_RATIOS` (`trackHeight`, `thumb`, plus the tooltip `tooltipGap`,
  `tooltipFont`, `tooltipPadX`, `tooltipPadY`, and `tooltipRadius`, with
  `resolveSliderRatios` deriving `trackArea = thumb` and the tooltip line from
  its font), `SLIDER_GAP_RATIO`, and the shared track/fill/thumb chrome; the
  multi-thumb drag, pointer tracking, hover, and tooltip state live in
  `use-slider-interaction.svelte.ts`. One `size`
  resolves the metrics; the root fills its container (`w-full`) and `className`
  appends caller layout. An optional `valueTooltip` formatter renders a custom
  shared-chrome tooltip while the single slider is hovered or dragged, or while
  a multi thumb is hovered, focused, or dragged; an optional `ariaValueText`
  string or formatter sets the native range or each thumb's `aria-valuetext`
  (falling back to the numeric value). Single mode
  keeps the transparent native range over the visible bar and thumb for pointer
  and keyboard behavior; multi-thumb mode keeps every thumb inside the track.
  Disabled and read-only states dim and disable both modes.
- **VolumeControl** — a controlled normalized volume row (0–1) composing a
  speaker `Button` with the shared single-thumb `Slider`, an optional value
  tooltip defaulting to whole percentages, and `onValueChange` clamped to 0–1.
  The speaker toggles mute (value 0) and restores the last audible level (or 1
  when none was seen); `ariaLabel` names the slider while `muteLabel`/
  `unmuteLabel` name the toggle per state. `VOLUME_CONTROL_RATIOS` (`gap`,
  `sliderWidth`) scales from the shared size axis and forwards the size to both
  the button and slider.
- **NumberRange** — the shared numeric interval control: two `NumberInput`
  ends, an optional dual-thumb `Slider` (`slider`, default on), bindable
  `from`/`to` bounds with `onFrom`/`onTo` callbacks, and optional `min`/`max`
  domain bounds (`step` defaults to 1).
  `number-range-core.ts` holds the domain type and editable number
  formatting/parsing, and re-exports the shared `slider-window.ts`
  initial/refit/grow window math (snapping and ratio projection live in
  `slider-core.ts`/`slider-ratios.ts`); `use-number-range-window.svelte.ts` and
  `use-number-range-fields.svelte.ts` hold its state domains. The same
  `slider-window.ts` math (with day tuning) drives `DateRange`'s manual field
  refit and `NumberInput`/`DateInput`'s single-thumb windows. An omitted domain
  side opens around the values and grows as they move (no fixed default cap)
  while a fully bounded domain stays fixed. Field and slider snapping use a
  stable step base anchored at the fixed floor (or 0; `NumberInput`'s
  `snapBase`), so fractional window edges still snap drags, keys, and committed
  field entries onto whole step values. Initial open-both values are framed at
  exactly 25%/75% when the span allows; equal or narrow spans keep the minimum
  window and a fixed bound stays anchored. Each valid open-both manual edit refits
  immediately: when the resulting span meets the minimum window, only the
  edited end moves to its target quarter (25% for min, 75% for max) while the
  untouched end keeps its previous track position; otherwise the window centers
  the two ends with at least the minimum span (without an edited hint both ends
  settle at 25%/75% when the span allows), and a fixed bound stays anchored
  while the open side refits around both values.
  Slider drags keep the window stable, and external prop updates only grow it
  when needed. An out-of-order or out-of-domain field entry (including above
  `max` or negative below a non-negative floor) stays editable until commit,
  which clamps to the ordered domain, snaps, preserves exact bounds, and refits
  to the other end, so typing `90` over a `25–75` range is not blocked at `9`
  and typing `50` over `min={10}` is not clamped at its first digit. Inner
  `NumberInput`s defer their standalone typing clamp while composed here so
  bounds are enforced on commit. A single explicit bound stays
  anchored while the open side refits and still contains the other end; an open
  single-end refit keeps its previous window width when clearing the other end
  (deriving a tighter width when none exists) and otherwise lands the edited
  end on its target quarter unless the minimum window grows it, while a minimum
  window (ten steps or a tenth of the magnitude) keeps equal or tiny ranges
  usable; refitted edges round to tidy input/step precision. The component keeps typed
  decimal drafts in the two fields (an invalid draft clears on blur to match
  its unset end), ignores non-finite `min`/`max` bounds as omitted, syncs
  external prop changes, clamps each end to the ordered pair, projects
  inverted external pairs in order, and exposes `focus()`. Its `clearable`
  cross extends the shared `ClearableProps` group, sits after the fields row in
  a reserved slot vertically centered on the inputs (the slider row reserves
  the same slot), hides while the bounds match `defaultValue` or when
  disabled/read-only, resets both ends (or calls `onClear`), and focuses the
  lower field. Its `Slider` thumbs carry
  `aria-valuemin`/`max`/`now`/`text`, respond to horizontal arrows, Home/End,
  and Page keys (with NumberInput's modifier acceleration), and clear an end
  when dragged to its domain edge; the track bar spans the input row's full
  width while thumb travel stays inset by half a thumb so either extreme
  handle stays inside the control box. Its
  `sliderGap` matches `NUMBER_INPUT_RATIOS.sliderGap`; `NUMBER_RANGE_RATIOS`
  (`width`, `gap`, `clearGap`, `sliderGap`, track, thumb) scales the layout from one
  `size`, forwarded to both NumberInputs; one `ariaLabel` names the group and
  derives the localized field and thumb labels (`range.min`/`range.max` plus
  `number.slider`).
- **Button** — the canonical button: `variant` (`primary`, `secondary`,
  `danger`, `outline`, `ghost`), `size` on the shared axis, an `icon` snippet for
  an icon-only control, and `className` for the caller's own additions. An
  icon-only button (`icon` with no children) takes its box from the icon
  metrics alone, so it matches a text button's row height; the padded box
  matches the text field's row box, so a button beside a field stays level.
  `pending` disables
  the button and marks it `aria-busy` for assistive tech, so a caller never
  hand-writes that state. A `className` adds utilities; it never restates a
  variant utility: the button's own classes win on source order, so an
  override reads as applied while changing nothing — a state the button already
  models (`aria-pressed`) is styled through a state variant instead.
- **Buttons** — the row that lays out a set of buttons: `align` (`left`,
  `center`, `right`) positions the default row, `size` on the shared axis drives
  the gap between the buttons, and `className` replaces the default layout
  classes — dropping `align` and the size-driven gap with them, so the caller
  owns the whole row. The gap is the row's only metric (a fixed ratio of the
  size dimension, so `md` lands on the `gap-2` step (8px)), and the buttons
  keep the size the caller gives them.
- **ClearButton** — the standalone clear affordance: a ghost icon button whose
  cross and pointer box ride the clearable field's own metrics (`size` names
  the field step it matches), with a localized `Clear` accessible name and
  optional `disabled`/`tooltip`. A filter or tag row uses it instead of a
  default `Button`, so the action matches the clear crosses in the fields
  around it.
- **Size metrics** — a sized component exposes one numeric size dimension;
  `xs`–`xl` are aliases of the shared `SIZE_PX` axis (`xs:12 … xl:20`). Every
  metric scales by a fixed ratio of that dimension (`metric = ratio ×
resolveSize(size)`). The control's own chrome belongs to that set, not only
  its text: corner radii, internal gaps, container padding, focus-slot insets,
  and a table's or grid's own row-handle/column-box geometry all ride the axis,
  so an `xs` control never keeps an `md` corner or gap. A literal length utility
  left in a sized component fails `tools/check-size-literals.mjs` (see the size
  literal gate). Font is a ratio too — the text-like controls take the
  shared `FONT_RATIO` (0.875: the input chrome, `SelectDropdown`, `DateInput`/`DateRange`,
  `TagInput`, `Pagination`, `Tooltip`, the code editors, the table cells, and
  `Button`). A table's `dense` step is its
  own ratio set rather than a multiplier of the normal cell (see the DataTable
  bullet). `Button` takes the field's text metrics outright — font, radius,
  line box, and vertical padding — so one size step is one label size and one
  row box across controls; a filled, borderless variant (`primary`, `danger`)
  carries a transparent 1px border so its outer box includes the field's frame
  too. Only the glyph stays
  off that scale: it keeps the shared icon ratio rather than following the
  label, so one glyph size serves a button and an icon anywhere else at that
  step.
  A button's icon slot and its label share one vertical center: the inner row's
  `items-center` centers the slot and the label's line box together, so one
  alignment places the glyph and the text, with no per-part translate between
  them. A per-part shift would also put the label on a different axis from an
  adjacent text field's text, which centers the same way.
  `TagInput` shares `TextInput`'s width (`TEXT_INPUT_RATIOS.width`), radius,
  horizontal and vertical padding, and rendered height: the field box takes the
  shared default width directly at render, and the built-in chip carries zero
  vertical padding with its border-box height matching the tag line instead of
  growing the row. Inside the field the entry flexes over the remaining row after the chips,
  keeping a size-scaled caret-line floor (`inputMinW`) so it wraps onto a new line
  only when none remains. Chips wrap by their own width, so a value added to the
  last line stays there whenever it fits and moves to the next line only when it
  does not, leaving the caret right after the last chip. Like `TextInput`,
  `fullWidth` opts the row into `w-full min-w-0` (including the outside-clear
  row) and lets the field span the row with the entry filling it. Its clear
  cross
  overlays the box's right edge on the shared text-field clear metrics
  (`resolveClearMetrics` over `CLEAR_RATIOS`), so the tag row's cross matches a
  same-size `TextInput`'s instead of taking the whole icon slot, and it anchors
  to the first row rather than the box's height, so wrapping tags never drags it
  down.
  Its icon-only padding is derived
  (`iconPadRatio`: `padY + (line − icon) / 2`, via `p-[var(--btn-icon-pad)]`), so
  a bordered icon-only box (`icon + 2·iconPad`) is the same height as a text
  button's (`line + 2·padY`) and never goes stale when `padY`/`line` are tuned;
  the icon-only shape also floors its box at the text line height, so the
  paddingless `ghost` glyph matches the ghost text row too. The box and hit
  area are the size step's on every pointer and breakpoint (no phone-only floor
  or inset expansion), so an icon-only control renders the same on desktop and
  mobile. An interrelated
  metric is derived from its base rather than tuned beside it: every exported
  ratio set holds causal knobs and a resolver adds the dependent metrics before
  `dimensionMetrics` — line boxes follow their font through the component's
  leading (`Button`, `Chip`, `ChipDropdown`, `BarChart`, `DataGrid`, `DataTable`,
  `StructureNode`, `Toast`, `Tooltip`), `Checkbox` derives its tick and corner
  from `box`, `Chip`'s remove slot follows its font, `ChipDropdown`'s clear slot
  follows its icon and its slot gap follows its chip gap,
  `DateInput`/`DateRange`/`DateField` derive their calendar gap from `gap`,
  `SearchInput` derives its leading inset and gap from `icon`, `Slider`'s track
  area follows `thumb`, and `NumberInput`'s stepper column shares the field's
  `radius` plus the shared `trackHeight`/`thumb` slider names. `TextInput`'s
  in-field clear cross sits at `padX` (`--clear-inset`), so retuning the field
  padding carries the cross with it instead of shifting it by a constant
  offset. `SelectDropdown`'s chevron keeps two independent ratios — the border
  gutter (`chevronGap`, emitted as `--sel-chevron-gap`) and the label→chevron
  gap (`chevronTextGap`, emitted as `--sel-chevron-text-gap`), which the
  filterable input's gutter consumes alongside the glyph width — so a padding
  retune moves neither. The helpers in
  `size-metrics.ts` (`resolveSize`, `dimensionMetrics`, `iconPadRatio`,
  `sizeVarStyle`) emit the metric custom properties on the inline style while a
  static utility set consumes them; the constant ratio means no per-step
  anchor/class table and no geometry module. Size svg primitives (icons,
  spinner) take width/height `size` attributes, never classes, so they compose
  with `className`. An icon passed to a `Button` `icon` snippet carries no
  `size` itself — the button's box sizes it, and so does a `Menu` trigger,
  whose button is the shared `Button` (the trigger exposes the same `size`
  axis, and its glyph follows the button's ratio). A
  sized control's own icon slot is the size dimension itself (`icon` ratio `1`),
  and the glyph rendered into it takes the shared icon ratio (`ICON_RATIO`,
  0.8125; 13px at `md`) — its own optical size, independent of the label's font
  ratio, so a button's glyph keeps the size the filled-viewBox artwork was
  normalized from while the label takes the field's 14px.
  An icon-only `Button` uses `iconOnlyGlyph` (`ICON_RATIO × 1.15`, 14.95px
  at `md`) inside the same slot, so a label-less glyph reads as the control while
  the button box stays unchanged.
  An in-field affordance trims that slot rather than matching the label:
  `SelectDropdown`'s trigger chevron and clear cross, `TextInput`'s clear cross,
  and `TagInput`'s clear cross ride `0.625×` it, `NumberInput`'s steppers
  `0.6×`, `SearchInput`'s leading search icon `0.9×`, and all still scale with
  the control.
  `Pagination`'s page blocks reuse the select trigger's line and vertical
  padding (plus its 1px border), so the numbered blocks, the jump input, and the
  page-size dropdown land on one height. Each block is content-sized — its own
  label plus its horizontal padding and border — and floored by that height,
  with the horizontal padding kept small enough that a one-digit label still
  fits inside it, so a one-digit cell is square and a wider number widens only
  its own cell, in CSS alone; the jump input tracks its value with
  `field-sizing: content`
  (falling back to the fixed square where unsupported), so the active cell
  matches a page button holding the same text, and `caretAtEnd` places its
  caret after the value on focus and single click so typing replaces the page
  number while double-click and drag selections still highlight it.
  `variant="compact"` keeps the previous/next buttons around the
  `pagination.pageOf` summary (`{page}`/`{total}` labels) and omits the numbered
  blocks and page-size selector, so a tight footer still navigates.
  `ChipDropdown`'s `CHIP_DROPDOWN_RATIOS` make every metric a fixed ratio of
  the dimension, calibrated so the default `md` reproduces the original 12px
  chip's label, padding, and gaps: the chip and option panel share one font and
  derived 4/3 line box, the trigger clear slot follows the chevron `icon` share
  (`0.625`, matching `SelectDropdown`'s affordance share), and the slot gap
  follows the chip gap. It forwards `size` to its inner clear `Button`, and its
  panel padding/radius knobs scale the menu rows, empty row, and search field
  (with a size-scaled row min-width flooring the content-fit panel at the
  original 256px at `md`), so the option panel resizes with the chip like
  `SelectDropdown`'s. `Chip` scales its own padding, font, derived line box,
  label→remove gap, and font-share remove slot from the dimension; its named
  `variant` (color) and
  `appearance` (`soft`/`solid`/`outline`) come from `chip-variants.ts`, while a
  caller `chipClass` still owns the whole custom pill. `FormField` scales its label, gaps, and
  inline label column; `Tabs` scales the nav and tab text, padding, radius,
  underline header bottom margin (8px at `md`, matching `mb-2`), and
  icon slot (with the glyph at `ICON_RATIO`) from its own fixed ratio set per
  presentation, and in the stacked variant the column gap, and exposes
  `variant` for the underline baseline strip, the icon-and-label `segmented`
  pill bar (`SEGMENTED_TABS_RATIOS`: 14px label, 10/6px padding, 6px tab radius,
  2px nav padding and 2px gap at `md`), `stacked` — no strip,
  every pane in one column, each sized by its own `pane` data (`grow` picks
  natural, yielding, or the column's leftover; `minHeight` is the caller's
  floor; `hidden` keeps a pane out of the column and is ignored while tabbed) —
  or the `footer` equal-cell icon-over-label bottom bar, rendered below the
  panes when tabs carry content. Tabs take an optional
  `icon` snippet; a nav-only segmented bar (or any footer bar with no content
  or toolbar) renders a `display: contents` root so the bar lands directly in
  its host row. A bar owns its own chrome and takes `className` on the bar
  itself; its `display: contents` root contributes no box, so style the bar
  rather than `data-tabs-root`. `matchPath="prefix"` extends route-mode active
  matching from exact paths to slash-delimited subpaths; the longest matching
  tab owns the route (`aria-current="page"` for the exact path,
  `aria-current="true"` for a matched ancestor), so nested tabs mark only one
  current page and render the deeper pane.
  The host sizes panes from their `pane` data instead of styling
  `data-tabs-pane`; the fit rule still reads those panes' rendered boxes through
  that hook. Every pane stays mounted in both modes. The underline header row paints the
  baseline across its content box (a background line clipped to `content-box`),
  so a padded row keeps its horizontal insets and a toolbar above cannot clip
  it; the nav keeps its single-line content basis so a toolbar that no longer
  fits drops to its own row, and a toolbar on the row clears the line by the
  tabs' own vertical padding, so the gap scales with the size axis. A controlled
  `activePath` plus
  `onSelect` makes the caller own the selection, so a click can be refused or
  paired with side effects; `pathname` still wins for link mode. With
  `variant="stacked"`, those inputs and the toolbar, label, and `className` are
  inert. The baseline
  is a background clipped to the content box, so a caller's own background
  class is clipped with it; put a surface on a wrapper instead.
  `Buttons` scales the gap between the buttons from the dimension.
  The date controls share one `PICKER_RATIOS` set (`date-input-metrics.ts`)
  covering each field's calendar gutter and the panel (width/padding, nav
  buttons, day cells, weekday and meta text), with `resolvePickerRatios`
  deriving the calendar gap 20% wider than the field gap; each field's own
  chrome is the input family's (`--input-*` from `TextInput`), so a date field
  sits level with a text field.
- **Icon glyphs** — one glyph is one component composing the shared `IconBase`
  shell, which renders the single `aria-hidden` `<svg>` sized by the glyph's
  `size`/`className` props. Every glyph forwards the shared `scale` prop
  (default `1`): a finite scale in `0.01`–`100` scales the canonical viewBox
  around its center inside the unchanged layout box without a transform (below
  `1` insets the artwork, above `1` zooms it; `FilterIcon`'s thin variant at
  `0.8` in the DataTable header); any other value falls back to `1`, and the
  rounded viewBox keeps a nonzero span.
  `IconBase` derives the rendered aspect from the authored viewBox (square
  glyphs keep `0 0 20 20`; the cropped carets pass their 3:2 box) and carries
  the root paint/stroke attributes, so a glyph file only declares its artwork.
  A glyph whose concept the set already carries renders it through that glyph's
  `variant` prop rather than through a second component; the variant names and
  their stroke treatments live in `src/lib/icons/icon-variants.ts`, the registry
  the icon viewport spec reads, so every rendering is checked on its own
  geometry instead of against the union of the glyph's renderings. Every
  square glyph uses the one square viewBox and authors its artwork
  directly in that grid: the glyph is normalized at authoring time to fill the
  box on the dominant axis (centered, no distortion, geometry on
  the 0.01 unit step, stroke widths scaled with it), so no per-icon `<g
transform>` fit stands between the artwork and the grid and
  `resolveIconPx(size)` maps to identical geometry for every icon; that resolver
  applies the shared `ICON_RATIO` (0.8125), so a viewBox-filling glyph still
  lands at the optical size the components around it were tuned for. A glyph
  ported from another project is re-normalized on the way in so its ink reaches
  the same fill and containment as the rest of the set. `npm run check:icons`
  runs the icon viewport spec inside `check:local`, requiring dominant-axis ink
  fill over 0.97, ink containment within a 0.6-unit slack around the box,
  geometry on the 0.01 grid, and no transform. The `Caret*`
  family is the set's filled direction marker: the one triangle cropped tight to
  the arrow, 12×8 rendering two-thirds tall for up/down and 8×12 rendering
  two-thirds wide for left/right, used by the table sort pair (up/down) and by
  navigation and disclosure (left/right). The chevron family (`Chevron*` and
  `DoubleChevron*`) takes a `variant` prop (`regular` default, `bold`); each
  variant draws its own normalized path — the bold artwork is inset so its
  heavier stroke still fills the box without clipping — with the stroke weight,
  caps, and joins (`bold` is flat-ended and mitred, for a chunky sharp mark)
  coming from the one shared `chevron-stroke.ts` map, so the treatment stays
  uniform across the eight glyphs. The same registry gives `Delete` its filled
  `regular` can plus the outlined `rows` and `columns` band markers, `Table`
  its `regular` frame plus the four `insertRowAbove`, `insertRowBelow`,
  `insertColumnBefore`, and `insertColumnAfter` renderings, and `Star` its
  outlined `regular` and filled `solid` favorite renderings, so a related mark
  extends its glyph rather than shipping a second component. Every glyph
  carries the same `size`/`className`/`scale` props, plus its registered
  `variant` renderings, and appears on the Icons showcase page, whose `scale`
  control previews the shared prop across the gallery; `demo-snippet.ts` keeps
  one entry per glyph in name order and a directory-parity spec fails when a
  file under `src/lib/icons` has no entry.
- **Listbox surfaces** — `SelectDropdown`, `ChipDropdown`, `TagInput`,
  `AutoComplete`, and `Menu` sit on the shared listbox interaction core (Key
  patterns, Shared listbox interactions); `SelectDropdown` derives its trigger
  label from the committed value (options are bare strings or `{ value, label? }`).
  A `phoneSheetTitle` opts a select into the same phone bottom sheet as `Menu`
  (`PhoneSheet`), so `Pagination`'s page-size picker presents as a titled sheet
  on phones while a compact select keeps its anchored popover. The select
  defaults its cutoff to `PHONE_SHEET_MAX`; `phoneSheetMax` widens it when the
  host layout switches to mobile later, as `Pagination` does for its
  bottom-edge picker. Both dropdowns name the filter with
  `filterLabel`/`filterPlaceholder` and label an empty list with `emptyLabel`
  (default `dropdown.noOptions`); both expose `disabled`, and a disabled select
  never opens.
- **AutoComplete** — a free-text field composing `TextInput` + `useListbox` +
  `ListboxPanel`: picking an option writes its label to the bindable `value` and
  reports the option's `value` via `onSelect`, filtering through
  `useSelectFilter` with `fallbackToAll: false` (matches only, no full-list
  fallback) and hiding the panel when nothing matches. `onInput`
  reports the live text on every change — typing, clearing, or a pick writing
  its label — so a controlled caller (a column filter, a remote query) can react
  without binding `value`.
- **Menu** — an icon-triggered dropdown (desktop popover, phone bottom sheet):
  its trigger is the shared `Button`, so the box, the focus ring, and the
  glyph's size all come from the shared button, and the `size` prop
  scales the trigger on the shared axis (the panel chrome keeps its own
  metrics, while the trigger-to-panel gap and phone-sheet row floor scale with
  the trigger size). `triggerVariant` picks the trigger's Button skin (`secondary` by
  default, `ghost` for a row of icon actions). The trigger's icon therefore
  carries no `size` of its own, and
  `triggerClass` never restates the trigger's padding or variant. The panel is a
  `role="menu"` listbox over the shared interaction core, with rows taking
  focus (unlike the never-focused listbox rows) and the phone sheet as the
  narrow-viewport presentation (`PhoneSheet` is that sheet).
- **TagInput** — models `string[]` and colours tags from the shared chip color
  tokens in a built-in per-tag palette (override with `palette` or `chipClass`,
  whose function form overrides per tag and owns the whole chip class string,
  shape included); its presentation, interaction/listbox, and dismissal state
  live in `use-tag-input-appearance.svelte.ts`,
  `use-tag-input-controller.svelte.ts`, and `use-tag-input-dismissal.svelte.ts`,
  with shared ratios in `tag-input-ratios.ts` and pure helpers in
  `tag-input-core.ts`; an app with
  a richer tag object maps it to `string[]` at the call site and supplies the
  per-tag colour through `chipStyle` (the chip) and `optionDotStyle` (the dot
  before the option label), keeping its own colour model out of the markup. It
  reports the typed draft via `onQueryChange`, renders chips through `Chip`, and
  exports `focus()`, placing the caret after the draft on keyboard focus and a
  plain single click while pointer focus keeps the browser's selection. The field box takes the shared default width
  (`TEXT_INPUT_RATIOS.width` or 178.2px at `md`) directly at render and matches
  `TextInput`'s height, radius, and padding (the built-in chip has zero vertical
  padding with its border-box height matching the tag line); inside it the entry flexes over the remaining row
  after the chips with a caret-line floor (`inputMinW`) so it wraps only when no
  room remains. Chips wrap by their own width, so a value added where it fits on
  the last line stays there and moves to the next line only when it does not,
  leaving the caret right after the last chip. `fullWidth` spans the row with the
  entry filling it. The hint renders only while no tag occupies the row, so a
  narrow remainder never clips it into apparent content. `Enter` commits the
  draft as tag(s) while the panel is dismissed and takes the highlighted row
  once an arrow, Home, or End moved it; the entry gestures around it are the
  shared text-combobox ones.
- **DateInput / DateRange** — one date/date-time field or a from/to pair:
  `DateInput` renders one field and `DateRange` composes the pair. Both build on
  `DateField`, which owns the field chrome and the portalled panel, over
  `use-date-field-state.svelte.ts` for its value presentation, width, clear
  baseline, and panel lifecycle, `use-calendar-grid.svelte.ts` for the visible
  month, roving focus, and day nodes, `use-date-text-field.svelte.ts` for the
  draft and strict commit, and `use-time-segments.svelte.ts` for the
  hour/minute/second row; `DateRange`'s slider, ordinal, and window state live
  in `use-date-range-slider.svelte.ts`. Its shared
  modules split by concern: `date-input-core.ts` holds the date/time domain (the
  date math, the display pattern, the typed-entry conversion) and carries no
  presentation, while `date-input-metrics.ts` holds the presentation (the
  `PICKER_RATIOS` that scale the field and its calendar, and the
  `DateInputTheme` per-part colors), so the dependency flow stays one-way.
  `date-range-core.ts` holds the day/hour-ordinal conversion (date-times map to
  whole hour ordinals for sub-day steps with clock minutes/seconds preserved),
  value clock handling, and date-tuned wrappers over the shared
  `slider-window.ts` window/refit math (window units scale to hours for
  sub-day `step`). The controls take a `time` option, a
  `format` prop (a dayjs display pattern for the field _and_ the pattern the
  typed text is parsed against, strictly and locale-aware), and a `theme` prop
  of per-part color classes (structural classes stay fixed). `time` makes every
  field a date-time (its panel gains an hour/minute/second row and the value
  serializes as `YYYY-MM-DDTHH:mm:ss`). `DateRange` renders two independent
  fields (`from`/`to`, each with its own calendar and panel) around a separator,
  each behaving exactly as the single field, so `time` coexists — a date-time
  range is two date-time fields. `DateRange`'s bindable `from`/`to` are
  optional, an unset end projects to its slider domain edge, and a thumb
  reaching that edge (pointer or keyboard) clears the end to `undefined` like
  `NumberRange`; callbacks accept `string | undefined`. `DateRange`'s `slider`
  option (default off) renders a dual-thumb `Slider` under the fields, mapped
  over UTC day ordinals (or whole hour ordinals for sub-day steps when `time`
  is on, preserving minutes/seconds) with optional `min`/`max` bounds. `step`
  defaults to one day (24 hours with `time`) and can be set to an hour-based
  step such as `1` with `time`; omitted sides open around the current values
  (when both sides are open and the span allows, both ends are framed 25%/75%;
  equal or narrow spans keep the minimum window, using the shared
  `slider-window.ts` refit logic), a fixed bound stays anchored, and a manual
  field commit places the edited end
  at its quarter while the untouched end keeps its track position when the
  resulting span meets the minimum window (10 days, or 240 hours with `time`);
  otherwise the window centers the ends with at least that minimum span. An
  out-of-window value grows the window, and a pick writes the end value while
  keeping a date-time field's clock. `DateInput` also takes `slider` (default
  off) plus optional `min`/`max` day bounds for a single-thumb day `Slider`
  built on the shared single-window math: fixed bounds stay fixed, open windows
  center ±15 days around the value, grow when a value leaves them, freeze for a
  pointer/focus interaction, and step days with modifier acceleration while
  preserving a time clock. A range pair hands the focus on: committing one end (a
  typed entry, or a pick that closes the calendar) while the other is still
  empty moves the focus to the empty end and opens its calendar there (the
  filled end's panel closes with it, so one calendar is open at a time). Each
  end reaches the other through the pair's `sibling` handle (`DateFieldSibling`
  — the other end's committed day plus the action that takes the focus), which
  `DateRange` wires from the two fields' exported `focusAndOpen`; the day the
  filled end hands over anchors the new panel, so the calendar opens on the
  month the range already sits in. A pick that keeps its panel open (the time
  row) does not hand the focus over, and the pair's time segments never do.
  The pair always holds its two instants in order: a commit that lands on the
  wrong side of the other end exchanges the two values, so the range never
  inverts — a day picked before the start becomes the start, and a clock
  stepped past the other end hands the ends over. The comparison is on the
  instants (`compareValues`), not on the days, so a date-time range's clocks
  count too; the values travel whole, so each end keeps a value its own format
  can read (a bare day would read as unset and clear the field). The swap is
  the pair's business, so it lives in `DateRange` (which owns both ends'
  writes), not in the field, and
  the other end is read before the first write (a prop read after it would
  already carry the value the commit writes). `DateRange`'s `highlightRange`
  prop paints the days between the two ends in each end's calendar: the ends
  read as the selected days and the days between them carry the
  `theme.rangeSpan` tint plus a dotted underline (the tint alone would be the
  only cue), and every day of the span is an `aria-selected` cell in a grid
  marked `aria-multiselectable` while it shows one.
  `DateInput` and `DateRange` also accept the shared `ClearableProps`:
  `DateInput` forwards the clear props to its `DateField`/`TextInput` (the
  same outside cross `NumberInput` gets because its trailing calendar owns the
  right edge, with an explicit `inside` offset left of the calendar), while
  `DateRange` omits `clearPlacement` and shows one cross after its fields row
  in a reserved slot (the slider row reserves the same slot), mirroring
  `NumberRange`. `defaultValue` is the string baseline for `DateInput` and a
  `{ from?, to? }` `DateRangeBounds` object for `DateRange`; the cross hides
  while the values match it, and a fallback clear resets the value(s) through
  `onChange`/`onFrom`/`onTo` and refocuses the field (`DateRange` refits the
  slider window around the defaults and drops stale drafts), or delegates to
  `onClear`. A configured clearable field's panel footer clear shares the same
  baseline and `onClear` hand-off so both clear controls agree. `DateRange`'s
  ratio set (`DATE_RANGE_RATIOS`) adds its outside `clearGap` to
  `PICKER_RATIOS`; `DateInput` keeps the picker set without that unused knob.
  The field is the shared `TextInput`: the calendar icon sits
  in its `trailing` slot and opens the panel, typing is filtered to characters
  the pattern can contain, and each commit parses strictly — a valid entry writes
  back through the internal value format, anything else (including a rollover
  such as Feb 31) reverts to the committed text, with no error state. A field
  whose pattern carries clock tokens also accepts it in part: the entry may
  carry the clock in part and the rest defaults ("2026-01-12 03" in a
  "YYYY-MM-DD HH:mm:ss" field commits "2026-01-12T03:00:00", the date alone
  commits at midnight). The forms come from `entryPatterns` (the pattern up to
  each of its clock tokens, then its date part), and the conversion from
  `toValue` (the typed text to the value it becomes, `''` when it matches
  none) — the shared util an app can use for the same conversion. A 12-hour
  clock or a meridiem keeps its clock whole, since a clock without its
  meridiem would be ambiguous. The grid
  re-anchors its visible month on the value: every change while the panel is
  closed, a value updated from outside while it is open (a typed commit, a
  parent write, restored data), and a complete, valid entry previewed as it is
  typed — so retyping the year moves the view and the highlighted day before the
  commit lands, while the field summary keeps showing the stored value, and a
  rejected entry leaves the grid on the committed value, so the calendar never
  shows a month other than the field's own value. A value
  that carries a time keeps it when only the day changes. Each panel's footer
  pairs a summary of the field's value with the shared icon-only `Button` as its
  clear affordance (the field cross, named for assistive tech rather than
  labelled in text, riding `0.8×` of the icon slot so it reads lighter than the
  calendar glyph). Each field's width hugs the pattern's own text in `ch` plus
  the chrome the input carries (its padding, the calendar icon, and a
  `--pick-icon-gap` 20% wider than the range separator's gap), so the value sits
  close to the affordance without pressing against the icon or leaving slack. Each time segment is edited as clock seconds, so a
  step or entry past its own range carries into the next unit and a clock at the
  top of the day rolls the date (23:59:59 + 1s is the next day's 00:00:00)
  instead of clamping; the inputs carry no `min`/`max` for exactly that reason,
  and a roll moves the grid without taking focus from the segment being stepped
  (only a day grid that holds focus hands it to the new day).
  Date math, pattern
  formatting, and the width estimate ride on `dayjs` (a new runtime dependency
  for any app that vendors the input), with the `customParseFormat` plugin
  extended once in `date-input-core.ts`. `DateInput`/`DateRange` scale every
  field and their calendars from one `size` (`PICKER_RATIOS` in
  `date-input-metrics.ts`): the root carries the `--pick-*` set including the
  shared `sliderGap`, and each portalled panel gets the same set through
  `sizeVarAction` — it is detached from the root, and a `style` binding would
  replace the inline styles the positioner owns.
- **DataGrid** — models `string[][]`; header/column-label, fixed-column,
  resize-persistence, and read-only are props (`showHeaders`, `columnLabels`,
  `maxColumns`, `editable`, `storageKey`) over the `use-grid-*` hooks
  (`use-grid-model` owns the row matrix, its mutation, and the commit boundary;
  `use-grid-history` adapts the shared `useHistory` controller in manual mode
  over the committed matrix, recording one transition per commit and replaying
  op patches back into rows, and recreating the controller when a controlled
  value replacement clears both stacks; `use-grid-selection` orchestrates
  selection, `use-grid-columns` the column widths/labels, `use-grid-clipboard`
  copy/cut/paste, `use-grid-autoscroll` scroll-into-view, `use-grid-keyboard`
  the cell-box key mapping, `use-grid-selectors` the row/column selector drags
  and range steps, `use-grid-editor` the in-cell editor, `use-grid-sort` the
  column-sort state, `use-grid-undo-redo` the toolbar history controls and
  focus restoration, and `use-grid-serialize` the committed-matrix bounds);
  `grid-selection-state.ts` holds the selection-state shape so the selector and
  keyboard composables can share it without importing the selection
  orchestrator; the toolbar is `GridToolbar` and the selection/presentation
  classes live in `grid-styles.ts`. Its `size` covers the cells as well as the
  toolbar: the root emits `--grid-*` metrics (font `0.875`, line `1.25`, cell
  padding `0.5`/`0.25`, cell border `0.0625`, selector text `0.75`, selector padding `0.375`,
  row-handle `2.25`, label row `1.5`, column box `8`, width-engine floor
  `3.75`), and the three geometry sources that used to be literal — the
  colgroup `2.25rem`, the selector classes, and `use-grid-columns`' constants —
  all read the same set, so the header and body columns stay aligned at every
  step. It implements the
  ARIA grid pattern: a `role="grid"` table whose
  `role="columnheader"`/`role="rowheader"`/`role="gridcell"` cells carry
  `tabindex="-1"` plus pointer and keyboard handlers, and the container owns the
  Ctrl+Z/Ctrl+Y history shortcuts. Its inline glyph controls that the shared
  `Button` cannot express (sort arrows, segmented page numbers, the row/column
  selectors, the live-rename affordances) stay raw `<button>`/`role="button"`
  elements per the ui-patterns inline-glyph exception; every other button is the
  shared `Button`. Its sticky header and corner cells sit at `z-20`/`z-30`, above
  the app ladder's `z-10` sticky step: the corner is painted last within the
  grid's own stacking context, and lowering it to `z-10` would let the body's
  sticky row headers (equal `z-index`, later in DOM order) paint over it. The
  values stay scoped to the grid and never escape into an overlay.
- **DataTable / FieldTable** — `DataTable` models paged `rows` + `columns`; its
  `pagination` object (`total`, `pageSize`, `currentPage`, `onPageChange`,
  `onPageSizeChange`, `pageSizeOptions`, `labels`, `trailing`) is optional, and omitting it renders
  no footer. Two contracts share one component: _controlled_ mode, where the
  caller supplies the page slice, the sort state, and the selection set, and
  _managed_ mode (`model`), where a `createTableModel` controller
  (`use-table-model.svelte.ts`) owns the search filter, the sort order, the page
  slice, the selection set, and the footer, and the component only renders them.
  The controller's pipeline is fixed — filter (columns marked `searchable`, via
  `searchValue` when the key is not a row property) -> sort (`sortValue`, else
  the row property, with a numeric-aware locale compare and missing values last
  in either direction) -> page — and it prunes the selection to the filtered
  rows so a hidden row never stays selected. The controller defaults to 20 rows
  per page, and the footer's single authoritative default `pageSizeOptions` is
  `[10, 20, 50, 100, 'all']` when the caller does not supply one; a numeric
  entry selects that count and `'all'` adds an "All" choice (labelled from
  `pagination.all`) that renders every filtered row on one page, with the model
  and footer carrying the `'all'` value through `pageSize`/`onPageSizeChange`
  instead of substituting a numeric sentinel. The model gates the footer in
  managed mode by another page existing, or by `pageSize` being `'all'` while
  rows remain (so the selector can return to a numeric size), and managed mode
  marks every data column
  sortable by default (`sortable: false` opts out), so a managed table only
  declares its columns. The batch toolbar row (`toolbar`,
  `batchActions`, `toolbarEnd`, and the built-in Export/Clear pair gated by
  `selectionActions`) renders only when a caller supplies content, so passive
  tables (`FieldTable`, docs, dashboard summaries) keep their current markup;
  each snippet receives the selected rows and a clear-selection callback.
  `layout` selects `flow` (natural height in page flow), `sticky` (pins the
  footer to the enclosing scrollport bottom as a sticky band with shell-gap
  padding above and below the pager), or `fill` (bounded flex parent, fixed header,
  body-only scroll, and the footer after the body or at the available bottom
  when rows overflow). The fill footer keeps no background so the enclosing
  dialog or page surface shows through; the sticky footer keeps its opaque
  `slate-950` backdrop where it pins over the table. The data variant's fill keeps the single-table
  sticky-header rendering so its auto-layout column widths match flow and
  sticky; only the docs variant (FieldTable) splits its header into a fixed band
  outside the body scrollport. The data table's last row keeps its own bottom
  cell border in `fill` and `sticky`, so the table's bottom line survives the
  sticky footer band; `flow` drops it in favour of the frame's bottom border.
  While a sticky footer pins over a longer table, the scrollport is clipped
  (`clip-path`) to the band's top edge using its own border radius, so the real
  rounded bottom border stays visible with no duplicate border on the footer.
  The
  managed column-width engine lives in `use-table-columns.svelte.ts`: pixel
  widths aligned by column key, the persisted copy, the reset signal, and the
  shared `use-column-resize`; the component keeps the DOM refs. A reset is a
  rising `resetWidthsSignal` number, not a callback: the caller only tells the
  table that the saved widths should drop, and a repeated bump still differs
  from the last value it saw.
  Column filters (`columns[].filterable`) put a funnel trigger in each opted-in
  header, right beside the label and next to sort arrows that
  now stay visible so the active direction is readable at rest (the funnel is
  `FilterIcon`'s `thin` variant — three decreasing bars with 2.5-unit stripes —
  at `scale={0.8}` so the slot stays full size and the mark reads lighter than
  the solid funnel in a dense header; `sheets` keeps the earlier heavier
  three-bar rendering as a variant). A numeric header keeps
  the pair at its right edge; a centered header pins the pair to its right edge
  so the label stays centered. The trigger opens a portalled panel with
  the shared `AutoComplete` — the column's own values (`filterOptions` overrides
  the derived set) plus any typed text — and a per-column clear; a `ClearButton`
  beside the search box drops every filter, while hiding the search box omits
  that clear control and, without a column chooser, the empty filter toolbar row;
  column triggers, per-column clears, and the chooser remain. A browser resize closes an open
  filter panel, so a responsive column hidden at the new viewport never leaves
  its portalled panel behind. A column marked `filterMultiple`
  swaps the autocomplete for a `TagInput` over those options that keeps its
  default width, with the filter panel hugging its box and the same per-column
  clear; the filter passes a slightly tighter chip gap and clear gutter so two
  chips share a row in the narrow field. Its
  filter value is a `string[]` whose selected tags match
  a row by exact case-insensitive cell text, OR within that column while active
  columns still AND. A column marked `filterRange` (with an optional numeric
  `filterNumber` accessor that defaults to parsing the cell text, plus optional
  `filterMin`/`filterMax`/`filterStep` domain) instead renders `NumberRange` in
  the panel with its clearable cross while active; its filter value is
  `{ min?, max? }`, matched inclusively against the finite numeric cell
  (missing/non-numeric cells never match an active range), and blank is `{}`.
  A column marked `filterDateRange` (with an optional `filterDate` accessor)
  `DateRange clearable`; its value is
  `{ from?, to? }` of ISO `YYYY-MM-DD` days, inclusive and compared
  lexicographically against the cell's leading calendar-valid ISO day (missing,
  malformed, or out-of-range cells/bounds never match). A column marked
  `filterDateTimeRange` (with an optional `filterDateTime` accessor) renders the
  same `DateRange` with `time` and compares inclusive `{ from?, to? }` bounds of
  canonical ISO `YYYY-MM-DDTHH:mm:ss` instants (a space-separated or date-only
  cell/bound normalizes, while missing, malformed, fractional, zoned, or
  suffixed values never match). A date-time range
  wins over a date range, which wins over `filterRange` and `filterMultiple`
  when both are set. The showcase's `Updated` column is a date-time with a
  date-time range filter, and its `Due` column carries the date range.
  `ColumnFilters`, `onFilter`, and `TableModel.setFilter` therefore carry
  `string | string[] | NumberRangeFilter | DateRangeFilter`, with the blank
  value matching the column's mode (`''` for single, `[]` for multi, `{}` for
  either range); filter values are cloned, so models never share mutable
  arrays/objects. Ownership follows the
  data: a `model` filters through `setFilter` in the controller pipeline, an
  `onFilter` callback makes the table a presenter (server-side filtering, never
  local), and with neither the table filters the full `rows` it owns — but not
  when `pagination` is configured, where a page slice cannot produce correct
  counts and the caller filters upstream, as it does for the search box.
  A filtered column keeps the same three-bar mark — the trigger switches to the
  accent ink and carries a small accent dot badge — so the glyph never reads as
  a different control while the filtered columns stand out.
  A remote table supplies the page slice plus `pagination.total`; the shell sets
  `aria-busy` and overlays a spinner over the loaded rows while `loading`, and a
  total that shrinks below the current page reports one
  `onPageChange(totalPages)` clamp instead of rendering a page with no active
  cell.
  `DataTable` pins columns per column: `sticky: 'left' | 'right'` marks the
  edge. Sticky columns keep their column order and stack in order against their
  edge; the selection checkbox column pins with the left run. A sticky cell's
  `left`/`right` is a pixel offset, so `use-table-sticky-columns.svelte.ts`
  measures the rendered header cells (fluid percentage or managed pixel widths)
  and re-measures through a `ResizeObserver` on the scrollport and every pinned
  cell; the scrollport also pads its scroll area by each pinned run
  (`scroll-padding-inline`), so focus scrolling lands clear of the pinned
  columns. Pinned body cells carry an opaque surface at `z-[1]`, below the sticky
  header's `z-10` so the header keeps painting over them; pinned headers carry
  `z-20` (the selection header does too when pinned), so the later DOM columns
  of the sticky header band can never slide over them. The data variant's row
  hover rides a `group` marker on the row and reaches a pinned cell as a tint
  gradient layered over its opaque base, so the hover tint shows without letting
  the covered column's content show through. The docs variant's collapsed
  borders are not painted on a sticky cell, so its pinned cells draw the row
  rule as an inset shadow.
  Every data scrollport is itself a size container (`@container`), so a column's
  `widthClass` can size itself in container units against the table's real
  available width: the content box, net of the card border and a classic
  scrollbar, and unaffected when added columns widen the table and scroll it. A
  caller-supplied `containerClassName` replaces that class, so an override owns
  the container too.
  `variant="docs"` swaps the viewer chrome for the static docs chrome.
  `bordered={false}` drops the viewer/split container chrome for borderless
  embedding. Its `size` also scales the cells: the root emits `--table-*`
  metrics (font `0.875`, line `1.25`, padding `0.75`/`0.5`, selection-count
  text `0.75`, selection column `2.5`, column floor `3.75`), the table elements
  read the font and line, and the width engine takes those floors through
  `getColumnFloors` so the selection `<col>` and the managed-width floor agree
  with the rendered cells. `dense` is a second ratio set (`font 0.75`,
  `padX 0.5`, `padY 0.25`) rather than a multiplier of the base — its
  horizontal padding was never a uniform share of the normal cell's — and it
  keeps the base line box, matching the literal `padding`/`font-size` it
  replaces. `FieldTable` rides on `DataTable` to render `FieldConfig[]`
  props tables, so docs and viewer share one table. Its dialog-backed rows
  open an _action_ dialog (not `FormDialog`): the editor's primary applies
  the content, so it stays enabled while the content is valid — confirming the
  unchanged seeded content is still the intended action — and dismissing the
  editor mutates nothing.
- **ColumnChooser** — the column-visibility control: an icon trigger opens a
  panel of checkboxes (one per column, labelled by its header) that toggle
  columns on and off, beside a reset button that restores the default set.
  The trigger and reset labels are passed translated, and the panel is the
  shared portalled placement, so it clamps and flips like the other panels.
- **Copyable** — a text and its copy affordance: the text (or a caller's
  content) beside a ghost copy button that copies `copyText` (defaulting to the
  text) and reports the result through the shared toast. The button appears on
  hover or focus and stays visible on touch, and it is omitted entirely when
  there is nothing to copy; `copyPosition` places it inline (default) or at the
  content's top-right corner. `CopyButton` owns the shared button (labels,
  click isolation, and the `copy-to-clipboard` write-and-report step); `Copyable`
  and `TextInput`'s copy action use it.
- **Resizable** — two-axis resize: `width` + `height` plus `onResize(width, height)`,
  bounds via `minWidth`/`minHeight`/`maxWidth`/`maxHeight`, and three
  invisible cursor-only handles. Every drag and key nudge reports whole pixels
  (fractional deltas round to the nearest integer). `maxWidth`/`maxHeight` accept `'parent'`: the
  box is capped in CSS (`max-w-full`/`max-h-full`) and the drag, key, and
  Home/End clamps measure the parent at interaction time. The handles are
  focusable `role="separator"` widgets carrying `aria-valuenow`/`-min` and
  `-max` when the bound is finite (the max is omitted for an unbounded edge).
  `pointerOnlyHandles` keeps their tab stops closed for good, so a frame that is
  page chrome adds no invisible focus stops (the showcase stage sets it; a frame
  whose keyboard resize is the demo's own subject leaves it off).
- **Splitter** — the one-axis seam between two panes: `value` plus `onChange`,
  `min`/`max` in the same `unit` (`'px'` default, `'%'` for percentage mode,
  where the pointer delta is converted against the flex container's width
  measured on drag start so callers track a plain percentage). It renders a
  zero-sized in-flow wrapper with an absolutely centered, focusable
  `role="separator"` handle that keeps the 12px target and its focus ring while
  the panes stay flush. `AppShell` and the showcase stage build on it.
- **StructureTree / StructureNode** — display and inline-edit a JSON-shaped
  `value`: `StructureTree` renders the top-level container (or a leaf), and each
  `StructureNode` row expands/collapses, renames its key, edits its value
  through a dialog, and copies it. The node's inline text field (edit
  key/text/width, focus-at-end effect, begin/cancel) lives in
  `use-structure-inline-edit.svelte.ts`: each field is sized to the width of the
  text it replaces, so editing it never moves the rest of the row — the colon
  and the value carry a wider gap so the field's focus ring clears the colon —
  typing scrolls inside the field, and focusing collapses the caret to the end
  of the text (the press gesture that opened the field is left unselected too,
  since a field can mount underneath it and the browser would otherwise select
  the word; once the field is open a double-click selects its text normally);
  its object-edit dialog (open flag,
  seed/draft pair, save/format/reset/close) lives in
  `use-structure-object-editor.svelte.ts`; the dialog's discard confirm performs
  the discard on dismissal (`confirmOnDismiss`), so Escape, the overlay, and the
  close control drop the draft instead of returning to the form with it intact.
  Per-node undo/redo lives in `use-structure-history.svelte.ts`: one manual
  `useHistory` controller per edited node path stores that node's value as a
  boxed leaf; an edit populates the edited node, every ancestor path, and every
  changed descendant path with the new subtree transition, so editing a child
  enables its parents' history and editing a container JSON populates its
  changed children's history too. Node paths are positional/string paths, so a
  structural edit (adding or removing an object key, changing an array length,
  or renaming a key) clears the affected descendant histories instead of
  carrying them across positions, then records any surviving changed children;
  added keys have no child history of their own and the structural transition
  stays on the edited container/parent. A container history keeps its own
  undo/redo stack when a descendant edit is undone partway through, and its
  alignment never mutates the shared history stacks to probe them.
  Row actions live in `StructureRowActions.svelte`: Undo, Redo, and Reset follow
  the Copy button in each row's action cluster (hidden until the row is hovered
  and shown once the node has been edited, each disabled when its step is
  unavailable). Restoring a node calls `onChange` for its path, or on a
  rename-only tree (an `onRenameKey` handler without `onChange`) replays key
  renames through `onRenameKey`; Reset restores
  the node's initial value as an undoable step and clears descendant histories
  so no stale child redo re-enters the reset subtree, and an external tree
  replacement resets any node whose value changed. The value helpers (`isContainer`,
  `childEntries`, `jsonPath`, `setAtPath`, `renameKeyAtPath`, shared
  `readAtPath`, …) live in `structure-value.ts`. Both components take `size`; `structureStyle` emits the
  node's `--tree-*` metrics from `STRUCTURE_RATIOS` (calibrated so `md`
  reproduces the original 14px/19.25px text and the `xs`/`sm` control steps,
  with the line box derived from the font at 1.375 leading) and a
  `--tree-gutter` that matches the container caret column — the caret
  button's own box plus the default row-gap difference — so a leaf key and a
  container label share a left edge at every level and size.
- **BarChart** — renders a generic series as `columns: { label, segments,
tip? }[]`: a column with one segment is a plain bar, several stack (each
  segment growing by its `value` within the column). Column height is its
  segment sum over the tallest column, floored at 2% so the smallest stays
  visible; a wide series thins the axis labels (`ceil(count / 16)`). A
  segment's optional `tone` picks a palette fill from `chart-tones.ts`
  (`CHART_TONES`/`TONE_CLASS`) — literal utilities, so `[data-theme]` remaps
  apply; unset, the tone cycles by segment index. Segment labels build the
  legend (one row per distinct label, summed across columns) unless `legend` is
  false, and a column's `tip` rides the shared `Tooltip`. The plot is a
  `role="img"` named by `ariaLabel` (`chart.label` fallback), with the axis
  `aria-hidden`. `size` scales every metric on the shared axis, calibrated so
  `md` reproduces the ported chart (a 140px plot, 56px max column, 10px axis,
  12px legend); `height` overrides only the plot box (a number is px, a string
  verbatim) — a footprint override, like `BaseDialog`'s height variant, rather
  than a second size dimension — while the metrics keep scaling.
- **FormField** — `layout="stacked"` (default) puts the label above the control;
  `layout="inline"` puts it in the shared inline column at >=sm (6rem at `md`,
  scaling with `size`) and stacks below sm. The inline track is an arbitrary
  value driven by `--ff-inline-col`, not a theme token, so a consuming app need
  not define an app-private grid-columns entry.
- **Toast** — one message surface with two independent axes: `type` (severity:
  `success`/`info`/`warning`/`error`) and `variant` (`soft` default, `solid`,
  `outline`). Soft tints the type's background behind a thick left bar, solid
  fills with the type's `--toast-*` background and its paired foreground (never
  a remapped slate grade), and outline keeps the page surface with a
  type-colored frame. The toast portals to `document.body` in sheet mode so no
  ancestor stacking context clips it.
- **Tooltip** — plain-text hints use the `tooltip` prop with the shared
  `Tooltip` component. A `tooltip` on a disabled `Button` rides the
  non-disabled wrapper. The component leaves only a hidden anchor in its
  parent (its content portals to `document.body`, and no whitespace text node
  sits beside the anchor), so an inline trigger's own text and layout are never
  disturbed: placing `<Tooltip>` inside an element makes that element the
  trigger with no `trigger` ref, and the explicit `trigger` prop stays for
  cases where the anchor sits elsewhere. Its `size` rides the shared axis: the
  portalled span carries `--tip-*` metrics (font `0.75`, line `1`, padding
  `0.5`/`0.25`, radius `0.25`, placement gap `0.5`), calibrated so `md` reproduces the original
  `text-xs` box. `Tooltip` and `Slider` style their hint boxes through the
  shared `TOOLTIP_CHROME` utilities and `TOOLTIP_BOX_STYLE` metric declarations
  in `tooltip-chrome.ts`; no component-specific rule lives in `styles.css`. A
  composite that owns a `size` forwards it to every
  hint it renders (`Button`, `Chip`, `BarChart`, `StructureNode`, `DataTable`),
  so a `lg` control never shows an `md` hint.
- **Dialogs** — `ConfirmDialog` routes its dismiss affordances to `onCancel` when
  one is passed, and `confirmOnDismiss` makes Escape/overlay/close perform the
  confirm instead of cancelling. Dialog content portals to `document.body`
  through `positionPanel` sheet mode. The panel footprint lives on `BaseDialog`:
  `widthVariant` (`xs`–`7xl`, plus `fit`/`wide`), `heightVariant` (`auto` plus
  `xs`–`7xl`), and the `size` shorthand that sets both (an explicit variant
  wins). The steps are exported as `DIALOG_SIZE_VARIANTS`. Tailwind has no
  named `max-h` container scale, so the height steps are literal
  container-equivalent values, capped by the panel's own `max-h-[90vh]`. A
  `ConfirmDialog`'s confirm-button scale is `buttonSize`, distinct from the
  panel `size`. The corner close button trims its glyph with `scale={0.8}`.
  `BaseDialog` composes the panel as fixed header, scrolling body: the optional
  `header` snippet renders in the pinned header region (the
  region still labels the dialog; `title` renders the default heading when no
  header is passed), while `children` scrolls between it. The action row is
  part of the content, not a panel region: a dialog that keeps its row visible
  composes it as a `flex-none` sibling of its own scroll area, separated from
  that area by the same `gap-4` the panel puts between header and body, which
  is what `ConfirmDialog`, `FormDialog`, and `FieldTable`'s markup dialog do.
  `FormDialog` forwards `header`,
  wraps the body in a `<form>` (so Enter still submits), and owns the action
  row: the built-in save/reset pair, extra `actions` buttons before it, or a caller
  `footer` that replaces the pair — the footer renders inside the form, so a
  `type="submit"` button in it submits the form. Its discard confirm takes
  `confirmOnDismiss` — with it the confirm's own dismissal performs the
  discard, without it the dismissal returns to the form with the draft intact.
  `ConfirmDialog` renders its message as the body with the confirm row in
  `footer`.
- **i18n** — a primitive resolves its label as `$derived(prop ?? i18n.t('key'))`
  against `src/lib/i18n/locales/` (nested `as const` trees with a dotted-path
  `MessageKey`; non-default locales are typed `LocaleMessages<typeof en>` so a
  missing key fails the build). A consuming app's dictionaries define `common.*`,
  `number.*`, `dropdown.*`, `pagination.*`, `tabs.label`, `chart.label`,
  `search.*`, `splitter.*`, `password.*`, `chip.remove`, `tagInput.*`,
  `autoComplete.*`, `copy.*`, `edit.*`, `editor.*`, `structure.*`, `range.*`, `date.*`,
  `time.*`, `grid.*`, `table.*`, `resizable.*`, and `appShell.*`.
- **CodeEditor / LazyCodeEditor** — load language packs on demand through a
  `docType` lookup; the CodeMirror theme package needs `@babel/runtime` in any
  app that vendors it. Its `size` rides the shared axis through `EDITOR_RATIOS`
  (`font 0.875`, content padding `0.75`/`1`/`0.5`, playback-mark radius
  `0.125`), resolved by `editorMetrics` and handed to
  `colorThemeExtensions(theme, metrics)`; the value is a plain pixel length
  because CodeMirror's theme takes lengths, not custom properties. A size change
  reconfigures `colorThemeCompartment` instead of recreating the view, so the
  caret, scroll position, and selection survive. `LazyCodeEditor` forwards the
  same `size` and scales its loading placeholder's text, so the surface does not
  jump when the real editor mounts.

### Sanctioned DOM access

Shared components never traverse or manipulate the DOM (render `$state`, reach an
owned node through `bind:this` or a Svelte action, read an event target's own
attributes in place). These isolated infrastructure helpers are the only
exceptions, and the pattern must not be copied into feature code:
`position-panel.svelte.ts`, `BaseDialog` + `use-app-shell-drawer.svelte.ts`,
`use-dropdown.svelte.ts`, `click-outside.ts`, `use-focusout-close.ts`,
`focus-within.ts`, `drag-close-down.ts`, `caret-at-end-on-keyboard-focus.ts`,
`Tooltip.svelte`, `AppShell.svelte`,
`use-grid-autoscroll.svelte.ts`, `grid-cell-refs.ts`,
`use-table-scroll-sync.svelte.ts`, `use-table-sticky-columns.svelte.ts`,
`src/app/state/theme.svelte.ts`, and `i18n/store.svelte.ts`.

One component carries a single, named exception rather than a general licence:
`StructureNode.svelte`'s inline-edit text measurement writes and clears a hidden
span's content in one tick, because the field width is needed synchronously
before the first paint.

The only sanctioned `svelte-ignore a11y_*` suppressions are the two documented
false positives scoped to the resize-handle (`a11y_no_noninteractive_*`) and
DataGrid (`a11y_no_static_element_interactions`) subtrees; never suppress another
`a11y_*` warning, and never suppress `state_referenced_locally`.

## Showcase component pages

Each component has one route, `src/routes/components/<slug>/+page.svelte`,
registered in `src/app/showcase/index/showcase-components.ts`: `SHOWCASE_COMPONENTS`
(`{ slug, name }[]`) is the index and route source (`/` redirects to
`/components/base-dialog`), and `SHOWCASE_COMPONENT_GROUPS` (`Record<group, slug[]>`) declares the
relatedness behind each page's `RelatedNav` chips — two components are related
when they share a group, so the relation is symmetric by construction.

A page composes shared pieces from `src/app/showcase/`:

- `ShowcasePage` — page container and demo block: `title`, demo `children`,
  `code`, the `scope`/`sync` it builds its own `SnippetPreview` from (a
  caller-owned `preview` still wins), `scopeRefresh`/`scopeRefreshWhen`,
  `configPanel`, `stage`/
  `stageWidth`, an optional `history`, the `fields` rows it renders
  as the shared `FieldTable`, and `forceTabs` for a stage that needs the
  bounded Demo pane (the DataTable fill-height and sticky-pagination demos).
  The page fills the viewport (`h-full`) and renders one
  tree for both presentations: a title row, the related row (stacked only), and
  a tab host whose panes are Demo, Snippet, Props, and Related. The tab host
  runs `Tabs`' `stacked` variant while the page fits — each pane's height role
  rides its own `pane` data: the demo shrinks, the props pane fills with its
  `14rem` floor, and the closed editor and the Related pane stay out of the
  column — and switches to the underline tabs once the measurement forces
  them. The props
  section is the table's only scrollport while stacked, so its header band
  (including the thead bottom border) never scrolls; the stacked demo body is
  not a scrollport — the page tabs before the demo would have to scroll, so it
  clips at the shared clip margin and a control's focus-ring or border overhang
  never becomes a phantom scrollbar. Only a tabbed Demo pane scrolls. It tags
  its demo row `data-showcase-demo`, its demo content block
  `data-showcase-demo-content`, its props section
  `data-showcase-props` (named "Props", no visible heading), its container
  `data-showcase-layout` with the effective mode, and
  `data-showcase-tab-capable` when the page has a props table (the clip rule
  needs a tab to escape to). The demo row and a stage's content pane are
  full-width flex rows, so a page demo of a width prop places the field as a
  direct item and a page-owned column wrapper would hide the change. A measured
  mirror on the
  page's content box (a `ResizeObserver`) owns the whole presentation rule:
  stacked is the base, and when the remaining height left for the props table
  would fall below its own floor the shell switches `data-showcase-layout` to
  `tabs`, which presents the same panes as tabs. That measurement is
  the only mode source — no container query, no viewport breakpoint — so an
  embedded or picker-narrowed page follows its own box, and a narrow but tall
  page stacks while its content fits. The rule compares only rendered numbers
  (the demo content block, the editor pane, the props pane's `min-height`, the
  tab host's `row-gap`, and the chrome above the host); a container height change
  releases through that live height, and a width change re-measures the stacked
  column, so a page forced at a narrow size releases when it grows back. Every
  pane stays mounted in both modes, so a demo's own state, the
  editor, and focus survive a mode change. The title row
  owns the code
  toggle in either mode when a `code` seed is present (stacked opens the editor
  in place, tabbed opens and closes the Snippet tab), followed by the history
  actions in display order **Undo, Redo, Reset**: the navigation pair first,
  then Reset as the destructive restore. Reset calls `history.reset()`, which
  records a sealed undoable step and clears the per-prop stacks; a clean page
  records nothing but still rewrites the page snapshot so controlled components
  drop uncommitted drafts. The page history's shared `useHistory` controller
  owns the window shortcuts (Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z or Ctrl+Y redo)
  and skips them while focus is inside a text-editing input, textarea, select,
  contenteditable editor, or `data-escape-capture` element; the shell passes a
  `rowHistory` resolver to `FieldTable` for editable rows —
  so a converted page renders no header chrome or props table of its own. The
  showcase root passes `content="3xl"` (the 1920px default) to `AppShell`, so
  every page fills the `APP_SHELL_CONTENT_CLASS` content column (cap plus the
  `px-4`/`sm:px-7` gutter); `ShowcasePage` reserves `pb-3` so a bottom-flush
  control keeps its frame inside the page. A forced-tabs page's Demo tab drops
  that bottom padding, so a stage filling the pane to the screen edge leaves
  only the pager's own `pt`/`pb` gap below the pagination (matching its top
  padding) instead of stacking the page padding beneath it.
- `FieldTable` — the props table, split into a fixed header band with a
  body-only scrollport (`layout="fill"` on its `DataTable`), so
  pages render it bare with no wrapper. The frame sizes to its rows and caps at
  the available height, so a short table ends after its last row while a long
  one keeps the header fixed and scrolls only the body. The fixed band mirrors
  the body's
  horizontal scroll and a header-band scroll drives the body back so focus or
  `scrollIntoView` in the clipped band keeps both aligned; both tables share declared column
  widths, keeping them aligned; the body flexes into the leftover height.
  `bordered={false}` keeps it borderless on the page canvas, and long
  name/type tokens wrap instead of spilling into the next column. Its Prop,
  Type, and Default columns opt into `DataTable`'s text header filter (Default
  reads the row's `defaultValue` through `searchValue`), so every page's props
  table narrows by name, type, or default; its column shares leave room for the
  header filter triggers. The shares also reserve 28% of the table's 40rem
  floor for the Value column, keeping the gap before Notes narrow (without a
  Value column the remaining shares rebalance to fill 100%); when
  `rowHistory` is passed each editable row's Value cell places Undo, Redo, and
  Reset in that order (disabled until the prop has the matching step) from its
  `FieldHistoryControls`, inline right after the apply eye when the row has one
  (and after the editor otherwise) instead of at the cell's far edge; read-only
  rows show a dash. A non-area Value cell keeps the editor at the
  select-trigger minimum width (`min-width: 7rem`) and wraps the history group
  beneath it when the cell cannot fit both, so controls never overlap the
  editor or Note column; the absolute area editor's right inset reserves the
  row gap, the toggle eye, and the history group so the text never runs under
  them, with its history buttons top-aligned with the eye. An
  enum/size toggle row wraps the eye under the select when a narrow cell has
  no room (a phone, or a visible clear cross), because a fixed-layout cell does
  not clip and would otherwise paint the controls over the Note column. It
  renders each row's Value cell from its `editor`
  (`text` → `TextInput`, `textarea` → `TextArea`, `number` → `NumberInput`,
  `enum`/`size` → `SelectDropdown`, `boolean` → `Checkbox`, `options-json`/
  `snippet` → an edit dialog seeded from the row's `value`). A `text` row
  whose value reaches 30 chars renders `TextArea` instead, so long values
  stay readable; the area editor absolutely fills its Value cell (an in-flow
  spacer holds the two-row floor), so tall rows leave no gap beneath it. A
  dialog-backed row also
  renders an apply eye toggle from its `toggle` config (a primitive row with
  toggle config renders it trailing the input). A `text`/`number`/`enum`/`size` row renders its clear
  cross only when its `clearable` flag is set (with `clearLabel`/`onClear`
  committing empty).
- `SnippetPreview` (`use-snippet-preview.svelte.ts`) + `snippet-playground.ts` —
  the live Show-code playground (its `sync` option runs the write-back through
  `snippet-sync.ts`); it compiles a draft only once it diverges from the
  generated seed, so an untouched panel keeps the page demo mounted;
  `use-scope-refresh.svelte.ts` recompiles over scope keys; `snippet-source.ts`
  splits a leading `<script>`.
- `ShowcaseStage.svelte` and `resizable-stage.ts` — the resizable stage for wide
  and container-sensitive demos.
- A colocated `demo-snippet.ts` (+ `.test.ts`) builder regenerates the Show-code
  source from the page's `pg*` state.

**Tabbed pages.** Every page follows one rule, with no per-page opt-in. The
shell measures the stacked column at runtime and asks one question: how much
height would the props table have left? That is the page's content box minus
the chrome above the tab host, the demo's rendered content block, the open
editor pane (if any), and the gaps between the visible panes. While the answer
is at least the table's own floor the page stays stacked; once it drops below,
the shell switches `data-showcase-layout` to `tabs` and the same four sections present
as Demo, Snippet, Props, and Related tabs. Every size is read back from the
rendered panes — the demo content block, the editor pane, the props pane's own
`min-height`, the tab host's `row-gap` — so no size is restated as a constant.
Width never enters the decision: both modes give the table the same width, so a
narrow but tall page stacks while its content fits, and a demo that reflows
taller as the container narrows flips the mode through its measured height
rather than a width breakpoint. The measurement is interaction state, so the
first paint is the stacked base; its numbers freeze while the tabs are forced,
and a container width change marks them stale so the column is measured again
with the landing rule quiet (a page forced at a narrow size releases when it
grows back, and a re-tab keeps the reader's pane). A closed
editor contributes no block to the frozen rule, so hiding the snippet while
tabbed releases the page back to stacked whenever the freed height clears the
props floor. A wide,
tall container stacks the same sections; there the demo keeps its natural
height (the demo pane is `flex: 0 1 auto`), its body clipping at the shared
clip margin instead of scrolling, while the props pane keeps a `14rem` floor
and takes the leftover, so the page column never scrolls.
The title row
stays fixed, and a shared `Tabs` fills the rest with Demo, Props, and Related
panes (plus Snippet while the editor is open); each pane gets the whole remaining
height, so the demo, the source, the props table, and the related chips are never
squeezed against each other. All panes
stay mounted (`Tabs`' `keepMounted` renders every pane and hides the inactive
one), so a live demo instance, the editor, or a table's own state survives a
switch; the Demo pane scrolls when its content still exceeds the pane. A hidden
pane carries the `hidden` display utility rather than the attribute, because the
attribute's UA rule is `!important` and a host could not re-present a pane it
needs. The
Snippet tab exists only while the editor is open on measured pages: the title-row
code toggle opens it (and lands on it) in either mode, and closing the editor drops
the tab. A forced-tabs page (`forceTabs`, e.g. DataTable) always lists Snippet and
omits the title-row toggle; selecting the tab opens the editor. Its
editor mounts on the first visit, takes the pane's leftover height, and follows
the page demo until the draft diverges, so a page that never opens the source
pays nothing. The Related tab holds the related chips, minus
their row label (the tab already names the relation, so the nav carries its own
accessible name). The stacked layout keeps those chips in a row of their own
above the tab host, so the row is a real DOM sibling rather than an `order`
move: exactly one `RelatedNav` is exposed per mode, and visual order matches
traversal order. The title area is then only the heading and the code toggle
with Reset in either mode. A short demo keeps the stacked
layout at desktop sizes, where the props table's scrollport owns the leftover
height, the title row keeps the code toggle, and the related chips stay under
the title. Crossing into tabs maps the stacked editor state onto the panes:
entering tabs with the editor open selects Snippet, otherwise Demo, except for a
pane that holds keyboard focus: the switch presents that pane instead, so a
touch keyboard's viewport shrink (which tabs the page) cannot hide and blur the
field being edited. The shell tracks the focused pane from `focusin` — before
the landing callback, which only runs once the switched layout has rendered —
and adopts it as the active pane. Leaving tabs by a container resize changes
nothing, because an open editor keeps
`preview.open` true, which is the stacked editor-open state. Nothing remounts at
the threshold.
DataGrid's stage sizes to the grid's own content up to `min(70vh, 44rem)`, so a
small grid does not reserve the space the props table could use, while a tall
one caps and scrolls inside its own body.

**Page shape.** Every page is converted. It owns the `SnippetPreview` and passes
its `fields`, lets the shell host the code view, Undo/Redo/Reset (through
`history`), and appends an editable Value column whose editable rows carry their
per-prop Undo/Redo/Reset controls, so the props table drives the live demo and
exposes per-prop history. A stacked page at desktop sizes
keeps the title row, related chips,
demo, and editor fixed above the props scrollport; a tabbed container moves the
demo, editor, and related chips into the Demo, Snippet, and Related panes and
gives the Props pane its own full height.

**Page history.** Each page builds its history once at init with
`usePlaygroundHistory({ read, write })` from
`#showcase/playground/use-playground-history.svelte.ts` and passes the result
as `history` to `ShowcasePage`. `read` returns the page's full serializable
playground state (every `pg` field, separate stage/size state, and DataTable's
hidden-column `Set`; DOM and component refs stay out) and `write` replaces that
state from a snapshot. The shared engine is migrated from the reference
implementation across two shared package modules: `src/lib/history.ts` holds
the pure shared history modules (types, hotkey matching, cloning and structural
equality, changed-path `diffOps`, op application and validation, the bounded
page/scope stacks, and hotkey registration), and
`src/lib/use-history.svelte.ts` holds the `useHistory` controller itself — an
exact port of the reference API and semantics, with only the framework bindings
swapped (`$state` revision, `$effect` observe tracking, and `onDestroy`
disposal). `useHistory` supports manual `run`/`set`/`apply` and
opt-in `mode: 'observe'`, explicit `page`/`scope` stacks, `isDirty`, sealed
reset steps, coalescing, and its own window hotkeys.
`usePlaygroundHistory` is a thin adapter that calls `useHistory` in observe
mode with boxed array snapshots (so an array-valued prop stays one scoped set
op rather than a structural page-only barrier), maps changed roots to
registered prop scopes through `scopeOf`, and replays op patches through the
page writer. History stores changed-path ops instead of full snapshots; clone
and structural equality cover plain objects, arrays, `Set`, `Map`, `Date`,
typed values, and opaque built-ins; ops are cloned before delivery so listeners
cannot corrupt stored history.

**Per-prop history.** `PlaygroundHistory` stays deliberately small: page
`canUndo`, `canRedo`, `undo`, `redo`, `reset`, and `propHistory(scope)` returning
the engine's `HistoryControls` (`canUndo`, `canRedo`, `canReset`, `undo`,
`redo`, `reset`) for that scope; `fieldHistoryScope(field)` resolves a row's
`historyScope ?? name` and `fieldHistory(history, field)` returns its
controller. Scope ids are top-level state keys; the wrapper registers each
resolved key (`resolveScope` maps a custom page's row scope to its top-level
key, and `historyScope` maps a row whose state key differs from its prop name).
Observed edits whose ops all share one registered top-level root join both the
page stack and that scope stack; mixed-root edits stay page-wide and exact
structural array ops remain the engine's page-only barrier. Scoped
undo/redo/reset move only that prop's events across both stacks; a per-prop
reset restores the initial value as a sealed event, and `canReset`/`isDirty`
compare against the initial baseline in the engine. Whole-page Reset clears the
per-prop stacks while the page-wide stack keeps its Undo step. The props table
renders the controls through `rowHistory`: editable rows show Undo, Redo, and
Reset inline in their Value cell.

**Props coverage gate.** `tools/check-showcase-props.mjs` (run by `npm run check`)
compares each registered page's `fields` rows against the props its component
destructures in `$props()`: a declared prop with no row fails, as does a
primitive-typed row with no editor. Function, data, and DOM-ref rows stay
read-only, and snippet rows edit through their markup dialog, so the table
cannot drift from the component surface and a request-scoped audit cannot leave
a gap green.

**Adding a page.**

1. Add `{ slug, name }` to `SHOWCASE_COMPONENTS` and the slug to its group(s) in
   `SHOWCASE_COMPONENT_GROUPS`.
2. Create `src/routes/components/<slug>/+page.svelte`, starting from a close
   existing page (`button`, `select-dropdown`, or `app-shell`).
3. Add the colocated `demo-snippet.ts` builder and its `.test.ts`.
4. Follow the page shape above and add its editable Value rows (row rules in
   `AGENTS.md`).
5. Add the slug to `CONVERTED_PAGE_SLUGS` in `tests/snippets.spec.ts`; the
   `components.spec.ts` loop and the `snippets.spec.ts` reproduce loop already
   cover every registered slug.
6. Add a behavior spec under `tests/` for what the generic loops do not cover.

**Resizable stages.** An overlay or placement demo renders inside `ShowcaseStage`
— a pane sized by an inline `flex-basis` percentage plus a `Splitter unit="%"`
handle (dragging 25%–100%), labelled from `scope` as `resizeLabel` — or inside
`ShowcasePage`'s optional resizable stage when the frame is pure chrome. A
`stage={{ minWidth }}` prop renders the hook/host/`Resizable`/pane around both
the static demo and the live mount (the pane is the live mount, so the frame
survives a compile), and the page binds `stageWidth` so its Reset restores the
seeded width. The pane carries no padding (so the demo aligns with the settings
panel), which puts the demo's first control flush at the host's clip edge: the
host therefore clips with the shared clip margin (`--stage-clip-margin`) instead
of at the edge, and neither hook carries paint containment, so a demo's focus
ring or border renders alike whether the demo is static or live. The stage passes
`pointerOnlyHandles` to its `Resizable`, keeping the invisible handles out of the
tab order entirely (the `Resizable` demo, whose subject is keyboard resizing,
leaves it off). Because that frame is chrome, the page's
Show-code builder emits only the demo content, never the frame. A frame that is
the demo's own subject stays in the snippet: AppShell's self-measuring
`Resizable` (width and height), capped at `maxHeight="parent"` so the tabbed
Demo pane shrinks it to the available height instead of clipping the shell's
bottom, and the `showHandle={false}` static pane (DataTable, Splitter) whose bounded pane
is the demo. The DataTable page always requests tabs (`forceTabs`) so the Demo
pane bounds the stage at every width: the fill stage fills the whole pane, and
the sticky-pagination stage keeps a natural-height table so the Demo pane
scrolls and the pinned footer is visible. The Props tab takes the same full
height. The fill-height pane supplies its own bounded height instead. The `ShowcaseStage` builder emits its stage from the
shared literals (`resizable-stage.ts`, or the AppShell `SHELL_STAGE_*` constants)
so static demo and Show-code stay identical.

**Converted-page rows.** Each editable row's editor and its write-back shape are
declared once as a `SyncableFieldConfig` and the table is derived with
`syncFieldsOf(fields)`; a write-back with no prop row (a demo sample value, an
item label the demo owns) is appended after it. A builder that always emits an
attribute lists its default in that row's `sync.unsetValues`. The page passes
its `scope` and `sync: { tag, getFields }` to `ShowcasePage`, which owns the
preview and writes compiled
attributes back into page state and reseeds (`syncSeed`) so the editor keeps the
user's text; a page whose snippet reads `scope` keys the seed does not cover
passes `scopeRefresh` (a `scopeRefreshWhen` gate scopes it)
to recompile over those keys while live. A Value cell prefills its
literal component default (`boolean` as `yes`/`no`, `enum`/`size`/`text`/
`number` literals; markers like `locale`/`built-in` and non-literals stay
unset with a placeholder), so the table shows what the demo renders. A row's
literal default is its `editorDefaultValue`, else the Value cell's
`placeholder` (a marker default has none). The
builder omits the default and `syncFieldsOf` derives the row's write-back
setter from its `onChange`. A row without an eye resolves an absent attribute
(an empty write) back to the row's own default — a `tri` row to its boolean
default (yes/no), a `text`/`number` row to its literal default, and a row with
neither to unset — so a page declares the row and never repeats the
fallback in a hand-written `sync.set`, which stays the escape hatch for a
bespoke setter. An eye row that prefills a literal default never stages it: an
absent attribute writes the row's current value back while the eye is on (so
unapplying with Show-code open cannot wipe committed custom data), and a write
that lands on the default unstages the eye. Absent writes are skipped entirely
while the eye is off, including the `{scopeRef}` expression form for
`scopeText`/`scopeReset` rows, so parked data and eye state stay untouched.
Script-backed rows write a present declaration back through the staging setter
and restore a previously off eye directly through `setEnabled(false)` (never
the reset toggle path), while missing declarations with `unsetAbsent` skip
clearing. A `custom` tag-attribute `read` (e.g. `size`) follows the same rule;
a `scriptJson` sync needs no such guard (a missing declaration already skips). Clearing a Value restores the same default (unsets when the row
has no literal default) and unapplies the eye, and Reset restores the curated
playground. The
same literal default is the editors' clear baseline, so the cross hides while
the Value matches it.

**Staged props.** A curated playground prop lives in one `Staged<T>` pair
(`#showcase/playground/staged.ts`): its value and its eye together, so the off state keeps
the committed data instead of parking it in a second variable. `applied` /
`appliedFlag` gate the demo and scope; `eye` / `eyeFlag` supply a row's
`value`/`onChange`/`enabled`/`setEnabled`; `eyeToggle` / `eyeResetToggle` build a
dialog row's toggle; `stage` commits a value and re-applies the eye. The pair is
a plain object because Reset restores `structuredClone(INITIAL)`, and a page
mutates it in place (`.value`, `.on`, `stage`) — reassigning the pair would leave
a captured setter writing to the stale object. A Show-code builder takes the pair
per prop and applies the eye gate once in a shared attribute-line helper
(`#showcase/playground/snippet-build.ts`: `textAttrLine`, `enumAttrLine`, `boolAttrLine`,
`sizeAttrLine`, `popupAttrLine`), so the page passes its state straight through
and the emitted markup matches the demo.

A row
with a `dialog` editor opens `FieldTable`'s dialog
(`OK` commits, `Reset` reverts); pure snippet helpers shared across demos live in
`#showcase/playground/`. A dialog-backed prop row is built with `snippetField`
(markup dialog) or `jsonField` (JSON dialog) plus `eyeToggle` (optional
eye) / `eyeResetToggle` (required eye) / `snippetDialog`
(`#showcase/playground/snippet-field.ts`), which supply its `type`/`defaultValue`/
`editor` boilerplate, apply-eye toggle, and exact-shape dialog; only the
row's seed and commit stay page-specific. A non-dialog row family is built the
same way: the `size`/`text`/`boolean`/`enum` rows are `sizeField`/`textField`/
`boolField`/`enumField` (same module), and the Show-code
builders share their escaping, tri-state, and pair-gated attribute-line helpers
from `#showcase/playground/snippet-build.ts` rather than re-declaring them. A
dialog-backed `children` row that takes free-form HTML (the
AppShell block) accepts only well-balanced markup the demo and the compiled seed
render identically — no expressions, component tags, directives, comments,
scripts, or event handlers — and renders and emits it verbatim.

**Snippet playground.** A section passes the page bindings its snippet
references through `scope`. The page demo owns the panel while the editor text
matches the generated seed: a demo edit is a page-state edit, so the seed and
the editor follow it wherever the seed embeds that state. Only a diverged draft
compiles into the live instance, and the code pane's Reset returns to the page
demo. A snippet
must reproduce its static demo exactly — same structure, full class strings,
localized text via `scope`, same props — so the compiled seed is
pixel-identical to the demo. Compile and render failures show inline and keep
the previous render. The live demo row carries no paint containment: containment clips
at the box edge, so a control flush there would lose its focus ring, which means a
snippet that renders a fixed overlay can cover the page. A
snippet may declare local values (data arrays, column defs) in a single leading
`<script>` block, which `snippet-source.ts` splits out and merges into the
compiled preamble's instance script; the block must come first and must not use
module context, and local names override same-named `scope` keys.

## Test layout

A unit test lives beside the module it exercises: `button-size.test.ts` sits next
to `Button.svelte` in `src/lib/components/`, and the fixture it drives is
`button-size.harness.svelte` in the same directory. There is no test-only
directory inside `src/` or `scripts/` — a `__tests__/` folder splits a module
from its spec and makes the shared surface carry files no sibling needs.

The jsdom baseline every unit spec relied on lives in the root
`vitest.setup.ts`, wired through `test.setupFiles` in `vite.config.ts`:
`matchMedia` (default `matches: false`), `ResizeObserver`, `scrollIntoView`, and
— only when jsdom lacks it — `requestAnimationFrame`. A spec keeps a local
override only for a different result (`matches: true`) or a custom
animation-frame collector, and a node-environment spec skips the block.

The two kinds of test are kept apart by what they exercise: a unit test drives
a module, a browser flow drives a served app, so the browser specs keep the
root `tests/` directory (`*.spec.ts`) — the name the SvelteKit scaffold gives
that directory. The suite is still called end-to-end in the tooling (`npm run
e2e`, `scripts/run-e2e.mjs`); only its directory follows the scaffold.

`npm run check` runs `tools/check-test-layout.mjs`: it fails on a test-only
directory, a unit test outside `src/`, `scripts/` or `tools/`, a unit test whose
directory holds no module, a unit test that imports no module from its own
directory, and a spec filed on the wrong side of the split. It reads the
`#`-prefixed subpath imports from `package.json` (plus any tsconfig `paths`), so
a new alias needs no second edit, and it resolves a `.js` specifier to the
`.ts`/`.svelte.ts` source it compiles from.

**Size literal gate.** `npm run check` also runs
`tools/check-size-literals.mjs`: it scans every component that declares
`size?: SizeInput` for length utilities that resolve to no `--*` metric var
(`rounded-md`, `gap-2`, `px-3`, `text-xs`, `w-1.5`, …) in markup or in a class
map. Structural layout (`min-w-0`, `top-0`, `w-full`), pill shapes
(`rounded-full`), `var(--…)` references, and the file's allowlist are exempt;
each allowlist entry carries a reason and must still appear, so the list cannot
rot. The metric-ratio invariants only see the vars a component emits — this gate
covers the other half, the classes that consume them, which is why a new literal
cannot silently stay at the `md` step.

**Ratio override gate.** `tools/check-ratio-overrides.mjs` scans every
ratio-driven component (one that uses the shared metric helpers or a
`*_RATIOS` set) and requires a partial `ratios` prop over its exported base
set. For a component with a registered showcase page, the page must expose a
`componentRatiosField`/`ratios` row, wire the override into the demo, and its
demo-snippet builder must emit the `ratios` attribute through
`ratiosAttrLine`/`ratiosAttributeFragment`. The exported base set lists only
independent knobs; a `resolve*Ratios` function derives dependent metrics so the
showcase JSON editor validates and displays the causal subset while callers get
the full metric set. Internal components without a page still require the prop;
the gate runs inside `npm run check`.

## End-to-end tests

`tests/helpers.ts` holds the shared snippet helpers; `components.spec.ts` and
`snippets.spec.ts` hold the generic showcase loops, never one growing spec.
Locator hooks include `data-showcase-demo` (and `data-showcase-live` once the
snippet's live compile has mounted); a portaled overlay renders under
`document.body`, not the demo hook, so its assertions are page-wide.

`scripts/run-e2e.mjs` reuses a running dev server for the same project and branch,
or starts one on the first free port. The project it matches is the manifest
name without an npm scope: the root manifest doubles as the published package, so
its name may be `@scope/app` while the app's `/api/info` card id stays `app`.
