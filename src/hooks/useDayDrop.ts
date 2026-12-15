import { useDndContext, useDroppable } from '@dnd-kit/core'
import type { DaySection } from '../lib/week-sections'
import { useStore } from '../store'
import { useToday } from './useToday'
import { formatDate, getWeekStart, parseDateKey } from '../dates'

/** Makes a day accept drops, and tells whether a task is about to land on it. */
export function useDayDrop({ dateKey, isPast }: DaySection) {
  const captureTarget = useStore((s) => s.captureTarget)
  const weekStart = useStore((s) => s.currentWeekStart)
  const thisWeekShown = formatDate(weekStart) === formatDate(getWeekStart(parseDateKey(useToday())))
  const { setNodeRef } = useDroppable({
    id: `day-${dateKey}`,
    // A task dropped on a past day would go straight to "still open".
    data: { date: dateKey, blocked: isPast && thisWeekShown },
  })
  const { active, over } = useDndContext()
  const isTarget = active ? over?.data.current?.date === dateKey : captureTarget === dateKey
  return { setNodeRef, isTarget }
}
