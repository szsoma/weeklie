import { formatDate, getWeekStart } from '../dates'
import { useStore } from '../store'
import { focusCaptureInput, focusColumn } from './keyboard'

export function goToToday(): void {
  const today = new Date()
  const { currentWeekStart, setCurrentWeekStart } = useStore.getState()
  const thisWeek = getWeekStart(today)
  if (formatDate(currentWeekStart) !== formatDate(thisWeek)) void setCurrentWeekStart(thisWeek)
  focusColumn(formatDate(today))
}

/** Points the input bar at a day, for the next task only. */
export function addTaskTo(day: string): void {
  useStore.getState().setCaptureDay(day)
  focusCaptureInput()
}
