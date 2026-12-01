import { getDateNow, getEndOfJanuaryNextYear } from '@server/common/date.util'
import { formatTimeOffDate } from '../../shared/timeoff-date'

describe('date:util', () => {

  it('formats stored UTC time-off timestamps in the Jakarta timezone', () => {
    const start = '2026-11-29T17:00:00.000Z'
    const end = '2026-11-30T17:00:00.000Z'

    expect(formatTimeOffDate(start, 'numeric')).toBe('30/11/2026')
    expect(formatTimeOffDate(end, 'numeric')).toBe('01/12/2026')
    expect(formatTimeOffDate(start, 'full')).toBe('Monday, 30 November 2026')
    expect(formatTimeOffDate(end, 'full')).toBe('Tuesday, 01 December 2026')
    expect(formatTimeOffDate(start, 'short')).toBe('30 Nov')
    expect(formatTimeOffDate(end, 'shortWithYear')).toBe('1 Dec 2026')
  })

  it('returns a dash for missing or invalid time-off dates', () => {
    expect(formatTimeOffDate(null)).toBe('-')
    expect(formatTimeOffDate('not-a-date')).toBe('-')
  })

  it('date:now:only', () => {
    console.log('DATE NOW', getDateNow())
  })
  it('date:after:year', () => {
    console.log('DATE AFTER 1 YEAR', getEndOfJanuaryNextYear(getDateNow()))
  })
})
