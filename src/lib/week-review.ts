import { addWeeks } from 'date-fns'
import { formatDate, getWeekDays } from '../dates.ts'
import type { Task, TaskEvent } from '../types'

export type WeekReviewStats = {
  weekTasks: Task[]
  completed: Task[]
  rolledOver: Task[]
  completedTaskIds: string[]
  rolledOverTaskIds: string[]
}

/** Events store UTC timestamps; the review groups them by the user's local day. */
function localDateKey(timestamp: string): string {
  return formatDate(new Date(timestamp))
}

export function computeWeekReviewStats(
  tasks: Task[],
  events: TaskEvent[],
  weekStart: Date,
): WeekReviewStats {
  const weekDateKeys = new Set(getWeekDays(weekStart).map(formatDate))
  const weekTasks = tasks.filter(t => t.date !== null && weekDateKeys.has(t.date))
  const completed = weekTasks.filter(t => t.done)

  const rolledOverIds = new Set(
    events
      .filter(e => e.type === 'rolled-over' && weekDateKeys.has(localDateKey(e.created_at)))
      .map(e => e.task_id),
  )
  const rolledOver = tasks.filter(t => rolledOverIds.has(t.id))

  return {
    weekTasks,
    completed,
    rolledOver,
    completedTaskIds: completed.map(t => t.id),
    rolledOverTaskIds: rolledOver.map(t => t.id),
  }
}

export function getNextWeekStartKey(weekStart: Date): string {
  return formatDate(addWeeks(weekStart, 1))
}
