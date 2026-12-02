import { tick } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  APP_SHELL_DEFAULT_WIDTH,
  APP_SHELL_MAX_WIDTH,
  APP_SHELL_MIN_WIDTH,
  APP_SHELL_RAIL_WIDTH,
} from '#lib/app-shell.js'
import { AppShellDrawer, type AppShellDrawerOptions } from './use-app-shell-drawer.svelte'

const STORAGE_KEY = 'ui-lib:test-pane'

function makeDrawer(overrides: Partial<AppShellDrawerOptions> = {}) {
  const state = { open: false, size: APP_SHELL_DEFAULT_WIDTH }
  const options: AppShellDrawerOptions = {
    getOpen: () => state.open,
    setOpen: open => {
      state.open = open
    },
    getSize: () => state.size,
    setSize: size => {
      state.size = size
    },
    notifyOpenChange: vi.fn(),
    notifySizeChange: vi.fn(),
    notifyDragEnd: vi.fn(),
    collapseMode: () => 'rail',
    railWidth: () => APP_SHELL_RAIL_WIDTH,
    min: () => APP_SHELL_MIN_WIDTH,
    max: () => APP_SHELL_MAX_WIDTH,
    defaultSize: () => APP_SHELL_DEFAULT_WIDTH,
    storageKey: () => STORAGE_KEY,
    floating: () => false,
    focusFallback: () => null,
    ...overrides,
  }
  return { drawer: new AppShellDrawer(options), state, options }
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('AppShellDrawer', () => {
  it('derives visibility, floating state, and effective width', () => {
    const { drawer, state } = makeDrawer()
    expect(drawer.visible).toBe(true)
    expect(drawer.floatingOpen).toBe(false)
    expect(drawer.effectiveSize).toBe(APP_SHELL_RAIL_WIDTH)
    expect(drawer.splitterMin).toBe(APP_SHELL_RAIL_WIDTH)

    state.open = true
    state.size = 320
    expect(drawer.effectiveSize).toBe(320)

    const floating = makeDrawer({ floating: () => true })
    expect(floating.drawer.visible).toBe(false)

    const hideMode = makeDrawer({ collapseMode: () => 'hide' })
    expect(hideMode.drawer.splitterMin).toBe(APP_SHELL_MIN_WIDTH)
  })

  it('restores a clamped width from storage and falls back to the default', () => {
    localStorage.setItem(STORAGE_KEY, '400')
    const { drawer, state } = makeDrawer()
    drawer.restoreSize()
    expect(state.size).toBe(400)

    localStorage.setItem(STORAGE_KEY, '9999')
    drawer.restoreSize()
    expect(state.size).toBe(APP_SHELL_MAX_WIDTH)

    const other = makeDrawer({ storageKey: () => undefined })
    other.state.size = 400
    other.drawer.restoreSize()
    expect(other.state.size).toBe(APP_SHELL_DEFAULT_WIDTH)
  })

  it('collapses a rail drag and clamps a live resize', () => {
    const { drawer, state, options } = makeDrawer()
    state.open = true
    drawer.changeSize(APP_SHELL_RAIL_WIDTH)
    expect(state.size).toBe(APP_SHELL_DEFAULT_WIDTH)
    expect(state.open).toBe(false)
    expect(options.notifySizeChange).toHaveBeenLastCalledWith(APP_SHELL_DEFAULT_WIDTH)

    state.open = true
    drawer.changeSize(9999)
    expect(state.size).toBe(APP_SHELL_MAX_WIDTH)

    drawer.changeSize(Number.NaN)
    expect(state.size).toBe(APP_SHELL_DEFAULT_WIDTH)
  })

  it('persists the current width and notifies the drag end', () => {
    const { drawer, state, options } = makeDrawer()
    state.size = 333
    drawer.save()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('333')
    expect(options.notifyDragEnd).toHaveBeenCalledOnce()
  })

  it('moves focus into a floating drawer and back to the fallback on close', async () => {
    const fallback = document.createElement('button')
    const aside = document.createElement('div')
    aside.tabIndex = 0
    document.body.append(fallback, aside)

    const { drawer } = makeDrawer({ floating: () => true, focusFallback: () => fallback })
    drawer.asideEl = aside

    drawer.setOpen(true)
    await tick()
    expect(document.activeElement).toBe(aside)

    drawer.setOpen(false)
    await tick()
    expect(document.activeElement).toBe(fallback)

    fallback.remove()
    aside.remove()
  })
})
