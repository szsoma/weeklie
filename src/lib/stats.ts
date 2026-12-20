// Numbers for the Stats screen. Pure: everything comes from the store.
import { addDays, addWeeks } from 'date-fns'
import { formatDate, getWeekId, getWeekStart, parseDateKey } from '../dates.ts'
import type { Task, WeekReview, WeekStats } from '../types.ts'
import { taskTags } from './tags.ts'

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

type DoneTask = Pick<Task, 'date' | 'done' | 'deleted_at'>
const doneOn = (task: DoneTask): string | null =>
  task.done && !task.deleted_at && task.date && DATE_KEY.test(task.date) ? task.date : null

export type TrendWeek = {
  weekId: string
  weekStart: string
  planned: number
  done: number
  /** 'none' is drawn as a gap: nothing is known about that week. */
  source: 'snapshot' | 'review' | 'none'
}

/** The `weeks` weeks before the current one, oldest first. */
export function trend(
  weekStats: Pick<WeekStats, 'week_id' | 'planned' | 'done'>[],
  reviews: Pick<WeekReview, 'week_id' | 'completed_count' | 'planned_count' | 'reviewed_at'>[],
  weeks: number,
  todayKey: string,
): TrendWeek[] {
  const thisWeek = getWeekStart(parseDateKey(todayKey))
  const snapshots = new Map(weekStats.map((row) => [row.week_id, row]))
  const wrapUps = new Map(reviews.filter((row) => row.reviewed_at).map((row) => [row.week_id, row]))
  return Array.from({ length: weeks }, (_, i) => {
    const start = addWeeks(thisWeek, i - weeks)
    const weekId = getWeekId(start)
    const base = { weekId, weekStart: formatDate(start) }
    const snapshot = snapshots.get(weekId)
    if (snapshot) return { ...base, planned: snapshot.planned, done: snapshot.done, source: 'snapshot' as const }
    const review = wrapUps.get(weekId)
    if (review) return { ...base, planned: review.planned_count, done: review.completed_count, source: 'review' as const }
    return { ...base, planned: 0, done: 0, source: 'none' as const }
  })
}

/** Done over planned for the weeks with something planned; null when there are none. */
export function finishedShare(weeks: TrendWeek[]): { weeks: number; planned: number; done: number; percent: number } | null {
  const known = weeks.filter((week) => week.source !== 'none' && week.planned > 0)
  if (known.length === 0) return null
  const planned = known.reduce((sum, week) => sum + week.planned, 0)
  const done = known.reduce((sum, week) => sum + Math.min(week.done, week.planned), 0)
  return { weeks: known.length, planned, done, percent: Math.round((done / planned) * 100) }
}

/** Open tasks that were carried to another day at least twice, most carried first. */
export function slipping<T extends Pick<Task, 'done' | 'deleted_at' | 'rolled_over_count'>>(tasks: T[], limit: number): T[] {
  return tasks
    .filter((task) => !task.done && !task.deleted_at && task.rolled_over_count >= 2)
    .sort((a, b) => b.rolled_over_count - a.rolled_over_count)
    .slice(0, limit)
}

/** Done tasks per weekday of their day, Monday first, between two date keys (inclusive). */
export function doneByWeekday(tasks: DoneTask[], fromKey: string, toKey: string): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0]
  for (const task of tasks) {
    const date = doneOn(task)
    if (!date || date < fromKey || date > toKey) continue
    counts[(parseDateKey(date).getDay() + 6) % 7] += 1
  }
  return counts
}

export function doneByDay(tasks: DoneTask[], year: number): Map<string, number> {
  const counts = new Map<string, number>()
  const prefix = `${year}-`
  for (const task of tasks) {
    const date = doneOn(task)
    if (date?.startsWith(prefix)) counts.set(date, (counts.get(date) ?? 0) + 1)
  }
  return counts
}

export type YearDay = { date: string; count: number; level: 0 | 1 | 2 | 3 | 4; inYear: boolean }

/** Columns of Monday-to-Sunday weeks covering the year. Level 0 is none, 4 is the busiest day. */
export function yearGrid(counts: Map<string, number>, year: number): { weeks: YearDay[][]; max: number } {
  const max = Math.max(0, ...counts.values())
  const first = getWeekStart(new Date(year, 0, 1))
  const last = new Date(year, 11, 31)
  const weeks: YearDay[][] = []
  for (let start = first; start <= last; start = addWeeks(start, 1)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const day = addDays(start, i)
      const date = formatDate(day)
      const count = counts.get(date) ?? 0
      const level = count === 0 || max === 0 ? 0 : (Math.ceil((count / max) * 4) as 1 | 2 | 3 | 4)
      return { date, count, level, inYear: day.getFullYear() === year }
    }))
  }
  return { weeks, max }
}

export function doneByTag(tasks: (DoneTask & Pick<Task, 'tags'>)[], fromKey: string, toKey: string): { tag: string; done: number }[] {
  const counts = new Map<string, number>()
  for (const task of tasks) {
    const date = doneOn(task)
    if (!date || date < fromKey || date > toKey) continue
    for (const tag of new Set(taskTags(task))) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts]
    .map(([tag, done]) => ({ tag, done }))
    .sort((a, b) => b.done - a.done || a.tag.localeCompare(b.tag))
}

export type ArchiveWeek = {
  weekId: string
  focus: string | null
  reflection: string
  /** Done and planned are only known once the wrap-up was finished. */
  reviewed: boolean
  done: number
  planned: number
}

/** Weeks up to `currentWeekId` that had a focus or a finished wrap-up, newest first. */
export function notesArchive(
  reviews: Pick<WeekReview, 'week_id' | 'intention' | 'reflection' | 'reviewed_at' | 'completed_count' | 'planned_count'>[],
  currentWeekId: string,
): ArchiveWeek[] {
  return reviews
    .filter((row) => row.week_id <= currentWeekId)
    .map((row) => {
      const reviewed = Boolean(row.reviewed_at)
      return {
        weekId: row.week_id,
        focus: row.intention?.trim() || null,
        reflection: row.reflection?.trim() ?? '',
        reviewed,
        done: reviewed ? row.completed_count : 0,
        planned: reviewed ? row.planned_count : 0,
      }
    })
    .filter((week) => week.focus || week.reviewed)
    .sort((a, b) => (a.weekId < b.weekId ? 1 : -1))
}

/** "2026-W50" → "2026-12-07", the Monday of that ISO week. */
export function weekStartOfId(weekId: string): string | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekId)
  if (!match) return null
  const firstWeek = getWeekStart(new Date(Number(match[1]), 0, 4))
  return formatDate(addWeeks(firstWeek, Number(match[2]) - 1))
}

/** A round top for a value axis: 1, 2, 5 or 10 times a power of ten. */
export function niceMax(value: number): number {
  if (value <= 4) return Math.max(1, Math.ceil(value))
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((m) => m * power >= value)!
  return step * power
}
