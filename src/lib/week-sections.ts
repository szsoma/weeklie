import { formatDate, getWeekDays } from '../dates.ts'
import type { Task } from '../types.ts'
import { getOpenEarlier } from './open-earlier.ts'

export type DaySection = {
  dateKey: string
  isToday: boolean
  isPast: boolean
  /** Still to do, plus tasks checked off a moment ago that have not folded yet. */
  open: Task[]
  done: Task[]
  /** Only filled for today. */
  openEarlier: Task[]
}

type Options = {
  tasks: Task[]
  weekStart: Date
  todayKey: string
  habitTaskIds: ReadonlySet<string> | null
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

/** What each day of the visible week shows. Every task appears exactly once. */
export function buildWeekSections({
  tasks, weekStart, todayKey, habitTaskIds, foldingIds,
}: Options): DaySection[] {
  const keys = getWeekDays(weekStart).map(formatDate)
  const openEarlier = keys.includes(todayKey) ? getOpenEarlier(tasks, { todayKey, habitTaskIds }) : []
  const waiting = new Set(openEarlier.map(t => t.id))

  return keys.map(dateKey => ({
    dateKey,
    isToday: dateKey === todayKey,
    isPast: dateKey < todayKey,
    ...split(tasks.filter(t => t.date === dateKey && !waiting.has(t.id)), foldingIds),
    openEarlier: dateKey === todayKey ? openEarlier : [],
  }))
}

export function splitBacklog(tasks: Task[], foldingIds: ReadonlySet<string>) {
  return split(tasks.filter(t => t.date === null), foldingIds)
}
