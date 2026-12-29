import { describe, expect, it } from 'vitest'
import { createGridHistory } from './use-grid-history.svelte'

function setup(limit?: number) {
  const written: string[][][] = []
  const history = createGridHistory({
    write: matrix => written.push(matrix.map(row => [...row])),
    ...(limit !== undefined ? { limit } : {}),
  })
  return { history, written }
}

describe('createGridHistory', () => {
  it('records matrix transitions and replays undo/redo through the writer', () => {
    const { history, written } = setup()
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(false)

    expect(history.record([['a']])).toBe(true)
    expect(history.canUndo).toBe(true)
    expect(history.canRedo).toBe(false)
    expect(written).toEqual([])

    expect(history.undo()).toBe(true)
    expect(written.at(-1)).toEqual([])
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(true)

    expect(history.redo()).toBe(true)
    expect(written.at(-1)).toEqual([['a']])
    expect(history.canUndo).toBe(true)
    expect(history.canRedo).toBe(false)
  })

  it('returns false when there is nothing to undo or redo', () => {
    const { history, written } = setup()
    expect(history.undo()).toBe(false)
    expect(history.redo()).toBe(false)
    expect(written).toEqual([])
  })

  it('ignores a record identical to the current matrix', () => {
    const { history } = setup()
    history.record([['a']])
    expect(history.record([['a']])).toBe(false)

    // A single undo consumes the only distinct transition.
    expect(history.undo()).toBe(true)
    expect(history.canUndo).toBe(false)
  })

  it('clones recorded matrices so later mutation cannot leak in', () => {
    const { history, written } = setup()
    const matrix = [['a']]
    history.record(matrix)
    matrix[0][0] = 'mutated'

    history.undo()
    expect(written.at(-1)).toEqual([])
    history.redo()
    expect(written.at(-1)).toEqual([['a']])
  })

  it('drops the oldest transitions past the history cap', () => {
    const { history, written } = setup()
    for (let index = 1; index <= 120; index += 1) {
      history.record([[String(index)]])
    }

    let undos = 0
    while (history.undo()) undos += 1
    expect(undos).toBe(100)
    expect(written.at(-1)).toEqual([['20']])
  })

  it('clears both stacks and rebases the baseline on reset', () => {
    const { history, written } = setup()
    history.record([['a']])
    history.undo()
    expect(history.canRedo).toBe(true)

    history.reset([['x']])
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(false)

    history.record([['y']])
    expect(history.undo()).toBe(true)
    expect(written.at(-1)).toEqual([['x']])
    expect(history.canUndo).toBe(false)
  })
})
