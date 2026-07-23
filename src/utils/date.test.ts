import { describe, expect, it } from 'vitest'
import { differenceInCalendarDays, toLocalDateKey } from './date'

describe('toLocalDateKey', () => {
  it('uses local calendar fields instead of a UTC date slice', () => {
    const localDate = new Date(2026, 0, 9, 23, 30)
    expect(toLocalDateKey(localDate)).toBe('2026-01-09')
  })

  it('compares calendar dates without daylight-saving drift', () => {
    const dayBeforeDstEnds = new Date(2026, 9, 31, 12)
    expect(differenceInCalendarDays('2026-11-01', dayBeforeDstEnds)).toBe(1)
  })
})
