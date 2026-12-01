export type TimeOffDateFormat =
  | 'full'
  | 'compact'
  | 'numeric'
  | 'short'
  | 'shortWithYear'
  | 'shortYear'
  | 'year'

const TIME_OFF_TIME_ZONE = 'Asia/Jakarta'

/**
 * Time-off dates are calendar dates in the PUSKAPA (WIB) timezone.
 * Database DateTime values are serialized as UTC timestamps, so formatting
 * them in the server/browser's local timezone can shift the visible date.
 */
export function formatTimeOffDate(
  value: Date | string | null | undefined,
  format: TimeOffDateFormat = 'full',
): string {
  if (value === null || value === undefined || value === '') return '-'

  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  const options: Intl.DateTimeFormatOptions = {
    timeZone: TIME_OFF_TIME_ZONE,
  }

  switch (format) {
    case 'numeric':
      Object.assign(options, { day: '2-digit', month: '2-digit', year: 'numeric' })
      break
    case 'compact':
      Object.assign(options, { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })
      break
    case 'short':
      Object.assign(options, { day: 'numeric', month: 'short' })
      break
    case 'shortWithYear':
      Object.assign(options, { day: 'numeric', month: 'short', year: 'numeric' })
      break
    case 'shortYear': {
      const dateAndMonth = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_OFF_TIME_ZONE,
        day: '2-digit',
        month: 'short',
      }).format(date)
      const year = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_OFF_TIME_ZONE,
        year: '2-digit',
      }).format(date)
      return `${dateAndMonth} ‘${year}`
    }
    case 'year':
      Object.assign(options, { year: 'numeric' })
      break
    case 'full':
    default:
      Object.assign(options, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
      break
  }

  return new Intl.DateTimeFormat('en-GB', options).format(date)
}
