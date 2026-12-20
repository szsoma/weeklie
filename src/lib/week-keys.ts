import { addDays } from 'date-fns'
import { formatDate } from '../dates.ts'

/** "1" is Monday, "7" is Sunday; any other key is not a day. */
export function weekdayForDigit(key: string): number | null {
  return /^[1-7]$/.test(key) ? Number(key) - 1 : null
}

/** The date key of that day in the week that starts on `weekStart`. */
export function dateForDigit(key: string, weekStart: Date): string | null {
  const weekday = weekdayForDigit(key)
  return weekday === null ? null : formatDate(addDays(weekStart, weekday))
}

/**
 * Whether a task may be moved to `targetDate` from the keyboard. In the week
 * that holds today, a past day would send it straight back to "still open
 * from earlier", so only today and later count.
 */
export function canMoveTo(targetDate: string, weekDays: string[], todayKey: string): boolean {
  if (!weekDays.includes(targetDate)) return false
  return !(targetDate < todayKey && weekDays.includes(todayKey))
}
