import { describe, expect, it } from 'vitest'
import { resolveBarChartRatios } from './BarChart.svelte'
import { BUTTON_METRICS, BUTTON_RATIOS, resolveButtonRatios } from './Button.svelte'
import { CBX_RATIOS, resolveCheckboxRatios } from './Checkbox.svelte'
import { CHIP_RATIOS, resolveChipRatios } from './Chip.svelte'
import { CHIP_DROPDOWN_RATIOS, resolveChipDropdownRatios } from './ChipDropdown.svelte'
import { resolveGridRatios } from './DataGrid.svelte'
import { resolveTableRatios, TABLE_RATIOS } from './DataTable.svelte'
import { FIELD_TABLE_RATIOS } from './FieldTable.svelte'
import { resolveSliderRatios, SLIDER_RATIOS } from './Slider.svelte'
import { SEARCH_INPUT_RATIOS, resolveSearchInputRatios } from './SearchInput.svelte'
import { resolveStructureRatios, STRUCTURE_RATIOS } from './StructureNode.svelte'
import { resolveToastRatios, TOAST_RATIOS } from './Toast.svelte'
import { resolveTooltipRatios, TOOLTIP_RATIOS } from './Tooltip.svelte'
import { PICKER_RATIOS, resolvePickerRatios } from './date-input-metrics'
import { INPUT_LEADING, INPUT_RATIOS } from './input-chrome'
import { SLIDER_GAP_RATIO } from './slider-ratios'

describe('ratio semantics', () => {
  it('derives line boxes from their font and keeps defaults intact', () => {
    expect(resolveButtonRatios().line).toBeCloseTo(INPUT_RATIOS.line)
    expect(BUTTON_METRICS.line).toBeCloseTo(BUTTON_RATIOS.font * INPUT_LEADING)
    expect(resolveButtonRatios({ font: 0.5 }).line).toBeCloseTo(0.5 * INPUT_LEADING)
    expect('line' in BUTTON_RATIOS).toBe(false)

    expect(resolveChipRatios().line).toBeCloseTo(1)
    expect(resolveChipRatios({ font: 0.5 })).toMatchObject({ line: 0.5 * (4 / 3), icon: 0.375 })
    expect('line' in CHIP_RATIOS).toBe(false)
    expect('icon' in CHIP_RATIOS).toBe(false)

    expect(resolveBarChartRatios({ axisFont: 0.5, legendFont: 0.5 })).toMatchObject({
      axisLine: 0.6,
      legendLine: 0.5 * (4 / 3),
    })
    expect('axisLine' in resolveBarChartRatios({ axisFont: 0.5 })).toBe(true)

    expect(resolveToastRatios().line).toBeCloseTo(1.5)
    expect(resolveToastRatios({ font: 0.5 }).line).toBeCloseTo((0.5 * 12) / 7)
    expect('line' in TOAST_RATIOS).toBe(false)

    expect(resolveTooltipRatios().line).toBeCloseTo(1)
    expect(resolveTooltipRatios({ font: 0.5 }).line).toBeCloseTo(0.5 * (4 / 3))
    expect('line' in TOOLTIP_RATIOS).toBe(false)

    expect(resolveGridRatios().line).toBeCloseTo(1.25)
    expect(resolveGridRatios({ font: 0.5 }).line).toBeCloseTo((0.5 * 10) / 7)
    expect(resolveTableRatios().line).toBeCloseTo(1.25)
    expect(resolveTableRatios({ font: 1 }).line).toBeCloseTo(10 / 7)
    expect(resolveStructureRatios().line).toBeCloseTo(1.203125)
    expect(resolveStructureRatios({ font: 0.5 }).line).toBeCloseTo(0.5 * 1.375)
    expect(resolveStructureRatios({ outlineOffset: 0.5 }).outlineOffset).toBe(0.5)
    expect('line' in STRUCTURE_RATIOS).toBe(false)
  })

  it('aligns the table pager band with the shell gap', () => {
    expect('pagerGap' in TABLE_RATIOS).toBe(false)
    expect(resolveTableRatios().pagerGap).toBe(resolveTableRatios().shellGap)
    expect(resolveTableRatios({ shellGap: 0.8 }).pagerGap).toBe(0.8)
  })

  it('derives a checkbox tile detail from its box', () => {
    expect(resolveCheckboxRatios()).toMatchObject({ icon: 0.875, radius: 0.375 })
    expect(resolveCheckboxRatios({ box: 2 })).toMatchObject({ icon: 1.4, radius: 0.6 })
    expect('icon' in CBX_RATIOS).toBe(false)
    expect('radius' in CBX_RATIOS).toBe(false)
  })

  it('derives chip-dropdown row geometry and panel typography from shared knobs', () => {
    expect(resolveChipDropdownRatios()).toMatchObject({
      line: 1,
      panelFont: 0.75,
      panelLine: 1,
      slotGap: 0.25,
      clear: 0.625,
    })
    expect(resolveChipDropdownRatios({ font: 0.5, gap: 0.5, icon: 1 })).toMatchObject({
      line: 0.5 * (4 / 3),
      panelFont: 0.5,
      panelLine: 0.5 * (4 / 3),
      slotGap: 0.5,
      clear: 1,
    })
    for (const key of ['line', 'panelFont', 'panelLine', 'slotGap', 'clear']) {
      expect(key in CHIP_DROPDOWN_RATIOS).toBe(false)
    }
  })

  it('derives picker and search affordance geometry from their glyph slots', () => {
    expect(resolvePickerRatios().iconGap).toBeCloseTo(0.6)
    expect(resolvePickerRatios({ gap: 1 }).iconGap).toBeCloseTo(1.2)
    expect('iconGap' in PICKER_RATIOS).toBe(false)

    expect(resolveSearchInputRatios()).toMatchObject({ iconLeft: 0.6, iconGap: 0.3, icon: 0.9 })
    const scaled = resolveSearchInputRatios({ icon: 1.2 })
    expect(scaled.iconLeft).toBeCloseTo(0.8)
    expect(scaled.iconGap).toBeCloseTo(0.4)
    expect('iconLeft' in SEARCH_INPUT_RATIOS).toBe(false)
    expect('iconGap' in SEARCH_INPUT_RATIOS).toBe(false)
  })

  it('hugs the slider track area to the thumb', () => {
    expect(SLIDER_RATIOS.thumb).toBe(0.875)
    expect(resolveSliderRatios().trackArea).toBe(SLIDER_RATIOS.thumb)
    expect(resolveSliderRatios({ thumb: 0.5 })).toMatchObject({ trackArea: 0.5, thumb: 0.5 })
    expect('trackArea' in SLIDER_RATIOS).toBe(false)
    expect(SLIDER_GAP_RATIO).toBe(0.04)
  })

  it('keeps field-table defaults on the shared field family instead of duplicating them', () => {
    expect(Object.keys(FIELD_TABLE_RATIOS).sort()).toEqual(['cellPadX', 'cellPadY', 'gap'])
  })
})
