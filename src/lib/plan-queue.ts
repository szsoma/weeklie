import type { Task } from '../types.ts'
import { getOpenEarlier } from './open-earlier.ts'

export type PlanItem = { task: Task; source: 'earlier' | 'backlog' }

type Options = {
  todayKey: string
  habitTaskIds: ReadonlySet<string> | null
  /** Plan only these tasks (from Stats' "Plan it"). */
  only?: string[]
}

/**
 * What Plan mode asks about: leftovers first, in the same order as "Still
 * open from earlier", then the backlog in its own order. Repeating tasks are
 * left out, as they are from the leftovers.
 */
export function buildPlanQueue(tasks: Task[], { todayKey, habitTaskIds, only }: Options): PlanItem[] {
  const live = tasks.filter((task) => !task.deleted_at && (!only || only.includes(task.id)))
  const earlier = getOpenEarlier(live, { todayKey, habitTaskIds })
  const backlog = live
    .filter((task) => task.date === null && !task.done && !habitTaskIds?.has(task.id))
    .sort((a, b) => a.order - b.order)
  return [
    ...earlier.map((task) => ({ task, source: 'earlier' as const })),
    ...backlog.map((task) => ({ task, source: 'backlog' as const })),
  ]
}

/** Open tasks on each of the given days. */
export function countByDay(tasks: Task[], days: string[]): Record<string, number> {
  const counts = Object.fromEntries(days.map((day) => [day, 0]))
  for (const task of tasks) {
    if (task.date !== null && task.date in counts && !task.done && !task.deleted_at) counts[task.date] += 1
  }
  return counts
}
