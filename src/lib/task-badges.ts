import type { Task } from '../types.ts'

export type RolloverBadge = { label: string; title: string; chronic: boolean }

/** Same threshold as the review's "Still relevant?" nudge. */
const CHRONIC_ROLLOVERS = 3

/** Badge for an open task that rollover has moved forward at least once. */
export function getRolloverBadge(
  task: Pick<Task, 'done' | 'rolled_over_count'>,
): RolloverBadge | null {
  const count = task.rolled_over_count
  if (task.done || count <= 0) return null
  return {
    label: `↻${count}`,
    title: `Moved forward ${count} time${count === 1 ? '' : 's'}`,
    chronic: count >= CHRONIC_ROLLOVERS,
  }
}
