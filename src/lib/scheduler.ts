import { getWeekStart } from '../dates.ts'
import { getNextMondayMidnight } from './habits.ts'

/**
 * Calls `callback` with the new week's Monday each time a week starts.
 *
 * Each run re-arms a timeout to the next local Monday midnight instead of a
 * fixed 7-day interval, so daylight-saving changes cannot shift the run onto
 * Sunday 23:00 (which would regenerate the old week).
 */
export function startWeeklyHabitScheduler(
  callback: (weekStart: Date) => void,
): () => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  const scheduleNext = () => {
    const now = new Date()
    const delay = getNextMondayMidnight(now).getTime() - now.getTime()
    timeoutId = setTimeout(() => {
      callback(getWeekStart(new Date()))
      scheduleNext()
    }, delay)
  }

  scheduleNext()

  return () => {
    if (timeoutId) clearTimeout(timeoutId)
  }
}
