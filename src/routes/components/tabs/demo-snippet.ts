// Show-code source for the Tabs demo section. Pure string building over the
// playground form state: the section regenerates the editor text from this, so
// the editor always shows the markup behind the demo above.

import { boolAttrLine, enumAttrLine, sizeAttrLine, textAttrLine } from '#showcase/playground/snippet-build.js'
import type { TriState } from '#showcase/playground/snippet-build.js'
import type { Staged } from '#showcase/playground/staged.js'
import type { TabsRatioOverrides } from '#lib/components/Tabs.svelte'
import { ratiosAttrLine } from '#showcase/playground/text-input-ratios.js'

export interface TabsSnippetState {
  routeMode: string
  activePath: Staged<string>
  className: Staged<string>
  keepMounted: Staged<TriState>
  ariaLabel: Staged<string>
  pathname: Staged<string>
  matchPath: Staged<string>
  size: Staged<string>
  variant: Staged<string>
  // The demo tab list's pane data: the customized tab's grow role, its floor,
  // and whether it sits out of the stacked column.
  paneGrow: PaneGrow
  paneFloor: string
  paneHidden: boolean
  ratios?: Staged<TabsRatioOverrides>
}

export type PaneGrow = 'auto' | 'shrink' | 'fill'

// The demo tab list's curated pane data, shared with the page so the rendered
// demo and its Show-code source cannot drift.
export const OVERVIEW_PANE = { grow: 'shrink' as const }
export const DEFAULT_PANE_FLOOR = '8rem'

export const STYLED_HEADER = 'flex w-full items-center gap-2 rounded-lg border border-cyan-500/40 p-2'

// The customized tab's pane data, as the demo renders it; the builder emits the
// same values, so Show-code reproduces the demo exactly.
function paneLiteral(grow: PaneGrow, floor: string, hidden: boolean): string {
  const entries = [`grow: '${grow}'`]
  if (floor) entries.push(`minHeight: '${floor}'`)
  if (hidden) entries.push('hidden: true')
  return `{ ${entries.join(', ')} }`
}

export function buildTabsSnippet({ routeMode, activePath, className, keepMounted, ariaLabel, pathname, matchPath, size, variant, paneGrow, paneFloor, paneHidden, ratios }: TabsSnippetState): string {
  const overviewPath = routeMode ? '#overview' : 'overview'
  const detailsPath = routeMode ? '#details' : 'details'
  const pathnameAttr = textAttrLine('pathname', pathname)
  const activePathAttr = textAttrLine('activePath', activePath)
  const ariaLabelAttr = textAttrLine('ariaLabel', ariaLabel)
  const lines = [
    ...(routeMode
      ? [
          '<Button onClick={() => (routePath = routePath === `#overview` ? `#details` : `#overview`)}>',
          '  pathname: {routePath}',
          '</Button>',
        ]
      : []),
    '<Tabs',
    '  tabs={[',
    `    { label: defaultLabel, path: '${overviewPath}', icon: overviewIcon, content: overviewContent, toolbar: overviewToolbar, pane: { grow: '${OVERVIEW_PANE.grow}' } },`,
    `    { label: customizedLabel, path: '${detailsPath}', icon: detailsIcon, content: detailsContent, pane: ${paneLiteral(paneGrow, paneFloor, paneHidden)} },`,
    '  ]}',
    '  state={demoState}',
    // A controlled path carries its click handler from scope.
    ...(activePathAttr.length ? [...activePathAttr, '  onSelect={setActivePath}'] : []),
    // A literal pathname wins; unset, route mode reads the path from scope.
    ...(pathnameAttr.length ? pathnameAttr : routeMode ? ['  pathname={routePath}'] : []),
    // The matchPath row prefills its `exact` default; the builder omits it, and
    // the prop is inert outside route mode with no literal pathname.
    ...(pathnameAttr.length || routeMode ? enumAttrLine('matchPath', matchPath, 'exact') : []),
    ...textAttrLine('className', className),
    ...boolAttrLine('keepMounted', keepMounted, 'no'),
    // The variant row prefills its `underline` default; the builder omits it.
    ...enumAttrLine('variant', variant, 'underline'),
    // The size row prefills its `md` default; the builder omits it.
    ...sizeAttrLine(size),
    ...(ratios ? ratiosAttrLine(ratios) : []),
    // A custom label renders as a literal; unset, the nav reads the scope label.
    ...(ariaLabelAttr.length ? ariaLabelAttr : ['  ariaLabel={componentsLabel}']),
    '/>',
  ]
  return lines.join('\n')
}
