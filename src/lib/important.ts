import type { Task } from '../types.ts'

/**
 * Importance reuses the old `color` column, so no migration is needed. Tasks
 * still stored as orange, yellow or green keep that value but show no mark.
 */
export const IMPORTANT_COLOR = 'red'

export function isImportant(task: Pick<Task, 'color'>): boolean {
  return task.color === IMPORTANT_COLOR
}
