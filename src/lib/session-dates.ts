import { addWeeks, format, parseISO } from 'date-fns'

export const MAX_SESSIONS = 200

// Local calendar dates (yyyy-MM-dd) for a run of sessions. Callers convert each
// one to UTC separately, so the session time holds across daylight saving.
// Stops one past MAX_SESSIONS so callers can tell the run is too long.
export function sessionLocalDates({ startDate, intervalWeeks, count, endDate }: {
  startDate: string
  intervalWeeks: number
  count?: number
  endDate?: string
}): string[] {
  const first = parseISO(startDate)
  const dates: string[] = []
  for (let i = 0; i <= MAX_SESSIONS; i++) {
    if (count !== undefined && i >= count) break
    const date = format(addWeeks(first, i * intervalWeeks), 'yyyy-MM-dd')
    if (endDate && date > endDate) break
    dates.push(date)
  }
  return dates
}
