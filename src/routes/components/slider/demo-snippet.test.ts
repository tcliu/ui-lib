import { describe, expect, it } from 'vitest'
import { syncFieldsOf, syncSnippetToState } from '#showcase/playground/snippet-sync.js'
import { eyeResetToggle, eyeToggle, stage, staged } from '#showcase/playground/staged.js'
import {
  buildSliderSnippet,
  parseSliderValuesJson,
  parseSliderValuesValue,
  type SliderSnippetState,
} from './demo-snippet'

function state(overrides: Partial<SliderSnippetState> = {}): SliderSnippetState {
  return {
    min: staged('0', true),
    max: staged('100', true),
    step: staged('1'),
    values: staged([25, 50, 75], true),
    snapBase: staged(''),
    size: staged('md'),
    ratios: staged({}),
    disabled: staged('no'),
    readonly: staged('no'),
    ariaLabel: staged('Amount', true),
    className: staged(''),
    ...overrides,
  }
}

describe('buildSliderSnippet', () => {
  it('builds the values seed, wiring, and readout while omitting defaults', () => {
    const source = buildSliderSnippet(state())
    expect(source).toContain('let values = $state([25,50,75])')
    expect(source).toContain('ariaLabel="Amount"')
    expect(source).toContain('min={0}')
    expect(source).toContain('max={100}')
    expect(source).toContain('<div class="flex w-64 max-w-full flex-col gap-2">')
    expect(source).toContain('  <Slider')
    expect(source).toContain('    values={values}')
    expect(source).toContain('    onValuesChange={next => (values = next)}')
    expect(source).toContain('  <p class="text-sm text-slate-400">values: {values.join(\', \')}</p>')
    expect(source).toContain('</div>')
    expect(source).not.toContain('step=')
    expect(source).not.toContain('range')
  })

  it('mounts the single and multi-thumb snippets with live readouts', { timeout: 30000 }, async () => {
    const { flushSync, mount, unmount } = await import('svelte')
    const { createSnippetComponent } = await import('#showcase/playground/snippet-playground.js')
    const cases: Array<[Partial<SliderSnippetState>, string]> = [
      [{}, 'values: 25, 50, 75'],
      [{ values: staged([40], true) }, 'values: 40'],
    ]
    for (const [override, initial] of cases) {
      const component = await createSnippetComponent(buildSliderSnippet(state({ ...override })), {
        sliderLabel: 'Amount',
      })
      const target = document.createElement('div')
      document.body.appendChild(target)
      const instance = mount(component, { target })
      flushSync()
      try {
        expect(target.textContent).toContain(initial)
      } finally {
        await unmount(instance)
        target.remove()
      }
    }
  })

  it('omits eye-off values seeds, attributes, callbacks, and readouts', () => {
    const source = buildSliderSnippet(state({ values: staged([25, 50, 75], false) }))
    expect(source).not.toContain('<script>')
    expect(source).not.toContain('let values')
    expect(source).not.toContain('values={values}')
    expect(source).not.toContain('onValuesChange')
    expect(source).not.toContain('values:')
    expect(source).toContain('<Slider')
  })

  it('mounts an eye-off values snippet at the Slider default without a readout', { timeout: 30000 }, async () => {
    const { flushSync, mount, unmount } = await import('svelte')
    const { createSnippetComponent } = await import('#showcase/playground/snippet-playground.js')
    const component = await createSnippetComponent(buildSliderSnippet(state({ values: staged([25, 50, 75], false) })), {
      sliderLabel: 'Amount',
    })
    const target = document.createElement('div')
    document.body.appendChild(target)
    const instance = mount(component, { target })
    flushSync()
    try {
      const input = target.querySelector<HTMLInputElement>('input[type="range"]')!
      expect(input.value).toBe('0')
      expect(target.textContent).not.toContain('values:')
    } finally {
      await unmount(instance)
      target.remove()
    }
  })

  it('builds optional overrides alongside the values seed', () => {
    const source = buildSliderSnippet(
      state({
        step: staged('5', true),
        snapBase: staged('2', true),
        size: staged('lg', true),
        ratios: staged({ thumb: 0.5 }, true),
        disabled: staged('yes', true),
        readonly: staged('yes', true),
        ariaLabel: staged('A "slider" & more', true),
      }),
    )
    expect(source).toContain('let values = $state([25,50,75])')
    expect(source).toContain('    step={5}')
    expect(source).toContain('    snapBase={2}')
    expect(source).toContain('    size="lg"')
    expect(source).toContain('    ratios={{"thumb":0.5}}')
    expect(source).toContain('    disabled\n')
    expect(source).toContain('    readonly\n')
    expect(source).toContain('ariaLabel="A &quot;slider&quot; &amp; more"')
  })

  it('parses only non-empty finite number arrays', () => {
    expect(parseSliderValuesValue([10, 20.5, 30])).toEqual([10, 20.5, 30])
    expect(parseSliderValuesValue([])).toBeNull()
    expect(parseSliderValuesValue([10, '20'])).toBeNull()
    expect(parseSliderValuesValue({ values: [10] })).toBeNull()
    expect(parseSliderValuesJson('[10, 20, 30]')).toEqual([10, 20, 30])
    expect(parseSliderValuesJson('[]')).toBeNull()
    expect(parseSliderValuesJson('not json')).toBeNull()
  })
})

describe('Slider show-code sync', () => {
  it('writes an edited values seed back into the staged row', () => {
    const slider = state()
    syncSnippetToState(
      buildSliderSnippet(slider).replace('let values = $state([25,50,75])', 'let values = $state([12, 88])'),
      {
        tag: 'Slider',
        fields: [
          {
            attr: 'values',
            kind: 'scriptJson',
            parseJson: parseSliderValuesValue,
            setJson: value => stage(slider.values, value as number[]),
            toggle: eyeToggle(slider.values),
          },
        ],
        onDone: () => {},
      },
    )
    expect(slider.values).toEqual({ value: [12, 88], on: true })
  })

  it('resets a required min/max to its default when its eye turns off', () => {
    const min = staged('25', true)
    const max = staged('75', true)
    eyeResetToggle(min, () => (min.value = '0')).onToggle(false)
    eyeResetToggle(max, () => (max.value = '100')).onToggle(false)
    expect(min).toEqual({ value: '0', on: false })
    expect(max).toEqual({ value: '100', on: false })
  })

  it('does not re-apply an eye-off required min when compiling its emitted default', () => {
    const min = staged('0', false)
    const writes: string[] = []
    const toggles: boolean[] = []
    const toggle = {
      enabled: min.on,
      onToggle: (enabled: boolean) => {
        toggles.push(enabled)
        min.on = enabled
      },
      setEnabled: (enabled: boolean) => {
        toggles.push(enabled)
        min.on = enabled
      },
    }
    const fields = syncFieldsOf([
      {
        name: 'min',
        type: 'number',
        defaultValue: '0',
        editorDefaultValue: '0',
        note: '',
        editor: 'number',
        value: min.value,
        onChange: value => {
          writes.push(value)
          min.value = value
          toggle.setEnabled(true)
        },
        toggle,
        sync: { kind: 'number' },
      },
    ])
    syncSnippetToState(buildSliderSnippet(state({ min: staged('0', false) })), {
      tag: 'Slider',
      fields,
      onDone: () => {},
    })
    expect(writes).toEqual([])
    expect(toggles).toEqual([])
    expect(min).toEqual({ value: '0', on: false })

    syncSnippetToState(buildSliderSnippet(state({ min: staged('0', false) })).replace('min={0}', 'min={25}'), {
      tag: 'Slider',
      fields,
      onDone: () => {},
    })
    expect(writes).toEqual(['25'])
    expect(toggles).toEqual([true])
    expect(min).toEqual({ value: '25', on: true })
  })
})
