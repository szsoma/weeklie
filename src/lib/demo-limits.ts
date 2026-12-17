import type { Task } from '../types'

const TASKS_PER_DAY = 3
export const SAMPLE_ID_PREFIX = 'sample-'

/** Why the demo won't take another task on this day, or null if it will.
 * A nudge to sign up, not a security control: the demo runs in the browser. */
export function demoLimitMessage(
  tasks: Pick<Task, 'id' | 'date' | 'deleted_at'>[],
  date: string | null,
): string | null {
  const count = tasks.filter((task) =>
    task.date === date && !task.deleted_at && !task.id.startsWith(SAMPLE_ID_PREFIX),
  ).length
  if (count < TASKS_PER_DAY) return null
  return date === null
    ? `The demo holds ${TASKS_PER_DAY} backlog tasks`
    : `The demo holds ${TASKS_PER_DAY} tasks a day`
}
