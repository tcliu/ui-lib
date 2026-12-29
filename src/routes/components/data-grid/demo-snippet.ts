// Show-code source for the DataGrid demo section. Pure string building over the
// playground form state: the section regenerates the editor text from this, so
// the editor always shows the markup behind the demo above. The cell data is
// seeded as local state in the snippet, so the source is self-contained and
// its controlled editing survives a copy-paste.

import { boolAttrLine, sizeAttrLine, textAttrLine, type TriState } from '#showcase/playground/snippet-build.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { DataGridRatioOverrides } from '#lib/components/DataGrid.svelte'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'
import { stageStaticCloseLines, stageStaticOpenLines } from '#showcase/shell/resizable-stage.js'

// Default grid contents, shared by the page and the snippet's scope so the
// static demo, Show-code, and live render start from the same cells.
export const DEMO_VALUE: string[][] = [
  ['Name', 'Role', 'Team'],
  ['Ada Lovelace', 'Engineer', 'Platform'],
  ['Grace Hopper', 'Admiral', 'Research'],
  ['Alan Turing', 'Mathematician', 'Research'],
  ['Katherine Johnson', 'Analyst', 'Flight'],
]

export interface DataGridSnippetState {
  editable: Staged<TriState>
  showHeaders: Staged<TriState>
  hideHeaderToggle: Staged<TriState>
  // Each list applies only while its eye toggle is on, mirroring the page
  // (off omits the seed and the attribute; committed lists stay in the dialog).
  columnLabels: Staged<string[]>
  initialColumnWidths: Staged<string[]>
  // The cell data rides the snippet's own script block: the eye omits the
  // binding and the seed while off, so the snippet renders an empty grid.
  value: Staged<string[][]>
  maxColumns: Staged<string>
  storageKey: Staged<string>
  storagePrefix: Staged<string>
  size: Staged<string>
  ratios?: Staged<DataGridRatioOverrides>
}

// A max-columns line: omitted while the eye is off or the value is unset or
// not a positive integer (the demo falls back to the component default).
function maxColumnsLine(pair: Staged<string>, indent: number): string[] {
  if (!pair.on || pair.value.trim() === '') {
    return []
  }
  const parsed = Number(pair.value)
  return Number.isInteger(parsed) && parsed > 0 ? [`${' '.repeat(indent)}maxColumns={${parsed}}`] : []
}

// Validate unknown data into a string list (every entry a string). Returns
// null for anything else, so the dialogs and parse-back apply only
// well-shaped lists.
function parseStringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(entry => typeof entry === 'string')) {
    return null
  }
  return [...value]
}

// Parse a column-labels editor draft (a JSON array of strings). Returns null
// for anything else, so the dialog can block OK and explain instead of
// applying half-shaped data.
export function parseColumnLabelsValue(value: unknown): string[] | null {
  return parseStringList(value)
}

export function parseColumnLabelsJson(text: string): string[] | null {
  try {
    return parseStringList(JSON.parse(text))
  } catch {
    return null
  }
}

// Parse an initial-column-widths editor draft (a JSON array of strings).
// Returns null for anything else, so the dialog can block OK and explain
// instead of applying half-shaped data.
export function parseColumnWidthsValue(value: unknown): string[] | null {
  return parseStringList(value)
}

export function parseColumnWidthsJson(text: string): string[] | null {
  try {
    return parseStringList(JSON.parse(text))
  } catch {
    return null
  }
}

// Parse grid cell data into rows of strings (every row an array, every cell a
// string). Returns a fresh copy so a dialog commit never aliases the draft.
// Null for anything else, so the dialog can block OK and explain instead of
// applying half-shaped data.
export function parseGridValue(value: unknown): string[][] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const rows: string[][] = []
  for (const row of value) {
    if (!Array.isArray(row) || !row.every(cell => typeof cell === 'string')) {
      return null
    }
    rows.push([...row])
  }
  return rows
}

export function parseGridValueJson(text: string): string[][] | null {
  try {
    return parseGridValue(JSON.parse(text))
  } catch {
    return null
  }
}

export function buildDataGridSnippet({ editable, showHeaders, hideHeaderToggle, columnLabels, initialColumnWidths, value, maxColumns, storageKey, storagePrefix, size, ratios }: DataGridSnippetState): string {
  // JSON.stringify keeps the seeded lists and cell data valid no matter what
  // the labels or cells hold. The lists seed script-local state only while set;
  // unset omits both the declaration and the attribute. The cell data follows
  // the same rule, but it is a controlled binding, so the local state is what
  // its `onChange` writes back into.
  const seedList = (name: string, list: string[]): string => `  let ${name} = $state(${JSON.stringify(list)});`
  const scriptLines = [
    ...(value.on ? [`  let value = $state(${JSON.stringify(value.value)});`] : []),
    ...(columnLabels.on && columnLabels.value.length ? [seedList('columnLabels', columnLabels.value)] : []),
    ...(initialColumnWidths.on && initialColumnWidths.value.length ? [seedList('initialColumnWidths', initialColumnWidths.value)] : []),
  ]
  return [
    ...(scriptLines.length ? ['<script>', ...scriptLines, '</script>'] : []),
    ...stageStaticOpenLines('', 'h-auto max-h-[min(70vh,44rem)] w-full'),
    '    <DataGrid',
    ...(value.on ? ['      value={value}', '      onChange={next => (value = next)}'] : []),
    ...(columnLabels.on && columnLabels.value.length ? ['      columnLabels={columnLabels}'] : []),
    ...(initialColumnWidths.on && initialColumnWidths.value.length ? ['      initialColumnWidths={initialColumnWidths}'] : []),
    // Flag and size rows prefill their component default in the Value column;
    // the builder omits the default so Show-code stays minimal.
    ...boolAttrLine('editable', editable, 'yes', '      '),
    ...boolAttrLine('showHeaders', showHeaders, 'yes', '      '),
    ...boolAttrLine('hideHeaderToggle', hideHeaderToggle, 'no', '      '),
    ...maxColumnsLine(maxColumns, 6),
    ...textAttrLine('storageKey', storageKey, '      '),
    ...textAttrLine('storagePrefix', storagePrefix, '      '),
    ...sizeAttrLine(size, '      '),
    ...(ratios ? ratiosAttrLine(ratios, '      ') : []),
    '    />',
    ...stageStaticCloseLines(''),
  ].join('\n')
}
