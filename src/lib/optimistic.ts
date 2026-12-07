import type { DayCheckin, Task } from '../types'

/**
 * Undo one failed optimistic write without clobbering writes made after it.
 * A field is restored only if it still holds the value this write applied.
 */
export function revertFields<T extends object>(current: T, previous: T, applied: Partial<T>): T {
  const next = { ...current }
  for (const key of Object.keys(applied) as Array<keyof T>) {
    if (Object.is(current[key], applied[key])) next[key] = previous[key]
  }
  return next
}

export function revertTaskUpdate(tasks: Task[], previous: Task, applied: Partial<Task>): Task[] {
  return tasks.map(t => (t.id === previous.id ? revertFields(t, previous, applied) : t))
}

export function restoreDeletedTask(tasks: Task[], previous: Task): Task[] {
  return tasks.some(t => t.id === previous.id) ? tasks : [...tasks, previous]
}

export function revertDayCheckin(
  checkins: DayCheckin[],
  date: string,
  previous: DayCheckin | undefined,
  applied: Partial<DayCheckin>,
): DayCheckin[] {
  const current = checkins.find(c => c.date === date)
  if (!current) return previous ? [...checkins, previous] : checkins
  if (!previous) {
    // Only drop our own placeholder; a real row means a newer write succeeded.
    return current.id.startsWith('pending-') ? checkins.filter(c => c.date !== date) : checkins
  }
  return checkins.map(c => (c.date === date ? revertFields(c, previous, applied) : c))
}
