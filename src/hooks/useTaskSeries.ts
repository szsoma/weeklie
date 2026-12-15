import { useStore } from '../store'
import type { HabitTemplate } from '../types'

/**
 * The repeat settings a task belongs to. Settings hang on the first task of a
 * series; later occurrences find them through their own record.
 */
export function useTaskSeries(taskId: string): HabitTemplate | undefined {
  return useStore((s) => {
    const occurrence = s.habitInstances.find((item) => item.task_id === taskId)
    return s.habitTemplates.find((item) =>
      item.active && (occurrence ? item.id === occurrence.habit_template_id : item.task_id === taskId))
  })
}
