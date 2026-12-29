# @codepg/ui-lib

The shared UI surface for Svelte 5 apps: components, icons, actions, the i18n
store, and the size and persistence helpers. Each component imports by its own
path, and every sized control scales from one `size` prop.

## Requirements

- Svelte `^5.57` (a peer dependency)
- Tailwind CSS v4 (a peer dependency; the stylesheet ships Tailwind source, not
  compiled CSS)

## Install

```bash
npm install @codepg/ui-lib
```

Import the stylesheet once in the app shell, after Tailwind's own import, so the
consumer's Tailwind also scans the package's compiled files:

```css
@import 'tailwindcss';
@import '@codepg/ui-lib/styles.css';
```

## Imports

Components and icons import by path, so a bundle only carries what it uses:

```svelte
<script lang="ts">
  import Button from '@codepg/ui-lib/components/Button.svelte'
  import CheckIcon from '@codepg/ui-lib/icons/CheckIcon.svelte'
  import { SIZE_PX, resolveFontPx } from '@codepg/ui-lib'
</script>
```

The package entry (`@codepg/ui-lib`) carries the i18n store and the size and
persistence helpers:

- `SIZE_PX`, `SIZE_ORDER`, `resolveFontPx`, `ICON_RATIO`, `FONT_RATIO` and the
  `SizeInput`/`SizeName` types — the shared `xs`–`xl` size axis.
- `createPersistStore` — a keyed `localStorage` store with an ordered prefix
  chain (first prefix writes, later ones migrate on read, removal clears all).
- `useColumnWidthStorage` — parsed column widths over that store.

The package is consumed through a bundler: its compiled modules keep the
source's extensionless relative imports.

### Inputs

`Slider` is the shared range control over an ordered `values` array. One value
renders the native single-thumb range; two or more render custom thumbs that
stay ordered without crossing (equal neighbors allowed), fill the outer span,
and snap onto `snapBase ?? min`. `onValuesChange(values, changedIndex)` reports
the snapped ordered values and the moved thumb index:

```svelte
<Slider min={0} max={1} step={0.01} values={[volume]} ariaLabel="Volume"
  onValuesChange={next => (volume = next[0])} />
<Slider min={0} max={1000} step={10} values={thresholds} ariaLabel="Amount range"
  onValuesChange={next => (thresholds = next)} />
```

`NumberInput` takes an optional `snapBase` to set the step-grid origin while
`min`/`max` stay clamps; `snapBase` wins over `min`, and without either the
field does not snap (`NumberRange` passes its fixed floor or 0). Exact bounds
stay exact even off-grid.

`NumberRange` pairs two `NumberInput` ends with an optional dual-thumb `Slider`
(`slider`, default on), bindable `from`/`to` bounds, optional `min`/`max`
bounds, and `clearable` to reset both ends to `defaultValue` (or call
`onClear`):

```svelte
<NumberRange bind:from bind:to min={0} max={1000} step={10} ariaLabel="Amount range" />
```

`VolumeControl` pairs a speaker mute toggle with a normalized 0–1 `Slider`; the
toggle restores the last audible level, and `onValueChange` reports clamped
volume changes:

```svelte
<VolumeControl value={volume} ariaLabel="Volume" onValueChange={next => (volume = next)} />
```

`DateInput` edits one date or date-time with optional `slider`, `min`/`max` day
bounds, and `clearable`; `DateRange` pairs two optional ends (`from`/`to`,
bindable with optional callbacks) with optional `slider`, `min`/`max` day
bounds, and `clearable`. Both share `Slider` and the window/refit behavior of
`NumberInput`/`NumberRange`:

```svelte
<DateInput value={day} onChange={next => (day = next)} slider placeholder="Select date" />
<DateRange
  from={from}
  to={to}
  onFrom={next => (from = next)}
  onTo={next => (to = next)}
  slider
  time
  min="2026-01-01"
  max="2026-12-31" />
```

### Tables

`DataTable` is a controlled presenter: you supply the page slice, the sort
state, and the selection set. For a table that owns that state, pass a
controller instead of wiring the four state machines per page:

```svelte
<script lang="ts">
  import DataTable from '@codepg/ui-lib/components/DataTable.svelte'
  import { createTableModel } from '@codepg/ui-lib/components/use-table-model.svelte'

  const table = createTableModel({
    rows: () => rows,
    rowId: row => row.id,
    columns: () => columns,
    pageSize: 20,
  })
</script>

<DataTable columns={columns} model={table} selectable />
```

The model owns the search filter (columns marked `searchable`), the sort (the
column's `sortValue` or the row property), the page slice, and the selection,
and `DataTable` adds the batch toolbar and the built-in Export/Clear pair.

#### Column filters

Mark a column `filterable` to get a funnel trigger in its header, beside the
sort arrows. The trigger opens a small panel whose `AutoComplete` suggests the
column's own values and accepts any typed text.
Add `filterMultiple: true` to a filterable column to replace that field with a
`TagInput` over the column's values; the field keeps its default width and the
panel hugs it with slightly tighter chip spacing, and selected tags match rows
whose full cell equals any selected value, case-insensitively (OR), while
filters across columns still AND.
Multi-value
columns hold a `string[]` in `filters` and pass that array to `onFilter`;
single-value columns hold text. Add `filterRange: true` with an optional numeric
`filterNumber` accessor (defaults to parsing the cell text) and optional
`filterMin`/`filterMax`/`filterStep` to
swap the panel for a `NumberRange`; the filter value is `{ min?, max? }`,
matched inclusively against the numeric cells, and the range's clear cross
resets it to `{}`. Add `filterDateRange: true` (with an optional `filterDate`
ISO date accessor) for a `DateRange` panel; its filter value is
`{ from?, to? }` of `YYYY-MM-DD` days, matched inclusively (malformed cells or
bounds never match), and its clear button resets it to `{}`. Add
`filterDateTimeRange: true` (with an optional `filterDateTime` accessor) for
the same range panel with `time`; its value is `{ from?, to? }` of ISO
`YYYY-MM-DDTHH:mm:ss` instants matched inclusively (malformed values never
match).
`filters` is bindable, so a page can seed or reset it. A `ClearButton` beside
the search box drops every column filter at once.

```svelte
<DataTable
  {rows}
  {columns}
  rowId={row => row.id}
  bind:filters
  onFilter={(key, value) => refetch({ [key]: value })}
/>
```

Who filters depends on the shape of the data:

| Table | Filtering |
| --- | --- |
| `model` (in-memory) | the model — filters run before search, sort, and paging |
| `onFilter` supplied | your handler — the table never filters locally |
| no `pagination` | the table, over the full `rows` it renders |
| `pagination` without `onFilter` | the caller, upstream, like `searchValue` |

#### Sticky columns

Mark a column `sticky: 'left'` or `sticky: 'right'` to pin it to that edge while
the table scrolls horizontally. Pinned columns keep their column order and stack
against their edge; the selectable checkbox column pins with the left run. Give
the table a minimum width so its columns actually overflow:

```svelte
<script lang="ts">
  const columns = [
    { key: 'id', header: 'ID', sticky: 'left' },
    { key: 'name', header: 'Name' },
    { key: 'notes', header: 'Notes', sticky: 'right' },
  ]
</script>

<DataTable
  {rows}
  {columns}
  rowId={row => row.id}
  tableClassName="min-w-[48rem]"
/>
```

Pinned cells keep an opaque surface, so a column scrolling underneath never
shows through.

#### Server-side paging

Pass the current page's rows and the server's total; the footer derives its page
count from `total`. Sorting emits `onSort`, and the search and filter fields are
presenters, so every request stays with the caller.

```svelte
<DataTable
  rows={page.rows}
  {columns}
  rowId={row => row.id}
  onSort={(key, direction) => refetch({ sort: `${key}:${direction}` })}
  onFilter={(key, value) => refetch({ [key]: value })}
  pagination={{
    total: page.total,
    pageSize: page.pageSize,
    currentPage: page.page,
    onPageChange: page => refetch({ page }),
    onPageSizeChange: size => refetch({ page: 1, pageSize: size }),
  }}
/>
```

While `loading` is set the table keeps its rows visible, marks itself busy, and
overlays a spinner; a total that shrinks below the current page reports the
clamped page through `onPageChange`. Debouncing and request cancellation stay
with the caller.

#### Sticky pagination

Pass `layout="sticky"` to pin the pagination footer to the bottom of the
scrollport containing the table. The footer carries matching 12px gaps above
and below the pager, so a long page keeps its pager visible without manual
scrolling. `layout="fill"` instead fills a bounded flex parent with a fixed
header band and body-only scroll (the footer follows a short page or rests at
the available bottom when rows overflow); `flow` is the default.

```svelte
<DataTable
  rows={page.rows}
  {columns}
  layout="sticky"
  pagination={{
    total: page.total,
    pageSize: page.pageSize,
    currentPage: page.page,
    onPageChange: page => refetch({ page }),
  }}
/>
```

- `Pagination` accepts `'all'` as a `pageSize`/`onPageSizeChange` value and in
  `pageSizeOptions`, and the default choices end with All so a table can show
  every filtered row on one page while keeping its page-size selector; numeric
  choices stay unchanged.

### Editor

`CodeEditor` and `LazyCodeEditor` are the only components with optional
dependencies. The CodeMirror packages are declared as optional peer
dependencies, so an app that does not render the editor installs none of them;
an app that does installs what it needs:

```bash
npm install @codemirror/autocomplete @codemirror/commands @codemirror/lang-html \
  @codemirror/lang-javascript @codemirror/lang-json @codemirror/lang-markdown \
  @codemirror/lang-xml @codemirror/lang-yaml @codemirror/language \
  @codemirror/search @codemirror/state @codemirror/view \
  @uiw/codemirror-theme-github
```

The theme package needs `@babel/runtime`; the package depends on it, so the
theme resolves without installing it yourself.

## i18n

Labels resolve from a shared dictionary and a locale store. A consuming app
merges its own dictionary over the shared one and sets the store through
`setI18nContext`; for a component rendered outside the provider tree (a test, an
island) it registers its store factory with `setDefaultI18nStore`. An app's
locale dictionaries must define the shared keys.

```ts
import { createI18nStore, setI18nContext } from '@codepg/ui-lib'

setI18nContext(createI18nStore({ en, fr }, 'en', 'app:locale'))
```

The context key comes from the global symbol registry, so the app's copy and the
package's copy name the same context.

## Theming

Themes are `[data-theme]` overrides of the Tailwind palette variables in
`@codepg/ui-lib/styles.css`; no per-component theme conditionals. Ink on vivid
accent fills uses the fixed `text-onaccent` token.

## Versioning

Releases follow semantic versioning, and every published version has an entry
in the `CHANGELOG.md` the package ships. While the package is pre-1.x it follows
semver's 0.x rule: the public API is not yet stable, so breaking component or
export changes may ship in a patch or minor release and are recorded under
Changed or Removed in the changelog. After 1.0, a breaking change requires a
major bump.

## Working on this repository

The project root hosts both the package and the showcase web app that
catalogues it: one route per component gives a live Show-code playground.

```bash
npm install
npm run dev        # dev server (Vite, host-exposed)
```

`npm run check`, `npm run build` and `npm test` are the verification gates.
`check` runs the local gates and then the sibling-parity proof;
the proof needs the machine-local project registry (`register-project`), so
`check:siblings --strict` fails on a checkout without one while `check:local`
still passes. `npm run publish:check` runs the local gates only, because a
release verifies the tarball rather than the state of another checkout. `npm run e2e` runs the
Playwright specs against a running or freshly started server;
`npm run test:coverage` measures unit coverage.

```bash
npm run package         # compile + prune + publint
npm run publish:check   # verify the package and build a scratch consumer
```

`dist/` is gitignored. `publish:check` installs the packed tarball into a
scratch app, so it needs registry access; `npm run package` alone is offline.

### Releasing

Write the changelog entry for the version you are about to publish, bump the
manifest to that version, then publish:

```bash
# 1. rename the `## [Unreleased]` section in CHANGELOG.md to `## [x.y.z] - date`
npm version x.y.z       # or: npm version patch | minor | major
npm publish             # prepublishOnly checks credentials, then publish:check
```

The publish gate fails when the newest version entry does not match the
manifest version, so an untagged change cannot ship silently. `npm publish`
does not bump or diff against the registry; npm rejects a version that is
already published. The `prepublishOnly` hook first runs
`tools/check-publish-auth.mjs`, which fails in a second when the target registry
has no usable credentials instead of after the full gate, then runs
`publish:check`. The probe checks the manifest's `publishConfig.registry` — the
registry `npm publish` actually PUTs to — so a `.npmrc` default pointing at a
local registry cannot hide a dead publish token; on failure it names the
registry, npm's reason, and the `npm login --registry=…` command.
`PUBLISH_REGISTRY` declares an explicit `--registry`, and a dry run or
`SKIP_PUBLISH_AUTH_CHECK=1` skips the probe.

### Publishing locally

A local registry rehearses the real publish path — `npm publish` → registry →
consumer install — without an npm account:

```bash
npx verdaccio --config <config> --listen 4873   # the registry
npm run publish:local
```

`publish:local` builds the package and publishes it with `npm publish
--registry http://localhost:4873/ --tag latest --ignore-scripts`: the tarball
carries only `dist/` (plus the manifest, README, changelog and license), and the
explicit tag keeps a rehearsal working once the registry already holds a higher
version. `--ignore-scripts` skips the `prepublishOnly` gate, since the rehearsal
already built the package and a real publish runs the full check.

Two consequences: a registry never accepts the same version twice, so reusing
the pending version on the local registry means removing its local copy
(`npm unpublish <pkg>@<version> --registry <registry-url> --force`) and
reinstalling every consumer, and bumping only when the public registry advances;
and the consumer's lockfile pins the registry's URL, so it is a local artifact
until the package is published for real.

## Deployment

The showcase app ships with `@sveltejs/adapter-vercel` (Node.js runtime) and
`@sveltejs/adapter-cloudflare` (`CF_WORKERS=1` selects it in `vite.config.ts`).
Deploy plugins and targets are selected by the committed `deploy.config.json`,
so the shared deploy modules stay app-agnostic. Before pushing to any target,
`npm run deploy` preverifies while the remote is still untouched: it fails on a
lockfile entry resolved from a local/private registry, a failing local Vercel
production build, or an unreachable configured database.

`.env.example` is the single example file documenting all knobs; it is never
loaded. Copy it to `.env` (git-ignored) to override locally — Vite loads `.env`
automatically during `npm run dev` — and create `.env.vercel` (git-ignored) for
the values to push to Vercel. Every setting is optional: the app ships sensible
defaults in code.

### Vercel

1. Install the Vercel CLI and log in: `npx vercel login`.
2. Link the repo once: `npx vercel link`, or set `VERCEL_PROJECT=<slug>` in
   `.env.vercel` (or pass `npm run deploy -- --project <slug>`) to auto-link an
   unlinked checkout, creating the remote project when it does not exist yet.
3. Sync environment variables (optional): create `.env.vercel` with at least
   `APP_BASE_URL=https://<your-alias>.vercel.app`, then run
   `npm run env:sync:vercel`. Pass `--prune` to also remove vars no longer in
   that file.
4. Deploy: `npm run deploy -- --sync-env`. This starts a production deploy,
   streams the build logs, waits for `READY`, and points the project's
   production domain at `APP_BASE_URL` (shell env, then `.env.vercel`, then
   `.env`), removing stale `<project>.vercel.app` aliases.

`vercel.json` sets the SvelteKit framework with `npm run build`.

### Cloudflare Workers

```bash
npm run deploy -- --target cloudflare
```

Cloudflare-only values live in the git-ignored `.env.cloudflare`
(`CLOUDFLARE_PROJECT`, `CLOUDFLARE_ACCOUNT_ID`), overlaid on `.env.prod`; sync
with `npm run env:sync:cloudflare`. The live URL is the Workers.dev hostname
derived from `CLOUDFLARE_PROJECT` — no `APP_BASE_URL` exists on this target. The
operator token is local-only: set `CLOUDFLARE_API_TOKEN` (Workers Scripts:Edit)
in `.env.local` or the shell; it is never synced.
See `.env.example` for all knobs.

## License

MIT
