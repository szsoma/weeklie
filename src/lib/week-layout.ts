/**
 * Mobile only: an empty day already behind us takes space without telling the
 * user anything. Date keys are yyyy-MM-dd, so string order is date order.
 */
export function shouldCollapseDay(
  dateKey: string,
  todayKey: string,
  visibleTaskCount: number,
): boolean {
  return dateKey < todayKey && visibleTaskCount === 0
}
