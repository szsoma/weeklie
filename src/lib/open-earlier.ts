import type { Task } from '../types.ts'

type Options = {
  todayKey: string
  /** Null until it is known which tasks repeat. */
  habitTaskIds: ReadonlySet<string> | null
}

/**
 * Unfinished tasks from before today, for Plan mode and wrap-up to ask about.
 *
 * Repeating tasks are left out: the app already creates their next occurrence,
 * so asking about a missed one would only invite duplicates. Until we know
 * which tasks repeat, nothing is listed rather than listing one by mistake.
 */
export function getOpenEarlier(tasks: Task[], { todayKey, habitTaskIds }: Options): Task[] {
  if (habitTaskIds === null) return []
  return tasks
    .filter(t => t.date !== null && t.date < todayKey && !t.done && !habitTaskIds.has(t.id))
    .sort((a, b) =>
      b.rolled_over_count - a.rolled_over_count ||
      (a.date as string).localeCompare(b.date as string) ||
      a.order - b.order)
}
