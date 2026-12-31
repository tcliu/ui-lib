import { describe, expect, it } from 'vitest'
import { STAGE_PANE, STAGE_ROW_FILL } from '#showcase/shell/resizable-stage.js'
import {
  collectFilterOptions,
  columnFilterHasOptions,
} from '#lib/components/table-column-filters'
import { enumField } from '#showcase/playground/snippet-field.js'
import { syncFieldsOf, syncSnippetToState } from '#showcase/playground/snippet-sync.js'
import { eye, stage, staged } from '#showcase/playground/staged.js'
import {
  buildDataTableSnippet,
  DEMO_FILTER_MODES,
  parseAmount,
  parseChooserColumnsJson,
  parseChooserColumnsValue,
  parseFiltersJson,
  parseFiltersValue,
  parseRowsJson,
  parseRowsValue,
  parseSearchKeysJson,
  parseSearchKeysValue,
  TABLE_STAGE_PANE,
  TABLE_STAGE_PANE_FILL,
  TABLE_STAGE_PANE_STICKY,
  updateDemoFilter,
  type DataTableSnippetState,
} from './demo-snippet'

const base: DataTableSnippetState = {
  rows: staged(
    [
      {
        id: 'p1',
        name: 'Catalog',
        status: 'Active',
        owner: 'Avery Chen',
        region: 'EMEA',
        due: '2026-01-01',
        updated: '2026-01-01T08:30:00',
        amount: '$1234.56',
        notes: 'Ready',
      },
      {
        id: 'p2',
        name: 'Editor',
        status: 'Draft',
        owner: 'Jordan Ellis',
        region: 'AMER',
        due: '2026-02-02',
        updated: '2026-02-02T14:45:00',
        amount: '$2469.12',
        notes: 'Pending',
      },
    ],
    true,
  ),
  showSearch: staged('', true),
  showPagination: staged('', true),
  layout: staged('flow'),
  selectable: staged('', true),
  dense: staged('', true),
  resizable: staged('', true),
  loading: staged('', true),
  bordered: staged('', true),
  placeholder: staged(''),
  emptyMessage: staged(''),
  trailing: '',
  searchAriaLabel: staged(''),
  searchKeys: staged(null, true),
  chooserLabel: staged(''),
  chooserResetLabel: staged(''),
  filters: staged({}, true),
  selectAllAriaLabel: staged(''),
  selectionCountPosition: staged('end'),
  allSelected: staged('', true),
  someSelected: staged('', true),
  containerClassName: staged(''),
  tableClassName: staged(''),
  storageKey: staged(''),
  storagePrefix: staged(''),
  variant: staged(''),
  resetWidthsSignal: staged('', true),
  size: staged('', true),
}

describe('buildDataTableSnippet', () => {
  it('omits the trailing snippet while unset and emits the suffix when set', () => {
    const unset = buildDataTableSnippet(base)
    expect(unset).not.toContain('trailing: tableTrailing,')
    expect(unset).not.toContain('{#snippet tableTrailing()}')
    const set = buildDataTableSnippet({ ...base, trailing: 'entries' })
    expect(set).toContain('trailing: tableTrailing,')
    expect(set).toContain('{#snippet tableTrailing()}')
    expect(set).toContain('{visibleTotal(rows, pgQuery, pgFilters)} entries</span>')
  })

  it('escapes the trailing suffix', () => {
    const source = buildDataTableSnippet({ ...base, trailing: 'a & <b>' })
    expect(source).toContain('{visibleTotal(rows, pgQuery, pgFilters)} a &amp; &lt;b&gt;</span>')
  })

  it('emits the pagination object with the scope paging wiring', () => {
    const source = buildDataTableSnippet(base)
    expect(source).toContain('pagination={{')
    expect(source).toContain('total: visibleTotal(rows, pgQuery, pgFilters),')
    expect(source).toContain('pageSize: demoPageSize,')
    expect(source).toContain('currentPage: pgPage,')
    expect(source).toContain('onPageChange: handlePageChange,')
    expect(source).toContain('onPageSizeChange: handlePageSizeChange,')
  })

  it('declares rows and columns in a leading script', () => {
    const source = buildDataTableSnippet(base)
    expect(source.startsWith('<script>')).toBe(true)
    expect(source).toContain(
      '{"id":"p1","name":"Catalog","status":"Active","owner":"Avery Chen","region":"EMEA","due":"2026-01-01","updated":"2026-01-01T08:30:00","amount":"$1234.56","notes":"Ready"},',
    )
    expect(source).toContain(
      "{ key: 'id', header: 'ID', sortable: true, minWidth: '5rem', sticky: 'left', cell: idCell }",
    )
    expect(source).toContain("{ key: 'name', header: 'Name', sortable: true")
    expect(source).toContain("{ key: 'status', header: 'Status', searchable: true, filterable: true, filterMultiple: true")
    expect(source).toContain("{ key: 'region', header: 'Region', searchable: true, filterable: true, filterMultiple: true")
    expect(source).toContain(
      "{ key: 'owner', header: 'Owner', sortable: true, searchable: true, filterable: true, minWidth: '10rem', cell: ownerCell }",
    )
    expect(source).toContain(
      "{ key: 'due', header: 'Due', sortable: true, filterable: true, filterDateRange: true, minWidth: '11rem', cell: dueCell }",
    )
    expect(source).toContain(
      "{ key: 'updated', header: 'Updated', sortable: true, filterable: true, filterDateTimeRange: true, minWidth: '13rem', cell: updatedCell }",
    )
    expect(source.indexOf("{ key: 'due'")).toBeLessThan(source.indexOf("{ key: 'updated'"))
    expect(source).toContain(
      "{ key: 'notes', header: 'Notes', filterable: true, filterOptions: [], minWidth: '18rem', sticky: 'right', cell: notesCell }",
    )
    expect(source).toContain(
      "sortable: true, num: true, minWidth: '7rem', cellClass: 'text-right', cell: amountCell, sortValue: row => parseAmount(row.amount), filterable: true, filterRange: true, filterNumber: row => parseAmount(row.amount) }",
    )
    expect(source).toContain('<span class="text-slate-300">{row.due}</span>')
    expect(source).toContain('<span class="text-slate-300">{row.updated}</span>')
    expect(source).toContain('<span class="font-mono text-slate-300 tabular-nums">{row.amount}</span>')
    expect(source).toContain('function parseAmount(text)')
    expect(source).toContain("sticky: 'left'")
    expect(source).toContain("sticky: 'right'")
    expect(source.indexOf('</script>')).toBeGreaterThan(0)
    expect(source.indexOf('</script>')).toBeLessThan(source.indexOf('<DataTable'))
  })

  it('serializes user-edited row values so quotes cannot break the script', () => {
    const [row] = base.rows.value
    const edited = { ...row, name: "O'Brien", notes: 'a "quoted" note' }
    const source = buildDataTableSnippet({ ...base, rows: staged([edited], true) })
    expect(source).toContain(JSON.stringify(edited))
    expect(source).not.toContain("name: 'O'Brien'")
  })

  it('escapes a script-closing sequence in row values and search keys', () => {
    const [row] = base.rows.value
    const edited = { ...row, notes: '</script><b>x</b>' }
    const source = buildDataTableSnippet({
      ...base,
      rows: staged([edited], true),
      searchKeys: staged(['</script>'], true),
    })
    expect(source).toContain('\\u003C/script>\\u003Cb>x\\u003C/b>')
    expect(source).toContain('["\\u003C/script>"]')
    expect(source).not.toContain('</script><b>')
  })

  it('omits every tri-state flag while unset', () => {
    const source = buildDataTableSnippet(base)
    for (const flag of [
      'showSearch',
      'showPagination',
      'selectable',
      'dense',
      'resizable',
      'loading',
    ]) {
      expect(source).not.toContain(`\n      ${flag}`)
    }
    expect(source).not.toContain('layout=')
    expect(source).not.toContain('selectionCountPosition=')
    expect(source).not.toContain('selectedIds=')
    expect(source).not.toContain('resizeAriaLabel=')
    expect(source).not.toMatch(/^\s*size=/m)
  })

  it('emits the loading flag when set', () => {
    const source = buildDataTableSnippet({ ...base, loading: staged('yes', true) })
    expect(source).toContain('\n      loading\n')
  })

  it('emits selectionCountPosition only while applied and non-default', () => {
    expect(
      buildDataTableSnippet({ ...base, selectionCountPosition: staged('start', true) }),
    ).toContain('      selectionCountPosition="start"')
    expect(
      buildDataTableSnippet({ ...base, selectionCountPosition: staged('end', true) }),
    ).not.toContain('selectionCountPosition=')
    expect(
      buildDataTableSnippet({ ...base, selectionCountPosition: staged('start') }),
    ).not.toContain('selectionCountPosition=')
  })

  it('emits a resizable aria label only while resizable is applied', () => {
    expect(buildDataTableSnippet({ ...base, resizable: staged('yes', true) })).toContain(
      '      resizeAriaLabel={column => `Resize ${column.header}`}',
    )
    expect(buildDataTableSnippet({ ...base, resizable: staged('no', true) })).not.toContain(
      'resizeAriaLabel=',
    )
  })

  it('emits ratios only while applied to a non-empty override', () => {
    expect(buildDataTableSnippet({ ...base, ratios: staged({ font: 1 }, true) })).toContain(
      '      ratios={{"font":1}}',
    )
    expect(buildDataTableSnippet({ ...base, ratios: staged({ font: 1 }) })).not.toContain('ratios=')
    expect(buildDataTableSnippet({ ...base, ratios: staged({}, true) })).not.toContain('ratios=')
  })

  it('emits layout only when a non-default mode is enabled', () => {
    expect(buildDataTableSnippet({ ...base, layout: staged('sticky', true) })).toContain(
      '      layout="sticky"',
    )
    expect(buildDataTableSnippet({ ...base, layout: staged('fill', true) })).toContain(
      '      layout="fill"',
    )
    expect(buildDataTableSnippet({ ...base, layout: staged('flow', true) })).not.toContain('layout=')
    expect(buildDataTableSnippet({ ...base, layout: staged('sticky') })).not.toContain('layout=')
  })

  it('gives the sticky layout a natural-height pane so the Demo pane scrolls', () => {
    const on = buildDataTableSnippet({ ...base, layout: staged('sticky', true) })
    expect(on).toContain(`<div class="${STAGE_PANE} ${TABLE_STAGE_PANE_STICKY}"`)
    expect(on).toContain('      layout="sticky"')
  })

  it('emits a named size as a string and a numeric size as an expression', () => {
    expect(buildDataTableSnippet({ ...base, size: staged('lg', true) })).toContain('size="lg"')
    expect(buildDataTableSnippet({ ...base, size: staged('14', true) })).toContain('size={14}')
    expect(buildDataTableSnippet({ ...base, size: staged('huge', true) })).not.toMatch(/^\s*size=/m)
  })

  it('emits a non-default variant and omits the data default', () => {
    expect(buildDataTableSnippet({ ...base, variant: staged('docs', true) })).toContain('      variant="docs"')
    expect(buildDataTableSnippet({ ...base, variant: staged('data', true) })).not.toContain('variant=')
    expect(buildDataTableSnippet({ ...base, variant: staged('docs') })).not.toContain('variant=')
  })

  it('adds selection wiring only while selectable', () => {
    const source = buildDataTableSnippet({ ...base, selectable: staged('yes', true) })
    expect(source).toContain('\n      selectable\n')
    expect(source).toContain('selectedIds={pgSelected}')
    const explicit = buildDataTableSnippet({ ...base, selectable: staged('no', true) })
    expect(explicit).not.toContain('selectable')
    expect(explicit).not.toContain('selectedIds=')
  })

  it('omits component defaults (the Value column prefills them)', () => {
    const source = buildDataTableSnippet({
      ...base,
      showSearch: staged('yes', true),
      selectable: staged('no', true),
      dense: staged('no', true),
      resizable: staged('no', true),
      loading: staged('no', true),
      layout: staged('flow', true),
      size: staged('md', true),
    })
    for (const flag of ['showSearch', 'selectable', 'dense', 'resizable', 'loading']) {
      expect(source).not.toContain(`\n      ${flag}`)
    }
    expect(source).not.toContain('layout=')
    expect(source).not.toMatch(/^\s*size=/m)
  })

  it('emits ={false} for a default-true flag when cleared', () => {
    expect(buildDataTableSnippet({ ...base, showSearch: staged('no', true) })).toContain('showSearch={false}')
  })

  it('wraps the table in the handle-less static stage the page renders', () => {
    const source = buildDataTableSnippet(base)
    expect(source).toContain(`<div class="${STAGE_ROW_FILL}">`)
    expect(source).toContain(`<div class="${STAGE_PANE} ${TABLE_STAGE_PANE}">`)
    expect(source).not.toContain('stageWidth')
    expect(source).not.toContain('role="separator"')
  })

  it('does not restyle the shared footer or scrollport from the stage wrapper', () => {
    for (const classes of [TABLE_STAGE_PANE, TABLE_STAGE_PANE_FILL, TABLE_STAGE_PANE_STICKY]) {
      expect(classes).not.toContain('data-table-pagination')
      expect(classes).not.toContain('data-table-scroll')
    }
    // Sticky and fill rely on the component's own layout mode, with no wrapper
    // child styling at all.
    for (const classes of [TABLE_STAGE_PANE_FILL, TABLE_STAGE_PANE_STICKY]) {
      expect(classes).not.toContain('[&')
    }
  })

  it('bounds the stage and emits layout only while the fill layout is on', () => {
    const off = buildDataTableSnippet(base)
    expect(off).not.toContain('layout=')
    expect(off).toContain(`<div class="${STAGE_PANE} ${TABLE_STAGE_PANE}"`)

    const on = buildDataTableSnippet({ ...base, layout: staged('fill', true) })
    expect(on).toContain('      layout="fill"')
    expect(on).toContain(`<div class="${STAGE_PANE} ${TABLE_STAGE_PANE_FILL}"`)
  })

  it('emits bordered only when it differs from the default', () => {
    expect(buildDataTableSnippet({ ...base, bordered: staged('no', true) })).toContain('\n      bordered={false}\n')
    expect(buildDataTableSnippet({ ...base, bordered: staged('yes', true) })).not.toContain('bordered=')
    expect(buildDataTableSnippet({ ...base, bordered: staged('no') })).not.toContain('bordered=')
  })

  it('escapes placeholder quotes for the attribute', () => {
    const source = buildDataTableSnippet({ ...base, placeholder: staged('Find "rows"', true) })
    expect(source).toContain('searchPlaceholder="Find &quot;rows&quot;"')
  })

  it('omits every label while unset and emits each literal when set', () => {
    const source = buildDataTableSnippet(base)
    for (const label of [
      'searchAriaLabel=',
      'chooserLabel=',
      'chooserResetLabel=',
      'selectAllAriaLabel=',
      'containerClassName=',
      'tableClassName=',
      'storageKey=',
    ]) {
      expect(source).not.toContain(label)
    }
    const set = buildDataTableSnippet({
      ...base,
      selectable: staged('yes', true),
      searchAriaLabel: staged('Find rows', true),
      chooserLabel: staged('Columns', true),
      chooserResetLabel: staged('Reset', true),
      selectAllAriaLabel: staged('Select all', true),
      containerClassName: staged('custom-wrap', true),
      tableClassName: staged('min-w-[40rem]', true),
      storageKey: staged('demo-widths', true),
      storagePrefix: staged('app:column-widths:', true),
    })
    expect(set).toContain('searchAriaLabel="Find rows"')
    expect(set).toContain('chooserLabel="Columns"')
    expect(set).toContain('chooserResetLabel="Reset"')
    expect(set).toContain('selectAllAriaLabel="Select all"')
    expect(set).toContain('containerClassName="custom-wrap"')
    expect(set).toContain('tableClassName="min-w-[40rem]"')
    expect(set).toContain('storageKey="demo-widths"')
    expect(set).toContain('storagePrefix="app:column-widths:"')
  })

  it('omits staged text props while the eye is off and emits them while on', () => {
    const off = buildDataTableSnippet({ ...base, chooserLabel: staged('Columns'), storageKey: staged('demo-widths') })
    expect(off).not.toContain('chooserLabel=')
    expect(off).not.toContain('storageKey=')
    const on = buildDataTableSnippet({
      ...base,
      chooserLabel: staged('Columns', true),
      storageKey: staged('demo-widths', true),
    })
    expect(on).toContain('chooserLabel="Columns"')
    expect(on).toContain('storageKey="demo-widths"')
  })

  it('omits the staged size while its eye is off', () => {
    expect(buildDataTableSnippet({ ...base, size: staged('lg') })).not.toMatch(/^\s*size=/m)
  })

  it('seeds searchKeys as script-local state only while set', () => {
    expect(buildDataTableSnippet(base)).not.toContain('searchKeys')
    const set = buildDataTableSnippet({ ...base, searchKeys: staged(['name', 'status'], true) })
    expect(set).toContain('let searchKeys = $state(["name","status"]);')
    expect(set).toContain('searchKeys={searchKeys}')
  })

  it('omits searchKeys while its eye is off, keeping the committed list', () => {
    const source = buildDataTableSnippet({ ...base, searchKeys: staged(['name', 'status']) })
    expect(source).not.toContain('searchKeys')
  })

  it('derives filterOptions from the full rows for option-list filterable columns', () => {
    const source = buildDataTableSnippet(base)
    expect(source).toContain('filterOptions: collectFilterOptions(rows, column)')
    expect(source).toContain('column.filterable && columnFilterHasOptions(column)')
    expect(source).not.toContain('!column.filterRange')
    const script = source.slice(source.indexOf('<script>') + '<script>'.length, source.indexOf('</script>'))
    const cell = () => () => {}
    const evaluate = new Function(
      'idCell',
      'nameCell',
      'statusCell',
      'ownerCell',
      'regionCell',
      'dueCell',
      'updatedCell',
      'amountCell',
      'notesCell',
      'columnFilterHasOptions',
      `${script}; return { rows, columns }`,
    ) as (...cells: unknown[]) => {
      rows: typeof base.rows.value
      columns: Array<{
        key: string
        header: string
        filterable?: boolean
        filterRange?: boolean
        filterDateRange?: boolean
        filterDateTimeRange?: boolean
        filterOptions?: ReturnType<typeof collectFilterOptions>
      }>
    }
    const evaluated = evaluate(
      cell,
      cell,
      cell,
      cell,
      cell,
      cell,
      cell,
      cell,
      cell,
      columnFilterHasOptions,
    )
    const expectedKeys = ['name', 'status', 'owner', 'region']
    for (const column of evaluated.columns) {
      if (expectedKeys.includes(column.key)) {
        expect(column.filterOptions).toEqual(collectFilterOptions(evaluated.rows, column))
      } else if (column.key === 'notes') {
        expect(column.filterOptions).toEqual([])
      } else {
        expect(column.filterOptions).toBeUndefined()
      }
    }
  })

  it('validates search-keys drafts as string arrays', () => {
    expect(parseSearchKeysValue(['name'])).toEqual(['name'])
    expect(parseSearchKeysValue('name')).toBeNull()
    expect(parseSearchKeysValue([42])).toBeNull()
    expect(parseSearchKeysJson('["name", "status"]')).toEqual(['name', 'status'])
    expect(parseSearchKeysJson('not json')).toBeNull()
    expect(parseSearchKeysJson('{"name": 1}')).toBeNull()
  })

  it('parses currency-formatted amounts and leaves unparseable text null', () => {
    expect(parseAmount('$1,234.56')).toBe(1234.56)
    expect(parseAmount('$100000')).toBe(100000)
    expect(parseAmount('-$12.5')).toBe(-12.5)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('$abc')).toBeNull()
  })

  it('maps every demo column to one shared filter mode', () => {
    expect(DEMO_FILTER_MODES).toEqual({
      name: 'text',
      status: 'multiple',
      owner: 'text',
      region: 'multiple',
      due: 'date',
      updated: 'datetime',
      amount: 'number',
    })
  })

  it('validates filter drafts by each demo column mode and round-trips them', () => {
    const valid = {
      name: 'Catalog',
      status: ['Active', 'Draft'],
      owner: 'Avery Chen',
      region: [],
      due: { from: '2026-01-01', to: '2026-02-01' },
      updated: { from: '2026-01-01T08:30:00', to: '2026-02-01T09:45:10' },
      amount: { min: -5.5, max: 500 },
    }
    expect(parseFiltersValue(valid)).toEqual(valid)
    expect(parseFiltersJson(JSON.stringify(valid))).toEqual(valid)
    expect(parseFiltersValue({ status: [] })).toEqual({ status: [] })
    expect(parseFiltersValue({ amount: { min: 0 } })).toEqual({ amount: { min: 0 } })
    expect(parseFiltersValue({ amount: {} })).toEqual({ amount: {} })
    expect(parseFiltersValue({ due: { from: '2026-01-01' } })).toEqual({
      due: { from: '2026-01-01' },
    })
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:00' } })).toEqual({
      updated: { from: '2026-01-01T08:30:00' },
    })
  })

  it('drops a column key when its incoming filter value is blank', () => {
    const active = { name: 'Catalog', status: ['Active'], amount: { min: 10 }, due: { from: '2026-01-01' } }
    expect(updateDemoFilter(active, 'name', '')).toEqual({
      status: ['Active'],
      amount: { min: 10 },
      due: { from: '2026-01-01' },
    })
    expect(updateDemoFilter(active, 'status', [])).toEqual({
      name: 'Catalog',
      amount: { min: 10 },
      due: { from: '2026-01-01' },
    })
    expect(updateDemoFilter(active, 'amount', {})).toEqual({
      name: 'Catalog',
      status: ['Active'],
      due: { from: '2026-01-01' },
    })
    expect(updateDemoFilter(active, 'due', { from: '   ' })).toEqual({
      name: 'Catalog',
      status: ['Active'],
      amount: { min: 10 },
    })
    expect(updateDemoFilter(active, 'name', 'Editor')).toEqual({
      ...active,
      name: 'Editor',
    })
    expect(active).toHaveProperty('name', 'Catalog')
  })

  it('rejects shapes and modes inconsistent with the demo columns', () => {
    expect(parseFiltersValue({ status: 'Active' })).toBeNull()
    expect(parseFiltersValue({ name: ['Catalog'] })).toBeNull()
    expect(parseFiltersValue({ name: { min: 1 } })).toBeNull()
    expect(parseFiltersValue({ amount: '100' })).toBeNull()
    expect(parseFiltersValue({ amount: { from: '2026-01-01' } })).toBeNull()
    expect(parseFiltersValue({ due: [1] })).toBeNull()
    expect(parseFiltersValue({ due: { min: 1 } })).toBeNull()
    expect(parseFiltersValue({ updated: { min: 1 } })).toBeNull()
    expect(parseFiltersValue({ due: { from: '2026-01-01T08:30:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01', to: '2026-02-01' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01 08:30:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30' } })).toBeNull()
    expect(parseFiltersValue({ id: 'p1' })).toBeNull()
    expect(parseFiltersValue({ notes: 'Ready' })).toBeNull()
    expect(parseFiltersValue({ unknown: 'x' })).toBeNull()
    expect(parseFiltersValue({ status: [1] })).toBeNull()
    expect(parseFiltersValue({ status: null })).toBeNull()
    expect(parseFiltersValue({ amount: { min: '10' } })).toBeNull()
    expect(parseFiltersValue({ amount: { min: Number.NaN } })).toBeNull()
    expect(parseFiltersValue({ amount: { low: 10 } })).toBeNull()
    expect(parseFiltersValue([])).toBeNull()
    expect(parseFiltersValue(null)).toBeNull()
  })

  it('rejects malformed calendar dates and clock ranges in filter bounds', () => {
    expect(parseFiltersValue({ due: { from: '2026-1-1' } })).toBeNull()
    expect(parseFiltersValue({ due: { from: '2026-02-30' } })).toBeNull()
    expect(parseFiltersValue({ due: { from: '2024-02-29' } })).toEqual({
      due: { from: '2024-02-29' },
    })
    expect(parseFiltersValue({ due: { from: 'TBD' } })).toBeNull()
    expect(parseFiltersValue({ due: { from: '2026-01-01junk' } })).toBeNull()
    expect(parseFiltersValue({ due: { from: '2026-01-01T08:30:00' } })).toBeNull()
    expect(parseFiltersValue({ due: { from: 20260101 } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-02-30T00:00:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T24:00:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:60:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:60' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:00.500' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:00Z' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:00+01:00' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: '2026-01-01T08:30:00xyz' } })).toBeNull()
    expect(parseFiltersValue({ updated: { from: 20260101 } })).toBeNull()
    expect(parseFiltersJson('{"status":["Active"]}')).toEqual({ status: ['Active'] })
    expect(parseFiltersJson('{"amount":{"min":100,"max":500}}')).toEqual({
      amount: { min: 100, max: 500 },
    })
    expect(parseFiltersJson('{"updated":{"from":"2026-01-01T08:30:00"}}')).toEqual({
      updated: { from: '2026-01-01T08:30:00' },
    })
    expect(parseFiltersJson('{"updated":{"from":"bad"}}')).toBeNull()
    expect(parseFiltersJson('not json')).toBeNull()
  })

  it('validates rows drafts as full demo-row arrays', () => {
    const valid = [
      {
        id: 'p1',
        name: 'Catalog',
        status: 'Active',
        owner: 'Avery Chen',
        region: 'EMEA',
        due: '2026-01-01',
        updated: '2026-01-01T08:30:00',
        amount: '$1234.56',
        notes: 'Ready',
      },
    ]
    expect(parseRowsValue(valid)).toEqual(valid)
    expect(parseRowsValue([])).toEqual([])
    expect(parseRowsValue('rows')).toBeNull()
    expect(parseRowsValue([{ id: 'p1', name: 'Catalog' }])).toBeNull()
    expect(parseRowsValue([{ ...valid[0], status: 42 }])).toBeNull()
    expect(parseRowsValue([{ ...valid[0], extra: true }])).toBeNull()
    expect(parseRowsValue([{ ...valid[0], due: undefined }])).toBeNull()
    expect(parseRowsJson(JSON.stringify(valid))).toEqual(valid)
    expect(parseRowsJson('not json')).toBeNull()
    expect(parseRowsJson('{"id": "p1"}')).toBeNull()
  })

  it('keeps scope selection expressions until an override forces a literal', () => {
    const scoped = buildDataTableSnippet({ ...base, selectable: staged('yes', true) })
    expect(scoped).toContain('allSelected={pgSelected.size > 0 && pgSelected.size === rows.length}')
    expect(scoped).toContain('someSelected={pgSelected.size > 0 && pgSelected.size < rows.length}')
    const forced = buildDataTableSnippet({
      ...base,
      selectable: staged('yes', true),
      allSelected: staged('yes', true),
      someSelected: staged('no', true),
    })
    expect(forced).toContain('\n      allSelected\n')
    expect(forced).toContain('someSelected={false}')
    expect(forced).not.toContain('pgSelected.size')
  })

  it('omits staged boolean flags while their eye is off', () => {
    const source = buildDataTableSnippet({
      ...base,
      showSearch: staged('no'),
      dense: staged('yes'),
      loading: staged('yes'),
      selectable: staged('yes'),
      allSelected: staged('yes'),
      someSelected: staged('yes'),
      resizable: staged('yes'),
      layout: staged('sticky'),
      bordered: staged('yes'),
      showPagination: staged('yes'),
    })
    for (const flag of [
      'showSearch',
      'showPagination',
      'selectable',
      'dense',
      'resizable',
      'loading',
      'layout',
      'allSelected',
      'someSelected',
    ]) {
      expect(source).not.toContain(flag)
    }
    expect(source).not.toContain('selectedIds=')
    expect(source).not.toContain('resizeAriaLabel=')
  })

  it('omits the widths-reset signal while its eye is off', () => {
    const source = buildDataTableSnippet({ ...base, resetWidthsSignal: staged('2') })
    expect(source).not.toContain('resetWidthsSignal=')
    expect(buildDataTableSnippet({ ...base, resetWidthsSignal: staged('2', true) })).toContain('resetWidthsSignal={2}')
  })
  it('emits the widths-reset signal only while a positive integer', () => {
    expect(buildDataTableSnippet(base)).not.toContain('resetWidthsSignal=')
    expect(buildDataTableSnippet({ ...base, resetWidthsSignal: staged('0', true) })).not.toContain('resetWidthsSignal=')
    expect(buildDataTableSnippet({ ...base, resetWidthsSignal: staged('nope', true) })).not.toContain(
      'resetWidthsSignal=',
    )
    expect(buildDataTableSnippet({ ...base, resetWidthsSignal: staged('2', true) })).toContain('resetWidthsSignal={2}')
  })

  it('writes the compiled layout attribute back into the staged prop', () => {
    const fieldsFor = (layout: ReturnType<typeof staged<string>>) =>
      syncFieldsOf([
        enumField({
          name: 'layout',
          type: "'flow' | 'sticky' | 'fill'",
          defaultValue: "'flow'",
          note: '',
          options: [
            { value: 'flow', label: 'flow' },
            { value: 'sticky', label: 'sticky' },
            { value: 'fill', label: 'fill' },
          ],
          ...eye(layout),
          onChange: value =>
            stage(layout, value === 'sticky' || value === 'fill' ? value : 'flow'),
          placeholder: 'flow',
          clearLabel: 'Clear layout',
        }),
      ])

    const applied = staged('flow')
    syncSnippetToState(buildDataTableSnippet({ ...base, layout: staged('fill', true) }), {
      tag: 'DataTable',
      fields: fieldsFor(applied),
      onDone: () => {},
    })
    expect(applied).toEqual({ value: 'fill', on: true })

    const parked = staged('sticky')
    syncSnippetToState(buildDataTableSnippet(base), {
      tag: 'DataTable',
      fields: fieldsFor(parked),
      onDone: () => {},
    })
    expect(parked).toEqual({ value: 'sticky', on: false })

    const reset = staged('sticky', true)
    syncSnippetToState(buildDataTableSnippet({ ...base, layout: staged('sticky', true) }).replace('layout="sticky"', 'layout="flow"'), {
      tag: 'DataTable',
      fields: fieldsFor(reset),
      onDone: () => {},
    })
    expect(reset).toEqual({ value: 'flow', on: false })
  })

  it('validates chooser drafts against the canonical columns', () => {
    const canonical = [
      { key: 'id', header: 'ID' },
      { key: 'name', header: 'Name' },
    ]
    const valid = [
      { key: 'id', header: 'ID', checked: true },
      { key: 'name', header: 'Name', checked: false },
    ]
    expect(parseChooserColumnsValue(valid, canonical)).toEqual(valid)
    expect(parseChooserColumnsValue([], canonical)).toBeNull()
    expect(parseChooserColumnsValue(valid, [...canonical, { key: 'status', header: 'Status' }])).toBeNull()
    expect(parseChooserColumnsValue([{ key: 'id', header: 'ID' }, valid[1]], canonical)).toBeNull()
    expect(
      parseChooserColumnsValue(
        [
          { key: 'id', header: 'ID', checked: true },
          { key: 'id', header: 'ID', checked: false },
        ],
        canonical,
      ),
    ).toBeNull()
    expect(
      parseChooserColumnsValue(
        [
          { key: 'id', header: 'Renamed', checked: true },
          { key: 'name', header: 'Name', checked: true },
        ],
        canonical,
      ),
    ).toBeNull()
    expect(parseChooserColumnsJson(JSON.stringify(valid), canonical)).toEqual(valid)
    expect(parseChooserColumnsJson('not json', canonical)).toBeNull()
  })
})
