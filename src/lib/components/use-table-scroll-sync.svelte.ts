// Shared header/body scroll synchronization for tables whose header lives in a
// fixed band outside the scrollport (the header wrapper clips with
// overflow-hidden): mirror the body wrapper's horizontal scroll into the header
// and mirror a header scroll (focus, scrollIntoView, or a user scroll of the
// clipped band) back into the body so both bands stay aligned. Forward wheel
// events so scrolling still works while the pointer is over the header.
// Optionally match the header scrollport's width to the body's visible content
// width so pinned right cells share the body's right edge, or pad the header
// wrapper by the body's vertical scrollbar width so the header table keeps the
// body's visible width once columns overflow.
export interface TableScrollSyncOptions {
  getBody: () => HTMLElement | null
  getHeader: () => HTMLElement | null
  // Split headers with right-pinned cells: expose the body's visible content
  // width (clientWidth, excluding a vertical scrollbar) so the caller can size
  // the header scrollport to it. A padding gutter on the header scrollport
  // would move right-sticky cells to the outer padding edge instead.
  matchHeaderWidth?: boolean
  // DataTable/DataGrid split headers without right-pinned columns: keep the
  // header table's right edge aligned with the body's once columns overflow by
  // padding the header wrapper with the body's scrollbar width. Off by default;
  // observes the body wrapper itself, so it tracks the scrollbar appearing and
  // disappearing.
  padHeaderForScrollbar?: boolean
}

export interface TableScrollSync {
  // The body's visible content width when `matchHeaderWidth` is on, else null.
  readonly headerWidth: number | null
}

export function createTableScrollSync(options: TableScrollSyncOptions): TableScrollSync {
  const { getBody, getHeader, matchHeaderWidth = false, padHeaderForScrollbar = false } = options
  let headerWidth = $state<number | null>(null)

  $effect(() => {
    const body = getBody()
    const header = getHeader()
    if (!body || !header) return
    // The header clamps its scrollLeft to its own range; remember the value the
    // body-to-header mirror lands on so the resulting header scroll event is
    // not mistaken for a user/focus scroll and fed back into the body.
    let headerSyncingTo: number | null = null
    const onScroll = () => {
      if (header.scrollLeft === body.scrollLeft) return
      header.scrollLeft = body.scrollLeft
      headerSyncingTo = header.scrollLeft
    }
    const onHeaderScroll = () => {
      if (headerSyncingTo !== null && header.scrollLeft === headerSyncingTo) {
        headerSyncingTo = null
        return
      }
      headerSyncingTo = null
      if (body.scrollLeft !== header.scrollLeft) body.scrollLeft = header.scrollLeft
    }
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY !== 0) body.scrollTop += event.deltaY
      if (event.deltaX !== 0) body.scrollLeft += event.deltaX
    }
    body.addEventListener('scroll', onScroll, { passive: true })
    header.addEventListener('scroll', onHeaderScroll, { passive: true })
    header.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      body.removeEventListener('scroll', onScroll)
      header.removeEventListener('scroll', onHeaderScroll)
      header.removeEventListener('wheel', onWheel)
    }
  })

  if (matchHeaderWidth) {
    $effect(() => {
      const body = getBody()
      const header = getHeader()
      if (!body || !header) {
        headerWidth = null
        return
      }
      const syncWidth = () => {
        const width = body.clientWidth
        headerWidth = width > 0 ? width : null
      }
      syncWidth()
      if (typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(syncWidth)
      observer.observe(body)
      return () => observer.disconnect()
    })
  }

  if (padHeaderForScrollbar) {
    $effect(() => {
      const body = getBody()
      const header = getHeader()
      if (!body || !header) return
      if (typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(() => {
        const scrollbarWidth = body.offsetWidth - body.clientWidth
        header.style.paddingRight = scrollbarWidth > 0 ? `${scrollbarWidth}px` : ''
      })
      observer.observe(body)
      return () => observer.disconnect()
    })
  }

  return {
    get headerWidth() {
      return headerWidth
    },
  }
}
