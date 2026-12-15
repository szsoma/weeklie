import { differenceInCalendarDays, format } from 'date-fns'
import { parseDateKey } from '../dates.ts'

/** Short name for a task's day: "Today", "Fri 18", or "Tue, Dec 29" further out. */
export function dayLabel(dateKey: string | null, todayKey: string): string {
  if (dateKey === null) return 'Backlog'
  const date = parseDateKey(dateKey)
  const distance = differenceInCalendarDays(date, parseDateKey(todayKey))
  if (distance === 0) return 'Today'
  if (distance === 1) return 'Tomorrow'
  return Math.abs(distance) < 7 ? format(date, 'EEE d') : format(date, 'EEE, MMM d')
}
