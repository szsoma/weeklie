import { useMemo } from 'react'
import { buildWeekSections, type DaySection } from '../lib/week-sections'
import { useStore } from '../store'
import { useToday } from './useToday'

export function useWeekSections(): DaySection[] {
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.currentWeekStart)
  const foldingIds = useStore((s) => s.foldingIds)
  const todayKey = useToday()
  return useMemo(
    () => buildWeekSections({ tasks, weekStart, todayKey, foldingIds }),
    [tasks, weekStart, todayKey, foldingIds],
  )
}
