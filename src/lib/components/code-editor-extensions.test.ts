import { describe, expect, it } from 'vitest'

import { isDarkEditorTheme } from './code-editor-extensions'

// Keep this list in sync with the theme roster in src/lib/styles.css: the
// editor base must follow the same light/dark split as the palette overrides.
const DARK_THEMES = ['dark', 'ember', 'forest', 'graphite', 'nebula', 'plum']
const LIGHT_THEMES = ['light', 'sepia', 'olive', 'mint', 'lavender']

describe('editor theme base', () => {
  it('uses the dark editor base for every dark theme', () => {
    for (const theme of DARK_THEMES) {
      expect(isDarkEditorTheme(theme), theme).toBe(true)
    }
  })

  it('uses the light editor base for every light theme', () => {
    for (const theme of LIGHT_THEMES) {
      expect(isDarkEditorTheme(theme), theme).toBe(false)
    }
  })

  it('leaves an unknown theme on the light base', () => {
    expect(isDarkEditorTheme('unknown')).toBe(false)
  })
})
