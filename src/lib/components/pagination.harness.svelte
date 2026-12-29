<script lang="ts">
  import { untrack } from 'svelte'
  import Pagination from './Pagination.svelte'
  import type { PageSizeValue } from './pagination-options'

  let {
    total = 100,
    initialPageSize = 10,
    initialCurrentPage = 3,
  }: {
    total?: number
    initialPageSize?: PageSizeValue
    initialCurrentPage?: number
  } = $props()

  let pageSize = $state<PageSizeValue>(untrack(() => initialPageSize))
  let currentPage = $state(untrack(() => initialCurrentPage))

  function handlePageSizeChange(size: PageSizeValue) {
    pageSize = size
    currentPage = 1
  }

  export function getState() {
    return { pageSize, currentPage }
  }

  export function setPageSize(size: PageSizeValue) {
    handlePageSizeChange(size)
  }

  export function setCurrentPage(page: number) {
    currentPage = page
  }
</script>

<Pagination
  {total}
  {pageSize}
  {currentPage}
  onPageChange={page => (currentPage = page)}
  onPageSizeChange={handlePageSizeChange} />
