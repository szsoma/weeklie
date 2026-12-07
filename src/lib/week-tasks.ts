import { subWeeks } from 'date-fns'
import { formatDate, getWeekDays } from '../dates.ts'
import type { Task } from '../types'

export type CopyPlanItem = { source: Task; targetDate: string }

function weekDateKeys(weekStart: Date): string[] {
  return getWeekDays(weekStart).map(formatDate)
}

const slotKey = (date: string, title: string) => `${date}\u0000${title}`

/**
 * Undone one-off tasks from last week mapped onto the same weekday, minus ones
 * already copied. Recurring and habit tasks are excluded: they generate their own
 * occurrences, and a one-off copy would duplicate them after rollover.
 */
export function planCopyLastWeek(
  tasks: Task[],
  currentWeekStart: Date,
  skipTaskIds: ReadonlySet<string> = new Set(),
): CopyPlanItem[] {
  const previousDays = weekDateKeys(subWeeks(currentWeekStart, 1))
  const currentDays = weekDateKeys(currentWeekStart)
  const occupied = new Set(
    tasks
      .filter(t => t.date !== null && t.deleted_at === null)
      .map(t => slotKey(t.date as string, t.title)),
  )

  return tasks
    .filter(t => t.date !== null && previousDays.includes(t.date) && !t.done && !t.recurrence && !skipTaskIds.has(t.id))
    .sort((a, b) => (a.date === b.date ? a.order - b.order : (a.date as string).localeCompare(b.date as string)))
    .map(source => ({ source, targetDate: currentDays[previousDays.indexOf(source.date as string)] }))
    .filter(item => !occupied.has(slotKey(item.targetDate, item.source.title)))
}

/** Done tasks that "Hide done" removes from view: the visible week plus the backlog. */
export function countHiddenDone(tasks: Task[], weekStart: Date): number {
  const keys = new Set(weekDateKeys(weekStart))
  return tasks.filter(t => t.done && (t.date === null || keys.has(t.date))).length
}
