// Sticky-column geometry for DataTable: a pinned column's `left`/`right` must
// be a pixel offset, so resolve each pinned column's cumulative offset from the
// rendered header cells (fluid percentage or managed pixel widths) and
// re-measure when the scrollport or a pinned cell resizes. The component keeps
// the DOM refs and applies the returned offsets.
export type TableStickySide = 'left' | 'right'

export interface TableStickyColumnsOptions {
  // One entry per data column, in column order; `undefined` leaves it unpinned.
  getSides: () => (TableStickySide | undefined)[]
  getContainer: () => HTMLElement | null
  // Whether the fixed selection column renders, and its header when it pins
  // with the left run.
  getSelectable: () => boolean
  getSelectHeader: () => HTMLElement | null
  getHeaderCells: () => (HTMLElement | null)[]
  // Width fallbacks for a header that has not rendered yet: the managed pixel
  // width, then the table's minimum column floor.
  getManagedWidth: (index: number) => number | undefined
  getMinColumnWidth: () => number
  getSelectColumnWidth: () => number
}

export interface TableStickyColumns {
  // Inline style for a pinned cell's measured offset; empty until measured.
  cellStyle(index: number): string
  // Inline style for the scrollport, so focus scrolling lands clear of the
  // pinned runs instead of under them.
  readonly scrollPadding: string
}

export function createTableStickyColumns(options: TableStickyColumnsOptions): TableStickyColumns {
  // Cumulative offsets per data-column index, plus each pinned run's total
  // width for the scrollport's scroll padding.
  let geometry = $state({
    left: [] as (number | undefined)[],
    right: [] as (number | undefined)[],
    leftInset: 0,
    rightInset: 0,
  })

  const scrollPadding = $derived(
    geometry.leftInset || geometry.rightInset
      ? `scroll-padding-left:${geometry.leftInset}px; scroll-padding-right:${geometry.rightInset}px`
      : '',
  )

  $effect(() => {
    const sides = options.getSides()
    const container = options.getContainer()
    const cells = options.getHeaderCells()
    // Read the managed widths in the effect body (not only inside the observer
    // callback), so a width change always re-measures even when no pinned cell
    // itself resized.
    const managedWidths = sides.map((_, index) => options.getManagedWidth(index))
    const selectEl =
      options.getSelectable() && sides.includes('left') ? options.getSelectHeader() : null
    const pinnedCells = cells.filter((_, index) => sides[index] !== undefined)
    if (!container || !sides.some(side => side !== undefined)) {
      geometry = { left: [], right: [], leftInset: 0, rightInset: 0 }
      return
    }
    let lastSignature = ''
    const measure = () => {
      const widths = sides.map(
        (_, index) =>
          cells[index]?.getBoundingClientRect().width ||
          managedWidths[index] ||
          options.getMinColumnWidth(),
      )
      const left: (number | undefined)[] = sides.map(() => undefined)
      const right: (number | undefined)[] = sides.map(() => undefined)
      let cursor = selectEl
        ? selectEl.getBoundingClientRect().width || options.getSelectColumnWidth()
        : 0
      for (let index = 0; index < sides.length; index++) {
        if (sides[index] === 'left') {
          left[index] = cursor
          cursor += widths[index]
        }
      }
      const leftInset = cursor
      cursor = 0
      for (let index = sides.length - 1; index >= 0; index--) {
        if (sides[index] === 'right') {
          right[index] = cursor
          cursor += widths[index]
        }
      }
      const rightInset = cursor
      // The insets matter on their own: resizing a single pinned column
      // changes its run's width without moving any offset.
      const signature = [
        ...sides.map((side, index) =>
          side === undefined
            ? ''
            : `${side}:${Math.round((side === 'left' ? left[index]! : right[index]!) * 100) / 100}`,
        ),
        `L${Math.round(leftInset * 100) / 100}`,
        `R${Math.round(rightInset * 100) / 100}`,
      ].join('|')
      if (signature === lastSignature) return
      lastSignature = signature
      geometry = { left, right, leftInset, rightInset }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    if (selectEl) observer.observe(selectEl)
    for (const cell of pinnedCells) {
      if (cell) observer.observe(cell)
    }
    return () => observer.disconnect()
  })

  return {
    // Before the first measurement a pinned column has no offset yet; it stays
    // in normal flow instead of stacking on top of its neighbours.
    cellStyle(index: number): string {
      const side = options.getSides()[index]
      if (!side) return ''
      const offset = (side === 'left' ? geometry.left : geometry.right)[index]
      return offset === undefined ? '' : `position: sticky; ${side}: ${offset}px`
    },
    get scrollPadding() {
      return scrollPadding
    },
  }
}
