import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import DataTable, { type DataTableColumn } from './DataTable.svelte'
import { createTableModel } from './use-table-model.svelte'

interface Row {
  id: number
  name: string
  status: string
  amount: number | null
  updated: string
  created: string
}

const ROWS: Row[] = [
  { id: 1, name: 'alpha', status: 'Active', amount: 100, updated: '2026-01-10', created: '2026-01-10T08:30:00' },
  { id: 2, name: 'beta', status: 'Draft', amount: 250, updated: '2026-02-15', created: '2026-02-15T14:45:00' },
  { id: 3, name: 'gamma', status: 'Active', amount: null, updated: '2026-03-20', created: '2026-03-20T00:00:00' },
]

const COLUMNS: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name', filterable: true },
  { key: 'status', header: 'Status', filterable: true },
]

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mountTable(props: Record<string, unknown> = {}): void {
  if (instance) {
    unmount(instance)
    instance = null
  }
  instance = mount(DataTable as unknown as Parameters<typeof mount>[0], {
    target,
    props: { rows: ROWS, columns: COLUMNS, rowId: (row: Row) => String(row.id), ...props },
  })
  flushSync()
}

function bodyRows(): number {
  return target.querySelectorAll('tbody tr').length
}

function trigger(column: string): HTMLButtonElement {
  const button = target.querySelector(`th button[aria-label="Filter ${column}"]`)
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`filter trigger for ${column} not found`)
  }
  return button
}

function openPanel(column: string): HTMLDivElement {
  trigger(column).click()
  flushSync()
  const panel = document.body.querySelector('[role=group][aria-label="Filter ' + column + '"]')
  if (!(panel instanceof HTMLDivElement)) {
    throw new Error(`filter panel for ${column} not found`)
  }
  return panel
}

function filterInput(panel: HTMLElement): HTMLInputElement {
  const input = panel.querySelector('input[role=combobox]')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('filter input not found')
  }
  return input
}

function typeInto(input: HTMLInputElement, value: string): void {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

async function commitField(input: HTMLInputElement): Promise<void> {
  input.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
  await Promise.resolve()
  flushSync()
}

describe('DataTable column filters', () => {
  it('renders a funnel trigger per filterable column', () => {
    mountTable()
    expect(target.querySelectorAll('th button[aria-label^="Filter "]')).toHaveLength(2)
    // The popup stays closed until the trigger is used.
    expect(document.body.querySelector('[role=group][aria-label^="Filter "]')).toBeNull()

    mountTable({ columns: [{ key: 'name', header: 'Name' }] })
    expect(target.querySelectorAll('th button[aria-label^="Filter "]')).toHaveLength(0)
  })

  it('hides the clear-filters control and its toolbar row when search is hidden', () => {
    mountTable({ showSearch: false })
    expect(target.querySelector('button[aria-label="Clear filters"]')).toBeNull()
    // Column triggers still work without the search toolbar.
    expect(target.querySelectorAll('th button[aria-label^="Filter "]')).toHaveLength(2)
  })

  it('opens a panel from the trigger and focuses its input', async () => {
    mountTable()
    const panel = openPanel('Status')
    // The panel is portalled after the toggle, and the input takes focus once
    // it mounts.
    await tick()
    flushSync()
    expect(document.activeElement).toBe(filterInput(panel))
    expect(trigger('Status').getAttribute('aria-expanded')).toBe('true')
  })

  it('filters the rows it owns and restores them when cleared', () => {
    mountTable()
    expect(bodyRows()).toBe(3)

    typeInto(filterInput(openPanel('Status')), 'Active')
    expect(bodyRows()).toBe(2)

    typeInto(filterInput(openPanel('Name')), 'gamma')
    expect(bodyRows()).toBe(1)

    const statusPanel = document.body.querySelector('[role=group][aria-label="Filter Status"]') as HTMLElement
    ;(statusPanel.querySelector('button[aria-label="Clear Status"]') as HTMLButtonElement).click()
    flushSync()
    expect(bodyRows()).toBe(1)

    // The toolbar clear drops every column filter.
    ;(target.querySelector('button[aria-label="Clear filters"]') as HTMLButtonElement).click()
    flushSync()
    expect(bodyRows()).toBe(3)
  })

  it('shows the per-column clear inside the field only while the filter has text', () => {
    mountTable()
    const panel = openPanel('Status')
    const input = filterInput(panel)
    expect(panel.querySelector('button[aria-label="Clear Status"]')).toBeNull()
    typeInto(input, 'Active')
    const clear = panel.querySelector('button[aria-label="Clear Status"]') as HTMLButtonElement
    expect(clear).not.toBeNull()
    expect(clear.disabled).toBe(false)
    expect(input.parentElement?.contains(clear)).toBe(true)
  })

  it('marks a filtered column with ink and a badge, keeping the glyph shape', () => {
    mountTable()
    const restPath = trigger('Status').querySelector('path')?.getAttribute('d')
    expect(trigger('Status').className).toContain('text-slate-400')
    expect(target.querySelector('[data-filter-badge]')).toBeNull()

    typeInto(filterInput(openPanel('Status')), 'Active')
    expect(trigger('Status').className).toContain('text-cyan-400')
    // Same silhouette, so the mark never reads as a different control.
    expect(trigger('Status').querySelector('path')?.getAttribute('d')).toBe(restPath)
    expect(target.querySelector('[data-filter-badge]')).not.toBeNull()
  })

  it('renders the thin filter trigger scaled to 80% inside its box', () => {
    mountTable()
    const triggerEl = trigger('Status')
    expect(triggerEl.querySelector('svg')?.getAttribute('viewBox')).toBe('-2.5 -2.5 25 25')
    expect(triggerEl.querySelector('svg path')?.getAttribute('d')).toBe(
      'M 0 2.5H 20V 5H 0ZM 3.5 8.75H 16.5V 11.25H 3.5ZM 7 15H 13V 17.5H 7Z',
    )
  })

  it('emits onFilter and leaves the rows untouched', () => {
    const onFilter = vi.fn()
    mountTable({ onFilter })
    typeInto(filterInput(openPanel('Status')), 'Active')
    expect(onFilter).toHaveBeenCalledWith('status', 'Active')
    expect(bodyRows()).toBe(3)
  })

  it('stays a presenter when pagination is configured without a callback', () => {
    const onPageChange = vi.fn()
    mountTable({
      rows: [ROWS[0]],
      pagination: { total: 3, pageSize: 1, currentPage: 1, onPageChange },
    })
    typeInto(filterInput(openPanel('Status')), 'Draft')
    expect(bodyRows()).toBe(1)
  })

  it('treats a blank filter as no filter', () => {
    mountTable()
    typeInto(filterInput(openPanel('Status')), '   ')
    expect(bodyRows()).toBe(3)
  })

  it('keeps sort arrows in the header whether filtered or not', () => {
    const columns: DataTableColumn<Row>[] = [{ key: 'name', header: 'Name', sortable: true, filterable: true }]
    mountTable({ columns })
    expect(target.querySelector('th button[aria-label="Sort Name ascending"]')).not.toBeNull()
    expect(trigger('Name')).toBeInstanceOf(HTMLButtonElement)
  })

  it('uses TagInput tags for a filterMultiple column and ORs them', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'name', header: 'Name', filterable: true },
      { key: 'status', header: 'Status', filterable: true, filterMultiple: true },
    ]
    mountTable({ columns })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    expect(panel.querySelector('input[type=checkbox]')).toBeNull()
    const input = filterInput(panel)
    expect(document.activeElement).toBe(input)

    typeInto(input, 'Active')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(bodyRows()).toBe(2)
    expect(target.querySelector('[data-filter-badge]')).not.toBeNull()
    expect(panel.querySelector('button[aria-label="Remove Active"]')).not.toBeNull()

    typeInto(input, 'Draft')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(bodyRows()).toBe(3)

    ;(panel.querySelector('button[aria-label="Clear Status"]') as HTMLButtonElement).click()
    flushSync()
    expect(bodyRows()).toBe(3)
    expect(panel.querySelector('button[aria-label="Remove Active"]')).toBeNull()
  })

  it('emits a string array for a multi-value filter and clears it with an empty array', () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      { key: 'status', header: 'Status', filterable: true, filterMultiple: true },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Status')
    const input = filterInput(panel)
    typeInto(input, 'Draft')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('status', ['Draft'])
    expect(bodyRows()).toBe(3)

    onFilter.mockClear()
    ;(panel.querySelector('button[aria-label="Clear Status"]') as HTMLButtonElement).click()
    flushSync()
    expect(onFilter).toHaveBeenCalledWith('status', [])
  })

  it('filters by a numeric range panel and clears it to an empty object', async () => {
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterRange: true,
        filterNumber: row => row.amount,
        filterMin: 0,
        filterMax: 500,
        filterStep: 10,
      },
    ]
    mountTable({ columns })
    const panel = openPanel('Amount')
    await tick()
    flushSync()
    expect(panel.querySelectorAll('[role="slider"]')).toHaveLength(2)
    expect(panel.querySelector('button[aria-label="Clear Amount"]')).toBeNull()

    const minInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Min"]')!
    const maxInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Max"]')!
    expect(document.activeElement).toBe(minInput)
    typeInto(minInput, '200')
    expect(bodyRows()).toBe(1)
    expect(target.querySelector('[data-filter-badge]')).not.toBeNull()
    expect(panel.querySelector('button[aria-label="Clear Amount"]')).not.toBeNull()

    typeInto(minInput, '')
    expect(bodyRows()).toBe(3)
    typeInto(maxInput, '150')
    expect(bodyRows()).toBe(1)

    const clear = panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Amount"]')!
    expect(clear).not.toBeNull()
    clear.click()
    flushSync()
    expect(bodyRows()).toBe(3)
    expect(target.querySelector('[data-filter-badge]')).toBeNull()
    expect(panel.querySelector('button[aria-label="Clear Amount"]')).toBeNull()
    await tick()
    flushSync()
    expect(document.activeElement).toBe(minInput)
  })

  it('refits an unbounded range panel around its typed bounds', async () => {
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterRange: true,
        filterNumber: row => row.amount,
      },
    ]
    mountTable({ columns })
    const panel = openPanel('Amount')
    const minInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Min"]')!
    const maxInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Max"]')!
    typeInto(minInput, '200')
    typeInto(maxInput, '300')
    const lower = panel.querySelector<HTMLElement>('[aria-label="Filter Amount Min slider"]')!
    const upper = panel.querySelector<HTMLElement>('[aria-label="Filter Amount Max slider"]')!
    expect(lower.getAttribute('aria-valuenow')).toBe('200')
    expect(upper.getAttribute('aria-valuenow')).toBe('300')
    expect(lower.getAttribute('aria-valuemin')).toBe('150')
    expect(upper.getAttribute('aria-valuemax')).toBe('350')
    expect(lower.getAttribute('style')).toContain('left: 25%')
    expect(upper.getAttribute('style')).toContain('left: 75%')
  })

  it('filters by a date range panel and clears it to an empty object', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({ columns })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label="From"]')!
    const toInput = panel.querySelector<HTMLInputElement>('input[aria-label="To"]')!
    expect(fromInput).not.toBeNull()
    expect(toInput).not.toBeNull()
    expect(document.activeElement).toBe(fromInput)
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).toBeNull()

    typeInto(fromInput, '2026-02-01')
    await commitField(fromInput)
    expect(bodyRows()).toBe(2)
    expect(target.querySelector('[data-filter-badge]')).not.toBeNull()
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).not.toBeNull()

    typeInto(toInput, '2026-02-28')
    await commitField(toInput)
    expect(bodyRows()).toBe(1)

    const clear = panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Updated"]')!
    expect(clear).not.toBeNull()
    clear.click()
    flushSync()
    expect(bodyRows()).toBe(3)
    expect(target.querySelector('[data-filter-badge]')).toBeNull()
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).toBeNull()
    await tick()
    flushSync()
    expect(document.activeElement).toBe(fromInput)
  })

  it('filters by a date-time range panel and clears it to an empty object', async () => {
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'created',
        header: 'Created',
        filterable: true,
        filterDateTimeRange: true,
      },
    ]
    mountTable({ columns })
    const panel = openPanel('Created')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label="From"]')!
    const toInput = panel.querySelector<HTMLInputElement>('input[aria-label="To"]')!
    expect(fromInput).not.toBeNull()
    expect(toInput).not.toBeNull()
    expect(document.activeElement).toBe(fromInput)
    expect(panel.querySelector('button[aria-label="Clear Created"]')).toBeNull()

    // Date-time fields display with a space and commit the ISO `T` value.
    typeInto(fromInput, '2026-02-01 00:00:00')
    await commitField(fromInput)
    expect(bodyRows()).toBe(2)
    expect(target.querySelector('[data-filter-badge]')).not.toBeNull()
    expect(panel.querySelector('button[aria-label="Clear Created"]')).not.toBeNull()

    typeInto(toInput, '2026-02-28 23:59:59')
    await commitField(toInput)
    expect(bodyRows()).toBe(1)

    // The time of day counts: a minute past the row's instant excludes it.
    typeInto(fromInput, '2026-02-15 14:46:00')
    await commitField(fromInput)
    expect(target.querySelector('tbody')?.textContent).toContain('No rows')

    typeInto(fromInput, '2026-02-15 14:45:00')
    await commitField(fromInput)
    expect(bodyRows()).toBe(1)
    expect(target.querySelector('tbody')?.textContent).not.toContain('No rows')

    const clear = panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Created"]')!
    clear.click()
    flushSync()
    expect(bodyRows()).toBe(3)
    expect(target.querySelector('[data-filter-badge]')).toBeNull()
    await tick()
    flushSync()
    expect(document.activeElement).toBe(fromInput)
  })

  it('emits range objects through onFilter and clears them to {}', () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterRange: true,
        filterNumber: row => row.amount,
        filterMin: 0,
        filterMax: 500,
      },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Amount')
    const maxInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Max"]')!
    typeInto(maxInput, '200')
    expect(onFilter).toHaveBeenLastCalledWith('amount', { max: 200 })
    expect(Object.keys(onFilter.mock.lastCall![1] as object)).toEqual(['max'])
    expect(bodyRows()).toBe(3)

    panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Amount"]')!.click()
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('amount', {})
  })

  it('omits unset ends from numeric range emissions', () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterRange: true,
        filterNumber: row => row.amount,
      },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Amount')
    const minInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Min"]')!
    const maxInput = panel.querySelector<HTMLInputElement>('input[aria-label="Filter Amount Max"]')!
    typeInto(minInput, '100')
    expect(onFilter).toHaveBeenLastCalledWith('amount', { min: 100 })
    expect(Object.keys(onFilter.mock.lastCall![1] as object)).toEqual(['min'])

    typeInto(maxInput, '200')
    expect(onFilter).toHaveBeenLastCalledWith('amount', { min: 100, max: 200 })

    onFilter.mockClear()
    typeInto(minInput, '')
    expect(onFilter).toHaveBeenLastCalledWith('amount', { max: 200 })
    expect(Object.keys(onFilter.mock.lastCall![1] as object)).toEqual(['max'])

    onFilter.mockClear()
    typeInto(maxInput, '')
    expect(onFilter).toHaveBeenLastCalledWith('amount', {})
    expect(Object.keys(onFilter.mock.lastCall![1] as object)).toEqual([])
  })

  it('resolves filter-mode precedence through the shared column mode', async () => {
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterMultiple: true,
        filterRange: true,
        filterNumber: row => row.amount,
      },
    ]
    mountTable({ columns })
    const panel = openPanel('Amount')
    await tick()
    flushSync()
    expect(panel.querySelector('input[aria-label="Filter Amount Min"]')).not.toBeNull()
    expect(panel.querySelector('input[role="combobox"]')).toBeNull()
  })

  it('dismisses the filter panel when focus tabs out of its portalled panel', async () => {
    mountTable()
    const panel = openPanel('Name')
    await tick()
    flushSync()
    const input = filterInput(panel)
    input.focus()
    flushSync()
    expect(document.activeElement).toBe(input)
    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(panel.isConnected).toBe(false)
    } finally {
      outside.remove()
    }
  })

  it('closes an open filter panel when the browser resizes', async () => {
    mountTable()
    const panel = openPanel('Name')
    await tick()
    flushSync()
    expect(panel.isConnected).toBe(true)
    expect(trigger('Name').getAttribute('aria-expanded')).toBe('true')

    window.dispatchEvent(new Event('resize'))
    flushSync()
    expect(panel.isConnected).toBe(false)
    expect(trigger('Name').getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps the filter panel open while a pointer clicks non-focusable space inside it', async () => {
    mountTable()
    const panel = openPanel('Name')
    await tick()
    flushSync()
    const input = filterInput(panel)
    input.focus()
    flushSync()
    panel.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    input.blur()
    await Promise.resolve()
    flushSync()
    expect(panel.isConnected).toBe(true)
    panel.dispatchEvent(new Event('pointerup', { bubbles: true }))
    // The shared overlay pointer latch clears on the next task after pointerup.
    await new Promise(resolve => setTimeout(resolve, 0))
    flushSync()
    input.focus()
    flushSync()

    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      flushSync()
      await Promise.resolve()
      flushSync()
      expect(panel.isConnected).toBe(false)
    } finally {
      outside.remove()
    }
  })

  it('dismisses the filter panel when focus tabs out of a nested portalled date calendar', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({ columns })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label^="From"]')!
    const calendarButton = panel.querySelector<HTMLButtonElement>('button[aria-label^="From:"]')!
    fromInput.focus()
    calendarButton.click()
    await tick()
    await tick()
    flushSync()
    const dialog = document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')!
    expect(dialog).not.toBeNull()
    const day = dialog.querySelector<HTMLButtonElement>('[role="gridcell"] button[tabindex="0"]')!
    day.focus()
    flushSync()
    expect(document.activeElement).toBe(day)

    const outside = document.createElement('button')
    document.body.append(outside)
    try {
      outside.focus()
      flushSync()
      await Promise.resolve()
      await tick()
      flushSync()
      expect(document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')).toBeNull()
      expect(panel.isConnected).toBe(false)
    } finally {
      outside.remove()
    }
  })

  it('uses the clearable DateRange control for date-range filters', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({ columns })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label^="From"]')!
    const rangeRoot = panel.querySelector<HTMLElement>('div.w-fit.max-w-full.min-w-0')!
    expect(rangeRoot).not.toBeNull()
    const rootStyle = rangeRoot.getAttribute('style')
    expect(rootStyle).toContain('--clear-box')
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).toBeNull()

    typeInto(fromInput, '2026-02-01')
    await commitField(fromInput)
    const clearButton = panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Updated"]')!
    expect(clearButton).not.toBeNull()

    clearButton.click()
    flushSync()
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).toBeNull()
    expect(rangeRoot.getAttribute('style')).toBe(rootStyle)
  })

  it('closes only the calendar on Escape after it opens from the keyboard', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({
      columns,
      filters: { updated: { from: '2026-02-01', to: '2026-02-28' } },
    })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label^="From"]')!
    const calendarButton = panel.querySelector<HTMLButtonElement>('button[aria-label^="From:"]')!
    expect(calendarButton).not.toBeNull()
    // Move focus off the aria-haspopup input to the calendar affordance first,
    // so ownership cannot come from a focusout attribute inference.
    fromInput.focus()
    calendarButton.focus()
    calendarButton.click()
    await tick()
    await tick()
    flushSync()
    expect(document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')).not.toBeNull()
    ;(document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    flushSync()
    expect(document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')).toBeNull()
    expect(panel.isConnected).toBe(true)

    // A pointer interaction on a calendar day also dismisses only the dialog.
    calendarButton.focus()
    calendarButton.click()
    await tick()
    await tick()
    flushSync()
    const dialog = document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')!
    const day = dialog.querySelector<HTMLButtonElement>('[role="gridcell"] button')!
    expect(day).not.toBeNull()
    day.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    day.click()
    await tick()
    flushSync()
    expect(document.body.querySelector('[role="dialog"][aria-label="Choose a date"]')).toBeNull()
    expect(panel.isConnected).toBe(true)
  })

  it('closes an open suggestion list on Escape before the filter panel', async () => {
    mountTable()
    const panel = openPanel('Name')
    await tick()
    flushSync()
    const input = filterInput(panel)
    typeInto(input, 'a')
    expect(document.body.querySelector('[role="listbox"]')).not.toBeNull()

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(document.body.querySelector('[role="listbox"]')).toBeNull()
    expect(panel.isConnected).toBe(true)
    expect(input.value).toBe('a')

    // The next Escape reaches the filter panel and restores trigger focus.
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(panel.isConnected).toBe(false)
    expect(document.activeElement).toBe(trigger('Name'))
  })

  it('closes TagInput suggestions on Escape without dismissing the filter panel', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'status', header: 'Status', filterable: true, filterMultiple: true },
    ]
    mountTable({ columns })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    const input = filterInput(panel)
    typeInto(input, 'A')
    expect(document.body.querySelector('[role="listbox"]')).not.toBeNull()

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    flushSync()
    expect(document.body.querySelector('[role="listbox"]')).toBeNull()
    expect(panel.isConnected).toBe(true)
    expect(input.value).toBe('A')
  })
})

describe('DataTable filter emission and option normalization', () => {
  it('emits date-range objects through onFilter and coalesces a swap into one call', async () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label="From"]')!
    const toInput = panel.querySelector<HTMLInputElement>('input[aria-label="To"]')!

    typeInto(fromInput, '2026-02-01')
    await commitField(fromInput)
    expect(onFilter).toHaveBeenCalledTimes(1)
    expect(onFilter).toHaveBeenLastCalledWith('updated', { from: '2026-02-01' })

    typeInto(toInput, '2026-02-28')
    await commitField(toInput)
    expect(onFilter).toHaveBeenLastCalledWith('updated', { from: '2026-02-01', to: '2026-02-28' })

    onFilter.mockClear()
    // Editing the earlier side past the later one swaps the pair; the two
    // callbacks coalesce into one final emission.
    typeInto(fromInput, '2026-03-10')
    await commitField(fromInput)
    expect(onFilter).toHaveBeenCalledTimes(1)
    expect(onFilter).toHaveBeenLastCalledWith('updated', {
      from: '2026-02-28',
      to: '2026-03-10',
    })

    onFilter.mockClear()
    panel.querySelector<HTMLButtonElement>('button[aria-label="Clear Updated"]')!.click()
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('updated', {})
  })

  it('syncs external date-range filter changes into the open panel drafts', async () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({
      columns,
      filters: { updated: { from: '2026-02-01', to: '2026-02-28' } },
    })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label^="From"]')!
    const toInput = panel.querySelector<HTMLInputElement>('input[aria-label^="To"]')!
    expect(fromInput.value).toBe('2026-02-01')
    expect(toInput.value).toBe('2026-02-28')

    // Toolbar clear updates the filter outside the ColumnFilter; its date
    // drafts follow the new prop value while the panel stays open.
    ;(target.querySelector('button[aria-label="Clear filters"]') as HTMLButtonElement).click()
    await tick()
    flushSync()
    expect(fromInput.value).toBe('')
    expect(toInput.value).toBe('')
    expect(panel.querySelector('button[aria-label="Clear Updated"]')).toBeNull()
  })

  it('clears mixed-mode filters with each mode default', () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      { key: 'name', header: 'Name', filterable: true },
      { key: 'status', header: 'Status', filterable: true, filterMultiple: true },
      {
        key: 'amount',
        header: 'Amount',
        filterable: true,
        filterRange: true,
        filterNumber: row => row.amount,
      },
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
      { key: 'created', header: 'Created', filterable: true, filterDateTimeRange: true },
    ]
    mountTable({
      columns,
      onFilter,
      filters: {
        name: 'alpha',
        status: ['Active'],
        amount: { min: 10 },
        updated: { from: '2026-01-01' },
        created: { from: '2026-01-10T08:30:00' },
      },
    })
    ;(target.querySelector('button[aria-label="Clear filters"]') as HTMLButtonElement).click()
    flushSync()
    expect(onFilter).toHaveBeenCalledTimes(5)
    expect(onFilter).toHaveBeenCalledWith('name', '')
    expect(onFilter).toHaveBeenCalledWith('status', [])
    expect(onFilter).toHaveBeenCalledWith('amount', {})
    expect(onFilter).toHaveBeenCalledWith('updated', {})
    expect(onFilter).toHaveBeenCalledWith('created', {})
  })

  it('displays option labels while matching rows by canonical value in single mode', async () => {
    const rows: Row[] = [
      { ...ROWS[0]!, status: 'us' },
      { ...ROWS[1]!, status: 'ca' },
    ]
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'status',
        header: 'Status',
        filterable: true,
        filterOptions: [
          { value: 'us', label: 'United States' },
          { value: 'ca', label: 'Canada' },
        ],
      },
    ]
    mountTable({ rows, columns })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    const input = filterInput(panel)
    typeInto(input, 'United States')
    expect(bodyRows()).toBe(1)
    expect(input.value).toBe('United States')
  })

  it('keeps typed free text while a canonical-value prefix matches an option label', async () => {
    const rows: Row[] = [
      { ...ROWS[0]!, status: 'united' },
      { ...ROWS[1]!, status: 'ca' },
    ]
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'status',
        header: 'Status',
        filterable: true,
        filterOptions: [
          { value: 'united', label: 'United States' },
          { value: 'ca', label: 'Canada' },
        ],
      },
    ]
    mountTable({ rows, columns })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    const input = filterInput(panel)
    typeInto(input, 'unit')
    expect(input.value).toBe('unit')
    expect(bodyRows()).toBe(1)

    typeInto(input, 'united')
    expect(input.value).toBe('united')
    expect(bodyRows()).toBe(1)

    // Blur resolves the display label without changing the canonical filter.
    await commitField(input)
    expect(input.value).toBe('United States')
    expect(bodyRows()).toBe(1)
  })

  it('displays option labels while matching rows by canonical value in multiple mode', async () => {
    const rows: Row[] = [
      { ...ROWS[0]!, status: 'us' },
      { ...ROWS[1]!, status: 'ca' },
    ]
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'status',
        header: 'Status',
        filterable: true,
        filterMultiple: true,
        filterOptions: [
          { value: 'us', label: 'United States' },
          { value: 'ca', label: 'Canada' },
        ],
      },
    ]
    mountTable({ rows, columns })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    const input = filterInput(panel)
    typeInto(input, 'Canada')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(bodyRows()).toBe(1)
    expect(panel.querySelector('button[aria-label="Remove Canada"]')).not.toBeNull()
    expect(panel.querySelector('button[aria-label="Remove ca"]')).toBeNull()
  })

  it('swaps an earlier to-side date into the pair and coalesces the emission', async () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      { key: 'updated', header: 'Updated', filterable: true, filterDateRange: true },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Updated')
    await tick()
    flushSync()
    const fromInput = panel.querySelector<HTMLInputElement>('input[aria-label="From"]')!
    const toInput = panel.querySelector<HTMLInputElement>('input[aria-label="To"]')!

    typeInto(fromInput, '2026-02-01')
    await commitField(fromInput)
    typeInto(toInput, '2026-02-28')
    await commitField(toInput)
    onFilter.mockClear()

    typeInto(toInput, '2026-01-15')
    await commitField(toInput)
    expect(onFilter).toHaveBeenCalledTimes(1)
    expect(onFilter).toHaveBeenLastCalledWith('updated', {
      from: '2026-01-15',
      to: '2026-02-01',
    })
  })

  it('resolves lowercase labels and raw canonical values for multi-value options without duplicates', async () => {
    const onFilter = vi.fn()
    const columns: DataTableColumn<Row>[] = [
      {
        key: 'status',
        header: 'Status',
        filterable: true,
        filterMultiple: true,
        filterOptions: [
          { value: 'us', label: 'united states' },
          { value: 'CA', label: 'canada' },
        ],
      },
    ]
    mountTable({ columns, onFilter })
    const panel = openPanel('Status')
    await tick()
    flushSync()
    const input = filterInput(panel)

    typeInto(input, 'united states')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('status', ['us'])
    expect(panel.querySelectorAll('button[aria-label="Remove united states"]')).toHaveLength(1)

    // Re-entering the raw canonical value must resolve to the same option and
    // dedupe rather than adding a second chip.
    typeInto(input, 'us')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('status', ['us'])
    expect(panel.querySelectorAll('button[aria-label="Remove united states"]')).toHaveLength(1)

    typeInto(input, 'CANADA')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()
    expect(onFilter).toHaveBeenLastCalledWith('status', ['us', 'CA'])
    expect(panel.querySelectorAll('button[aria-label="Remove canada"]')).toHaveLength(1)
  })
})

describe('DataTable remote paging affordances', () => {
  it('marks the shell busy over loaded rows without dropping them', () => {
    mountTable({ loading: true })
    const root = target.firstElementChild as HTMLElement
    expect(root.getAttribute('aria-busy')).toBe('true')
    expect(bodyRows()).toBe(3)
    expect(target.querySelector('[role=status]')?.textContent).toBe('Loading rows')
  })

  it('is not busy while idle', () => {
    mountTable()
    const root = target.firstElementChild as HTMLElement
    expect(root.hasAttribute('aria-busy')).toBe(false)
    expect(target.querySelector('[role=status]')).toBeNull()
  })

  it('clamps an out-of-range page once when the total shrinks', () => {
    const onPageChange = vi.fn()
    mountTable({ pagination: { total: 3, pageSize: 10, currentPage: 5, onPageChange } })
    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('leaves a valid page alone', () => {
    const onPageChange = vi.fn()
    mountTable({ pagination: { total: 30, pageSize: 10, currentPage: 2, onPageChange } })
    expect(onPageChange).not.toHaveBeenCalled()
  })
})

describe('DataTable sticky pagination', () => {
  // Visual sticky position and spacing live in the browser data-table spec;
  // this asserts the layout flag and DOM ownership unit-testably.
  it('marks the footer layout and keeps its pager outside the table scrollport', () => {
    const pagination = { total: 30, pageSize: 10, currentPage: 1, onPageChange: vi.fn() }

    mountTable({ pagination })
    const defaultRoot = target.firstElementChild as HTMLElement
    const defaultBand = target.querySelector('[data-table-pagination]') as HTMLElement
    expect(defaultBand.getAttribute('data-table-pagination')).toBe('flow')
    expect(defaultBand.closest('[data-table-scroll]')).toBeNull()
    expect(defaultBand.parentElement).toBe(defaultRoot)
    expect(defaultBand.querySelector('nav')).not.toBeNull()

    mountTable({ pagination, layout: 'sticky' })
    const stickyRoot = target.firstElementChild as HTMLElement
    const stickyBand = target.querySelector('[data-table-pagination]') as HTMLElement
    expect(stickyBand.getAttribute('data-table-pagination')).toBe('sticky')
    expect(stickyBand.closest('[data-table-scroll]')).toBeNull()
    expect(stickyBand.parentElement).toBe(stickyRoot)
    expect(stickyBand.querySelector('nav')).not.toBeNull()
  })

  it('renders the table inside one scrollport and keeps the footer outside it', () => {
    const pagination = { total: 30, pageSize: 10, currentPage: 1, onPageChange: vi.fn() }
    for (const layout of ['flow', 'sticky'] as const) {
      mountTable({ pagination, layout })
      const scroll = target.querySelector('[data-table-scroll]') as HTMLElement
      expect(scroll.querySelector('table')).not.toBeNull()
      const band = target.querySelector('[data-table-pagination]') as HTMLElement
      expect(band.closest('[data-table-scroll]')).toBeNull()
      expect(band.querySelector('nav')).not.toBeNull()
    }
  })

  it('leaves the fill footer backgroundless while sticky keeps its backdrop', () => {
    const pagination = { total: 30, pageSize: 10, currentPage: 1, onPageChange: vi.fn() }
    mountTable({ pagination, layout: 'fill' })
    const fillBand = target.querySelector('[data-table-pagination]') as HTMLElement
    expect(fillBand.classList.contains('bg-slate-950')).toBe(false)

    mountTable({ pagination, layout: 'sticky' })
    const stickyBand = target.querySelector('[data-table-pagination]') as HTMLElement
    expect(stickyBand.classList.contains('bg-slate-950')).toBe(true)
  })
})

describe('DataTable split-header accessibility and alignment', () => {
  it('keeps fill as one auto-layout table on the data variant so column widths match flow and sticky', () => {
    mountTable({ layout: 'fill' })
    const tables = target.querySelectorAll('table')
    expect(tables).toHaveLength(1)
    expect(tables[0]?.getAttribute('style') ?? '').not.toContain('table-layout:fixed')
    expect(target.querySelector('[data-table-header]')).toBeNull()
  })

  it('associates body cells with header cells across the split docs tables, including selection', () => {
    mountTable({ layout: 'fill', variant: 'docs', selectable: true })
    const tables = target.querySelectorAll('table')
    expect(tables).toHaveLength(2)
    const headerTable = tables[0]!
    const bodyTable = tables[1]!
    const headerIds = Array.from(headerTable.querySelectorAll('thead th')).map(th => th.id)
    expect(headerIds).toHaveLength(3)
    expect(headerIds.every(id => id.length > 0)).toBe(true)
    expect(new Set(headerIds).size).toBe(headerIds.length)
    expect(headerTable.querySelectorAll('thead th[scope="col"]')).toHaveLength(3)

    const bodyCells = Array.from(bodyTable.querySelectorAll('tbody tr:first-child td'))
    expect(bodyCells).toHaveLength(3)
    expect(bodyCells.map(cell => cell.getAttribute('headers'))).toEqual(headerIds)
    expect(bodyCells[0]?.querySelector('input[type="checkbox"]')).not.toBeNull()
  })

  it('aligns both split tables through the same column template', () => {
    const columns: DataTableColumn<Row>[] = [
      { key: 'name', header: 'Name', width: 120 },
      { key: 'status', header: 'Status', width: '40%' },
    ]
    mountTable({ layout: 'fill', variant: 'docs', selectable: true, columns })
    const tables = Array.from(target.querySelectorAll('table')) as HTMLTableElement[]
    expect(tables).toHaveLength(2)
    const colStyles = (table: HTMLTableElement) =>
      Array.from(table.querySelectorAll('col')).map(col => col.getAttribute('style'))
    expect(colStyles(tables[0]!)).toHaveLength(3)
    expect(colStyles(tables[0]!)).toEqual(colStyles(tables[1]!))

    const headerIds = Array.from(tables[0]!.querySelectorAll('thead th')).map(th => th.id)
    const bodyCells = Array.from(tables[1]!.querySelectorAll('tbody tr:first-child td'))
    expect(bodyCells.map(cell => cell.getAttribute('headers'))).toEqual(headerIds)
  })

  it('sizes the header scrollport to the body client width for right-pinned cells and mirrors scroll padding', () => {
    class TestResizeObserver {
      static instances: TestResizeObserver[] = []
      private callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
        TestResizeObserver.instances.push(this)
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      trigger(): void {
        this.callback([], this as unknown as ResizeObserver)
      }
    }
    vi.stubGlobal('ResizeObserver', TestResizeObserver)
    const columns: DataTableColumn<Row>[] = [
      { key: 'name', header: 'Name' },
      { key: 'status', header: 'Status', sticky: 'right' },
    ]
    mountTable({ layout: 'fill', variant: 'docs', columns })

    const bodyScroll = target.querySelector('[data-table-scroll]') as HTMLElement
    const header = target.querySelector('[data-table-header]') as HTMLElement
    const headerRight = target.querySelector('thead th[data-col-index="1"]') as HTMLElement
    const bodyRight = target.querySelector('tbody tr td:last-child') as HTMLElement
    // Sticky geometry gives both sides the same right offset.
    expect(headerRight.style.right).toBe('0px')
    expect(bodyRight.style.right).toBe('0px')
    // The header wrapper receives the pinned-run scroll padding too.
    expect(header.style.getPropertyValue('scroll-padding-right')).toBe('60px')
    expect(bodyScroll.style.getPropertyValue('scroll-padding-right')).toBe('60px')

    // Simulate a 20px vertical scrollbar over the 320px body scrollport.
    Object.defineProperty(bodyScroll, 'clientWidth', { configurable: true, value: 300 })
    Object.defineProperty(bodyScroll, 'offsetWidth', { configurable: true, value: 320 })
    for (const observer of TestResizeObserver.instances) observer.trigger()
    flushSync()
    expect(header.style.width).toBe('300px')
    expect(header.style.paddingRight).toBe('')
    expect(header.style.getPropertyValue('scroll-padding-right')).toBe('60px')
  })
})

describe('DataTable column resize handles', () => {
  it('exposes column splitters as ARIA separators with value bounds', () => {
    mountTable({
      resizable: true,
      columns: [
        { key: 'name', header: 'Name', width: 200 },
        { key: 'status', header: 'Status', width: 100 },
      ],
    })
    const handles = Array.from(target.querySelectorAll('[role="separator"]')) as HTMLElement[]
    expect(handles).toHaveLength(2)
    expect(handles[0]?.getAttribute('aria-orientation')).toBe('vertical')
    expect(handles[0]?.getAttribute('aria-label')).toBe('Resize Name')
    expect(handles[0]?.getAttribute('aria-valuenow')).toBe('200')
    expect(handles[0]?.getAttribute('aria-valuemin')).toBe('60')
    expect(handles[0]?.getAttribute('aria-valuemax')).toBe('240')
    expect(handles[0]?.getAttribute('tabindex')).toBe('0')
    expect(handles[1]?.getAttribute('aria-label')).toBe('Resize Status')
    expect(handles[1]?.getAttribute('aria-valuenow')).toBe('100')
    expect(handles[1]?.hasAttribute('aria-valuemax')).toBe(false)
  })
})

describe('DataTable selection export', () => {
  it('revokes the object URL after the download click has been handled', async () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:selection'),
      revokeObjectURL: revoke,
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    mountTable({
      selectable: true,
      selectedIds: new Set(['1']),
      selectionActions: { fileName: 'rows.json' },
    })
    const button = target.querySelector('button[aria-label="Export selected"]') as HTMLButtonElement
    button.click()
    expect(click).toHaveBeenCalledTimes(1)
    expect(revoke).not.toHaveBeenCalled()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(revoke).toHaveBeenCalledWith('blob:selection')
  })
})

describe('DataTable managed pagination footer', () => {
  it('keeps the footer visible for pageSize All while rows exist and returns to numeric sizes', () => {
    const rows = ROWS.map(row => ({ ...row }))
    const model = createTableModel<Row>({
      rows: () => rows,
      rowId: row => String(row.id),
      columns: () => COLUMNS,
      pageSize: 2,
    })
    mountTable({ model })
    expect(bodyRows()).toBe(2)
    expect(target.querySelector('[data-table-pagination]')).not.toBeNull()

    model.setPageSize('all')
    flushSync()
    expect(bodyRows()).toBe(3)
    expect(target.querySelector('[data-table-pagination]')).not.toBeNull()

    model.setPageSize(2)
    flushSync()
    expect(bodyRows()).toBe(2)
    expect(target.querySelector('[data-table-pagination]')).not.toBeNull()
  })
})

describe('DataTable positional row ids', () => {
  it('keeps selection stable on pre-filter row positions under local filtering', () => {
    const onToggleSelection = vi.fn()
    mountTable({
      rowId: undefined,
      selectable: true,
      selectedIds: new Set(['1']),
      onToggleSelection,
    })
    const rowCheckboxes = () =>
      Array.from(
        target.querySelectorAll('tbody tr td:first-child input[type="checkbox"]'),
      ) as HTMLInputElement[]
    expect(rowCheckboxes().map(box => box.checked)).toEqual([false, true, false])

    typeInto(filterInput(openPanel('Status')), 'Active')
    expect(bodyRows()).toBe(2)
    // Filtering keeps the fallback ids anchored to the original rows, so the
    // selected beta row no longer matches the visible gamma row.
    expect(rowCheckboxes().map(box => box.checked)).toEqual([false, false])

    ;(target.querySelector('button[aria-label="Clear filters"]') as HTMLButtonElement).click()
    flushSync()
    expect(rowCheckboxes().map(box => box.checked)).toEqual([false, true, false])

    const openStatusPanel = document.body.querySelector(
      '[role=group][aria-label="Filter Status"]',
    ) as HTMLElement | null
    typeInto(filterInput(openStatusPanel ?? openPanel('Status')), 'Active')
    rowCheckboxes()[1]!.click()
    flushSync()
    expect(onToggleSelection).toHaveBeenLastCalledWith('2', true)
  })
})
