import { describe, expect, it } from 'vitest'
import { staged } from '#showcase/playground/staged.js'
import { buildVolumeControlSnippet, parseVolumeValue, type VolumeControlSnippetState } from './demo-snippet'

function state(overrides: Partial<VolumeControlSnippetState> = {}): VolumeControlSnippetState {
  return {
    value: staged('0.6', true),
    ariaLabel: staged('Volume', true),
    step: staged('0.01'),
    size: staged('md'),
    ratios: staged({}),
    disabled: staged('no'),
    muteLabel: staged(''),
    unmuteLabel: staged(''),
    className: staged(''),
    ...overrides,
  }
}

describe('buildVolumeControlSnippet', () => {
  it('seeds the value state and wires the controlled callback while omitting defaults', () => {
    const source = buildVolumeControlSnippet(state())
    expect(source).toContain('let value = $state(0.6)')
    expect(source).toContain('value={value}')
    expect(source).toContain('onValueChange={next => (value = next)}')
    expect(source).toContain('ariaLabel="Volume"')
    expect(source).toContain('<div class="flex w-64 max-w-full flex-col gap-2 pt-8">')
    expect(source).toContain('<p class="text-sm text-slate-400">value: {value}</p>')
    expect(source).toContain('</div>')
    expect(source).not.toContain('step=')
    expect(source).not.toContain('size=')
    expect(source).not.toContain('ratios=')
    expect(source).not.toContain('disabled')
    expect(source).not.toContain('muteLabel=')
    expect(source).not.toContain('className=')
  })

  it('emits non-default options and falls back to the scope label', () => {
    const source = buildVolumeControlSnippet(
      state({
        ariaLabel: staged('Master volume', false),
        step: staged('0.05', true),
        size: staged('lg', true),
        ratios: staged({ sliderWidth: 8 }, true),
        disabled: staged('yes', true),
        muteLabel: staged('Silence', true),
        unmuteLabel: staged('Restore sound', true),
        className: staged('ml-auto', true),
      }),
    )
    expect(source).toContain('ariaLabel={volumeLabel}')
    expect(source).toContain('    step={0.05}')
    expect(source).toContain('    size="lg"')
    expect(source).toContain('    ratios={{"sliderWidth":8}}')
    expect(source).toContain('    disabled\n')
    expect(source).toContain('    muteLabel="Silence"')
    expect(source).toContain('    unmuteLabel="Restore sound"')
    expect(source).toContain('    className="ml-auto"')
  })

  it(
    'seeds the default value and readout when the value eye is off',
    { timeout: 30000 },
    async () => {
      const source = buildVolumeControlSnippet(state({ value: staged('0.8', false) }))
      expect(source).toContain('let value = $state(0.6)')
      expect(source).not.toContain('$state(0.8)')
      expect(source).toContain('value={value}')
      const { flushSync, mount, unmount } = await import('svelte')
      const { createSnippetComponent } = await import('#showcase/playground/snippet-playground.js')
      const component = await createSnippetComponent(source, { volumeLabel: 'Volume' })
      const target = document.createElement('div')
      document.body.appendChild(target)
      const instance = mount(component, { target })
      flushSync()
      try {
        expect(target.querySelector('input[type="range"]')).not.toBeNull()
        expect(target.textContent).toContain('value: 0.6')
      } finally {
        await unmount(instance)
        target.remove()
      }
    },
  )

  it(
    'mounts the snippet through the playground registry with its wrapper and readout',
    { timeout: 30000 },
    async () => {
      const { flushSync, mount, unmount } = await import('svelte')
      const { createSnippetComponent } = await import('#showcase/playground/snippet-playground.js')
      const component = await createSnippetComponent(buildVolumeControlSnippet(state()), { volumeLabel: 'Volume' })
      const target = document.createElement('div')
      document.body.appendChild(target)
      const instance = mount(component, { target })
      flushSync()
      try {
        expect(target.querySelector('input[type="range"]')).not.toBeNull()
        expect(target.textContent).toContain('value: 0.6')
      } finally {
        await unmount(instance)
        target.remove()
      }
    },
  )
})

describe('parseVolumeValue', () => {
  it('clamps numeric values to 0–1 and falls back for blank or invalid drafts', () => {
    expect(parseVolumeValue('0.4')).toBe(0.4)
    expect(parseVolumeValue('2')).toBe(1)
    expect(parseVolumeValue('-1')).toBe(0)
    expect(parseVolumeValue('')).toBe(0.6)
    expect(parseVolumeValue('nope')).toBe(0.6)
  })
})
