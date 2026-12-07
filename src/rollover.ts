import type { Task } from './types'
import { formatDate } from './dates.ts'

type FindOverdueOptions = {
  /** Local date key, defaults to today. */
  today?: string
  /** Habit occurrences and habit base tasks, which must not roll over. */
  skipTaskIds?: ReadonlySet<string>
}

/**
 * Tasks to move onto today.
 *
 * Recurring tasks (legacy `recurrence`) and habit tasks are skipped: the app
 * already generates today's occurrence for them, so rolling yesterday's
 * occurrence forward would duplicate it. A missed occurrence stays on its day.
 */
export function findOverdueTasks(tasks: Task[], options: FindOverdueOptions = {}): Task[] {
  const today = options.today ?? formatDate(new Date())
  const skip = options.skipTaskIds ?? new Set<string>()
  return tasks.filter(
    t => t.date !== null &&
         t.date < today &&
         !t.done &&
         t.last_rolled_over_at !== today &&
         !t.recurrence &&
         !skip.has(t.id),
  )
}
