import { applyHistoryOps, type HistoryPatch } from '../history'
import { useHistory } from '../use-history.svelte'
import { matrixEqual } from './grid-utils'

export interface HistoryState {
  canUndo: boolean
  canRedo: boolean
}

export interface GridHistoryOptions {
  // Replaces the model's rows from a history-restored committed matrix.
  write: (matrix: string[][]) => void
  limit?: number
}

const MAX_HISTORY = 100

interface MatrixState {
  matrix: string[][]
}

const cloneMatrix = (matrix: string[][]): string[][] => matrix.map(row => [...row])
const emptyMatrix = (): MatrixState => ({ matrix: [] })

// DataGrid's history adapter: manual-mode `useHistory` over the committed
// matrix. Each commit records a matrix transition; undo/redo replay the op
// patch into the adapter state and hand the resulting matrix back to the model.
// External value replacements recreate the controller to clear both stacks.
export function createGridHistory(options: GridHistoryOptions) {
  let state = emptyMatrix()
  let generation = $state(0)

  const makeController = () =>
    useHistory<MatrixState, string>({
      mode: 'manual',
      hotkeys: false,
      limit: options.limit ?? MAX_HISTORY,
      coalesceMs: 0,
      read: () => state,
      write: (patch: HistoryPatch) => {
        applyHistoryOps(state, patch.ops, patch.direction)
        options.write(state.matrix)
      },
    })

  let controller = makeController()

  return {
    get canUndo() {
      void generation
      return controller.page.canUndo
    },
    get canRedo() {
      void generation
      return controller.page.canRedo
    },
    // Records a committed matrix transition from the prior recorded matrix.
    record(matrix: string[][]): boolean {
      const next = cloneMatrix(matrix)
      if (matrixEqual(state.matrix, next)) return false
      controller.run(() => {
        state.matrix = next
      })
      return true
    },
    // Clears both stacks and rebases on a replacement controlled value.
    reset(matrix: string[][]) {
      state = { matrix: cloneMatrix(matrix) }
      controller.dispose()
      controller = makeController()
      generation += 1
    },
    undo(): boolean {
      if (!controller.page.canUndo) return false
      controller.page.undo()
      return true
    },
    redo(): boolean {
      if (!controller.page.canRedo) return false
      controller.page.redo()
      return true
    },
  }
}
