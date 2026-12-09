import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Harness from './use-snippet-preview.harness.svelte'
import type { SnippetPreview } from './use-snippet-preview.svelte'

// Plain markup: the gate only needs the compile itself to succeed.
const SEED = '<p>seed</p>'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null
let preview: SnippetPreview

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  vi.useRealTimers()
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

function open(): SnippetPreview {
  instance = mount(Harness, {
    target,
    props: { seed: SEED, ready: (next: SnippetPreview) => (preview = next) },
  })
  flushSync()
  return preview
}

describe('SnippetPreview seed gate', () => {
  it('keeps the page demo while the draft matches the seed', async () => {
    vi.useFakeTimers()
    const preview = open()
    preview.open = true
    flushSync()

    // A draft equal to the seed is not an edit, so no compile is scheduled.
    await vi.advanceTimersByTimeAsync(1000)
    expect(preview.draft).toBe(SEED)
    expect(preview.live).toBe(false)
    expect(preview.error).toBe('')
  })

  it('compiles a diverged draft and returns to the page demo at the seed', async () => {
    const preview = open()
    preview.open = true
    flushSync()
    preview.draft = `${SEED}\n`
    flushSync()

    // An edited draft is the only thing that compiles into the live instance.
    await vi.waitFor(() => expect(preview.live).toBe(true), { timeout: 5000 })
    expect(preview.error).toBe('')

    // Returning to the seed tears the live instance down synchronously, so the
    // page demo owns the panel again without a recompile.
    preview.draft = SEED
    flushSync()
    expect(preview.live).toBe(false)
    expect(preview.error).toBe('')
  })
})
