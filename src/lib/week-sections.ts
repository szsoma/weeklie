import { formatDate, getWeekDays } from '../dates.ts'
import type { Task } from '../types.ts'

export type DaySection = {
  dateKey: string
  isToday: boolean
  isPast: boolean
  /** Still to do, plus tasks checked off a moment ago that have not folded yet. */
  open: Task[]
  done: Task[]
}

type Options = {
  tasks: Task[]
  weekStart: Date
  todayKey: string
  foldingIds: ReadonlySet<string>
}

const byOrder = (a: Task, b: Task) => a.order - b.order

function split(tasks: Task[], foldingIds: ReadonlySet<string>) {
  const sorted = tasks.slice().sort(byOrder)
  return {
    open: sorted.filter(t => !t.done || foldingIds.has(t.id)),
    done: sorted.filter(t => t.done && !foldingIds.has(t.id)),
  }
}

/** What each day of the visible week shows. A task stays on its day, done or not. */
export function buildWeekSections({
  tasks, weekStart, todayKey, foldingIds,
}: Options): DaySection[] {
  return getWeekDays(weekStart).map(formatDate).map(dateKey => ({
    dateKey,
    isToday: dateKey === todayKey,
    isPast: dateKey < todayKey,
    ...split(tasks.filter(t => t.date === dateKey), foldingIds),
  }))
}

/** What the folded "Earlier this week" line says about its days. */
export function earlierSummary(days: DaySection[]) {
  const open = days.reduce((sum, day) => sum + day.open.length, 0)
  const done = days.reduce((sum, day) => sum + day.done.length, 0)
  return { hasOpen: open > 0, label: open > 0 ? `${open} open · ${done} done` : `${done} done` }
}

export function splitBacklog(tasks: Task[], foldingIds: ReadonlySet<string>) {
  return split(tasks.filter(t => t.date === null), foldingIds)
}
