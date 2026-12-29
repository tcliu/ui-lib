// Page-size choices shared by `Pagination`, `DataTable`, and the table model.
// `'all'` is the "show every row" choice and always sits where the caller puts
// it in `pageSizeOptions` (conventionally last).

export type PageSizeOption = number | 'all'
export type PageSizeValue = PageSizeOption

export const ALL_PAGE_SIZE_OPTION = 'all' as const
export const DEFAULT_PAGE_SIZE_OPTIONS: PageSizeOption[] = [10, 20, 50, 100, 'all']

/** Stable dropdown value/key for a page-size choice. */
export function pageSizeOptionKey(option: PageSizeValue): string {
  return option === ALL_PAGE_SIZE_OPTION ? ALL_PAGE_SIZE_OPTION : String(option)
}

/** Numeric rows per page; `'all'` resolves to the full row count. */
export function resolvePageSize(value: PageSizeValue, total: number): number {
  if (value === ALL_PAGE_SIZE_OPTION) {
    return Math.max(1, Number.isFinite(total) ? Math.trunc(total) : 0)
  }
  return Math.max(1, Number.isFinite(value) ? Math.trunc(value) : 1)
}
