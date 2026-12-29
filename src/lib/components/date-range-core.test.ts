import { describe, expect, it } from 'vitest'
import {
  dateBoundDay,
  dateBoundHourOrdinal,
  dateHourOrdinal,
  dateValueForDay,
  dateValueForHourOrdinal,
  dayFromOrdinal,
  dayOrdinal,
  growDateWindow,
  initialDateWindow,
  refitDateWindow,
} from './date-range-core'

describe('date range core', () => {
  it('round-trips ISO days through UTC day ordinals', () => {
    const ordinal = dayOrdinal('2026-09-19')
    expect(ordinal).not.toBeNull()
    expect(dayFromOrdinal(ordinal!)).toBe('2026-09-19')
    expect(dayOrdinal('not-a-day')).toBeNull()
  })

  it('reads bounds under the value format or as bare ISO days', () => {
    expect(dateBoundDay('2026-09-01', 'YYYY-MM-DD', 'en')).toBe('2026-09-01')
    expect(dateBoundDay('2026-09-01', 'YYYY-MM-DDTHH:mm:ss', 'en')).toBe('2026-09-01')
    expect(dateBoundDay('2026-09-01T10:00:00', 'YYYY-MM-DDTHH:mm:ss', 'en')).toBe('2026-09-01')
    expect(dateBoundDay('bad', 'YYYY-MM-DD', 'en')).toBe('')
  })

  it('maps date-times to whole hour ordinals and preserves minutes/seconds', () => {
    const format = 'YYYY-MM-DDTHH:mm:ss'
    const ordinal = dateHourOrdinal('2026-09-10T08:30:45', format, 'en')!
    expect(ordinal).toBe(dayOrdinal('2026-09-10')! * 24 + 8)
    expect(dateValueForHourOrdinal(ordinal + 1, '2026-09-10T08:30:45', format, 'en')).toBe(
      '2026-09-10T09:30:45',
    )
    expect(dateValueForHourOrdinal(dayOrdinal('2026-09-10')! * 24, '', format, 'en')).toBe(
      '2026-09-10T00:00:00',
    )
  })

  it('reads bare date bounds as full-day hour ranges', () => {
    const format = 'YYYY-MM-DDTHH:mm:ss'
    expect(dateBoundHourOrdinal('2026-09-10', format, 'en', false)).toBe(
      dayOrdinal('2026-09-10')! * 24,
    )
    expect(dateBoundHourOrdinal('2026-09-10', format, 'en', true)).toBe(
      dayOrdinal('2026-09-10')! * 24 + 23,
    )
    expect(dateBoundHourOrdinal('2026-09-10T08:30:00', format, 'en', false)).toBe(
      dayOrdinal('2026-09-10')! * 24 + 8,
    )
  })

  it('keeps a date-time end clock when the slider picks a new day', () => {
    expect(dateValueForDay('2026-09-12', '2026-09-10', 'YYYY-MM-DD', false, 'en')).toBe('2026-09-12')
    expect(
      dateValueForDay('2026-09-12', '2026-09-10T08:30:45', 'YYYY-MM-DDTHH:mm:ss', true, 'en'),
    ).toBe('2026-09-12T08:30:45')
    expect(
      dateValueForDay('2026-09-12', '', 'YYYY-MM-DDTHH:mm:ss', true, 'en'),
    ).toBe('2026-09-12T00:00:00')
  })

  it('frames two values at 25%/75% with open bounds and honors fixed bounds', () => {
    const initial = initialDateWindow({ minBound: 100, maxBound: 500, from: 200, to: 300, today: 0 })
    expect(initial).toEqual({ min: 100, max: 500 })

    const open = initialDateWindow({ minBound: null, maxBound: null, from: 200, to: 210, today: 0 })
    expect(open).toEqual({ min: 195, max: 215 })
    expect((200 - open.min) / (open.max - open.min)).toBeCloseTo(0.25)
    expect((210 - open.min) / (open.max - open.min)).toBeCloseTo(0.75)

    const floor = initialDateWindow({ minBound: 100, maxBound: null, from: 200, to: 300, today: 0 })
    expect(floor.min).toBe(100)
    expect(floor.max).toBeGreaterThan(300)
    const ceil = initialDateWindow({ minBound: null, maxBound: 500, from: 200, to: 300, today: 0 })
    expect(ceil.max).toBe(500)
    expect(ceil.min).toBeLessThan(200)
  })

  it('grows an open window only when a value leaves it and holds fixed bounds', () => {
    const start = { min: 100, max: 200 }
    expect(growDateWindow(start, null, null, 120, 180)).toBe(start)
    const grown = growDateWindow(start, null, null, 90, 180)
    expect(grown.min).toBeLessThan(90)
    expect(grown.max).toBe(200)
    expect(growDateWindow(start, 100, 200, 90, 180)).toBe(start)
  })

  it('quantizes every refitted date window to whole day ordinals', () => {
    const from = dayOrdinal('2026-09-10')!
    const single = initialDateWindow({
      minBound: null,
      maxBound: null,
      from,
      to: null,
      today: from,
    })
    expect(Number.isInteger(single.min)).toBe(true)
    expect(Number.isInteger(single.max)).toBe(true)
    expect(single.min).toBeLessThanOrEqual(from)
    expect(single.max).toBeGreaterThanOrEqual(from)

    const refit = refitDateWindow({ from })!
    expect(Number.isInteger(refit.min)).toBe(true)
    expect(Number.isInteger(refit.max)).toBe(true)

    // An odd-span pair would halve its padding without quantization.
    const pair = refitDateWindow({
      from: dayOrdinal('2026-09-01')!,
      to: dayOrdinal('2026-09-16')!,
    })!
    expect(Number.isInteger(pair.min)).toBe(true)
    expect(Number.isInteger(pair.max)).toBe(true)

    const hourly = refitDateWindow({ from: from * 24 }, true)!
    expect(Number.isInteger(hourly.min)).toBe(true)
    expect(Number.isInteger(hourly.max)).toBe(true)
  })
})
