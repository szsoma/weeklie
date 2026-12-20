import { addDays } from 'date-fns'
import { formatDate, getWeekId, getWeekStart, parseDateKey } from '../dates.ts'
import type { Task, TaskEvent, WeekStats } from '../types.ts'

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const weekOf = (dateKey: string) => formatDate(getWeekStart(parseDateKey(dateKey)))

/**
 * The same counts as rollup_week_stats() in
 * supabase/migrations/20261221010000_week_stats.sql, for the demo, which has
 * no database. Keep the two in step (tests/week-stats*.test.mjs check both).
 */
export function computeWeekStats(
  tasks: Pick<Task, 'id' | 'date' | 'done' | 'deleted_at'>[],
  events: Pick<TaskEvent, 'task_id' | 'type' | 'from_date' | 'to_date'>[],
  todayKey: string,
): WeekStats[] {
  const live = new Map(tasks.filter((task) => !task.deleted_at).map((task) => [task.id, task]))
  const planned = new Map<string, Set<string>>()
  const carried = new Map<string, Set<string>>()
  const add = (map: Map<string, Set<string>>, week: string, id: string) =>
    (map.get(week) ?? map.set(week, new Set()).get(week)!).add(id)

  for (const task of live.values()) {
    if (task.date && DATE_KEY.test(task.date)) add(planned, weekOf(task.date), task.id)
  }
  for (const event of events) {
    if (event.type !== 'rolled-over' && event.type !== 'moved') continue
    if (!live.has(event.task_id) || !event.from_date || !DATE_KEY.test(event.from_date)) continue
    const from = weekOf(event.from_date)
    const left = !event.to_date || !DATE_KEY.test(event.to_date) || weekOf(event.to_date) !== from
    if (!left) continue
    add(planned, from, event.task_id)
    if (event.type === 'rolled-over') add(carried, from, event.task_id)
  }

  // Ended in every time zone: the Sunday is before yesterday.
  const yesterday = formatDate(addDays(parseDateKey(todayKey), -1))
  return [...planned.keys()]
    .filter((week) => formatDate(addDays(parseDateKey(week), 6)) < yesterday)
    .sort()
    .map((week) => {
      const byDay = [0, 0, 0, 0, 0, 0, 0]
      let done = 0
      for (const task of live.values()) {
        if (!task.done || !task.date || !DATE_KEY.test(task.date) || weekOf(task.date) !== week) continue
        done += 1
        byDay[(parseDateKey(task.date).getDay() + 6) % 7] += 1
      }
      return {
        week_id: getWeekId(parseDateKey(week)),
        planned: planned.get(week)!.size,
        done,
        carried: carried.get(week)?.size ?? 0,
        done_by_weekday: byDay,
      }
    })
}
