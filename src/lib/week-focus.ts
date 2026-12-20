import { getWeekId } from '../dates.ts'
import type { WeekReview } from '../types.ts'

/** The one line the user chose as what matters most that week, or null. */
export function getWeekFocus(reviews: Pick<WeekReview, 'week_id' | 'intention'>[], weekStart: Date): string | null {
  const weekId = getWeekId(weekStart)
  const text = reviews.find((review) => review.week_id === weekId)?.intention?.trim()
  return text ? text : null
}
