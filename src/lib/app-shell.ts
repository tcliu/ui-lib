// Pane geometry, content-column policy, and persistence for the shared
// AppShell layout.
//
// One responsive ruler: the shell measures its own container width and treats
// it as desktop layout at or above APP_SHELL_DESKTOP_BREAKPOINT. Every
// presentation decision in AppShell.svelte derives from that single boolean,
// so container measurement and layout can never disagree the way viewport
// media queries mixed with container observation could.
//
// Persistence is opt-in: without `storageKey` every function degrades to
// session-only defaults and never touches storage.

import type { SizeInput } from './size-scale.js'

export const APP_SHELL_MIN_WIDTH = 160
export const APP_SHELL_MAX_WIDTH = 480
export const APP_SHELL_DEFAULT_WIDTH = 288
export const APP_SHELL_RAIL_WIDTH = 64

// Content width policy for the shell's main scrollport. `full` fills the pane
// edge-to-edge; named size tokens cap and center the content column through
// `APP_SHELL_CONTENT_CLASS`, from `md` through `5xl` (3840px, 4K width).
// `APP_SHELL_CONTENT_CLASS` pairs the cap with the standard page gutter.
export const APP_SHELL_CONTENT_WIDTHS = {
  md: '48rem',
  lg: '64rem',
  xl: '80rem',
  '2xl': '96rem',
  '3xl': '120rem',
  '4xl': '160rem',
  '5xl': '240rem',
} as const

export type AppShellContentWidth = keyof typeof APP_SHELL_CONTENT_WIDTHS
export type AppShellContentLayout = 'full' | AppShellContentWidth
export const APP_SHELL_DEFAULT_CONTENT: AppShellContentLayout = '3xl'

// Shared content-column recipe for callers that cap a non-scrolling column
// inside their own scrollport: centered, capped by the shell's `content`
// policy, with the standard page gutter.
export const APP_SHELL_CONTENT_CLASS =
  'mx-auto w-full max-w-[var(--shell-content-max)] px-4 sm:px-7'

// The resolved `--shell-content-max` value published on `<main>`. `full` emits
// `none` so the content-column utilities leave the column unconstrained and
// every width policy is consumed by the same rule.
export function resolveShellContentMax(content: AppShellContentLayout): string {
  return content === 'full' ? 'none' : APP_SHELL_CONTENT_WIDTHS[content]
}

// Container width (px) at or above which `auto` presentation docks the pane
// beside the content; below it the drawer floats above the content. Matches
// the 48rem desktop breakpoint at the 16px root size, but it is compared
// against the shell's own container width so an embedded shell floats when
// *its* space is narrow, even on a wide screen.
export const APP_SHELL_DESKTOP_BREAKPOINT = 768

// The shell's own chrome rides the shared size axis: the header/footer padding
// and the gap between its content groups, plus the header's icon-to-title gap
// and the title font the caller's header renders through the published vars.
// Ratios of the size dimension, calibrated so `md` (16) reproduces the pre-size
// chrome — 12px padding, 16px band gap, 8px icon gap, an 18px title. Pane
// widths and the presentation ruler stay geometry, and the panes' own spacing
// is the caller's, never the shell's.
export const APP_SHELL_SIZE_RATIOS = { pad: 0.75, gap: 1, titleGap: 0.5, title: 1.125 }
export type AppShellRatios = typeof APP_SHELL_SIZE_RATIOS
export type AppShellRatioOverrides = Partial<AppShellRatios>

export type AppShellCollapseMode = 'hide' | 'rail'

// Drawer presentation. `auto` docks the pane inline beside the content while
// the shell container is wide enough and floats it above the content when
// narrow, so a narrow container never squeezes the pane and the page into
// each other; `docked` and `floating` pin one behavior at every width. Rail
// collapse is a docked-only affordance: below the breakpoint a rail pane
// floats as an open-or-closed overlay instead of a rail strip.
export type AppShellDrawerMode = 'auto' | 'docked' | 'floating'

// Callbacks and state the shell hands to its `header` snippet so callers can
// render their own drawer toggles. The toggle functions route through the
// drawer's setOpen (focus return + change notifications), never a raw prop
// flip, so programmatic toggles behave exactly like the former built-in ones.
export interface AppShellHeaderApi {
  open: boolean
  rightOpen: boolean
  toggleLeft: () => void
  toggleRight: () => void
  // The shell's resolved chrome step, so the header's own controls (the drawer
  // toggle's icon) ride the same size as the band's padding, gap, and title.
  size: SizeInput
}

// Nesting contract for stacked shells (e.g. a component demo rendered
// inside another shell's main column): every shell publishes whether an
// overlay is open at or above it, so a nested shell can hide its own
// floating panes while an ancestor overlay is open. The `open` state is
// preserved, so the nested panes restore when the ancestor closes.
export interface AppShellNesting {
  /** True when this shell or any shell above it has a floating pane open. */
  overlayOpenAtOrAbove: () => boolean
}

export const APP_SHELL_NESTING_KEY = Symbol('appShellNesting')

// Nesting: whether a shell hides its own floating panes. Suppression needs
// both conditions — a nested shell suppresses only while it floats and an
// ancestor overlay is open. Docked panes never suppress; a suppressed pane
// stays mounted and is only visibility-hidden, so there is no remount or
// slide-out glitch and the preserved `open` state restores it.
export function shouldSuppressFloatingPane(floating: boolean, ancestorOverlayOpen: boolean): boolean {
  return floating && ancestorOverlayOpen
}

// Nesting: the overlay state a shell publishes to the shells below it — its
// own floating panes plus anything open above — so suppression chains to any
// depth and an outer overlay always covers every inner one.
export function combineNestingOverlay(selfOverlayOpen: boolean, ancestorOverlayOpen: boolean): boolean {
  return selfOverlayOpen || ancestorOverlayOpen
}

export function resolveDrawerFloating(mode: AppShellDrawerMode, desktopLayout: boolean): boolean {
  if (mode === 'floating') {
    return true
  }
  if (mode === 'docked') {
    return false
  }
  return !desktopLayout
}

// Room a docked pane leaves beside the content, matching the wrapper's
// `max-w-[calc(100%-3rem)]` at the 16px root size.
export const APP_SHELL_PANE_GUTTER = 48

// The pane body keeps one settled width through a slide: the configured size,
// capped by the room its wrapper can occupy (a docked pane leaves the gutter
// above). Because the body never follows the wrapper's animated width, the
// slide clips the pane instead of squeezing its content.
export function resolvePaneBodyWidth(size: number, floating: boolean, containerWidth: number): number {
  const room = Math.max(0, containerWidth - (floating ? 0 : APP_SHELL_PANE_GUTTER))
  return Math.min(size, room)
}

export function clampPaneWidth(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback
  }
  return Math.min(max, Math.max(min, Math.round(value)))
}

// A rail-mode drag at or below the rail width collapses the pane instead of
// parking it at a narrow width.
export function collapsesToRail(next: number, railWidth: number): boolean {
  return next <= railWidth
}

export function loadPaneSize(storageKey: string | undefined, fallback: number, min: number, max: number): number {
  if (!storageKey || typeof localStorage === 'undefined') {
    return fallback
  }
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) {
      return fallback
    }
    return clampPaneWidth(Number.parseInt(raw, 10), min, max, fallback)
  } catch (error) {
    console.error('Failed to load pane width from localStorage', { error })
    return fallback
  }
}

export function savePaneSize(storageKey: string | undefined, value: number): void {
  if (!storageKey || typeof localStorage === 'undefined') {
    return
  }
  try {
    localStorage.setItem(storageKey, String(Math.round(value)))
  } catch (error) {
    console.error('Failed to save pane width to localStorage', { error })
  }
}
