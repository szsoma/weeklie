import { addDays, addWeeks } from 'date-fns'
import { formatDate, parseDateKey } from '../dates.ts'
import type { Task } from '../types.ts'
import { getOpenEarlier } from './open-earlier.ts'

type Options = {
  weekStart: Date
  todayKey: string
  habitTaskIds: ReadonlySet<string> | null
}

/** Unfinished tasks to sort out. Days that have not happened yet are not asked about. */
export function getWrapUpOpen(tasks: Task[], { weekStart, todayKey, habitTaskIds }: Options): Task[] {
  const sunday = formatDate(addDays(weekStart, 6))
  const last = sunday < todayKey ? sunday : todayKey
  return getOpenEarlier(tasks, {
    todayKey: formatDate(addDays(parseDateKey(last), 1)),
    habitTaskIds,
  })
}

/** Same weekday in the week after `weekStart`, or today if that has already passed. */
export function getNextWeekDate(taskDateKey: string, weekStart: Date, todayKey: string): string {
  const weekday = (parseDateKey(taskDateKey).getDay() + 6) % 7
  const target = formatDate(addDays(addWeeks(weekStart, 1), weekday))
  return target < todayKey ? todayKey : target
}
