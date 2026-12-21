import { formatWeekLabel, formatWeekMeta, weekStartFromId } from '../dates'
import { isCompletedReview } from '../lib/streak'
import { useStore } from '../store'
import { Button, Dialog, EmptyState } from '../ui'

/** Every week that was planned or wrapped up, newest first. */
export default function PastWeeks() {
  const open = useStore((s) => s.pastWeeksOpen)
  return open ? <PastWeeksDialog /> : null
}

function PastWeeksDialog() {
  const reviews = useStore((s) => s.reviews)
  const setPastWeeksOpen = useStore((s) => s.setPastWeeksOpen)
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart)
  const close = () => setPastWeeksOpen(false)

  const weeks = reviews
    .map((review) => ({ review, start: weekStartFromId(review.week_id) }))
    .filter((week): week is { review: typeof week.review; start: Date } =>
      week.start !== null && (isCompletedReview(week.review) || Boolean(week.review.intention?.trim())))
    .sort((a, b) => b.start.getTime() - a.start.getTime())

  return (
    <Dialog open onClose={close} size="md" title="Past weeks" description="What you planned, what got done, and what you noted.">
      {weeks.length === 0 ? (
        <EmptyState title="Nothing here yet">Plan a week or wrap one up, and it shows here.</EmptyState>
      ) : (
        <ol className="grid gap-2">
          {weeks.map(({ review, start }) => {
            const wrapped = isCompletedReview(review)
            return (
              <li key={review.week_id} className="grid gap-1.5 rounded-2xl p-4 ring-1 ring-rule">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-[15px] font-semibold">{formatWeekMeta(start).split(' · ')[0]}</h3>
                  <span className="text-[14px] text-muted">{formatWeekLabel(start)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="-my-2 ml-auto"
                    onClick={() => { void setCurrentWeekStart(start); close() }}
                  >
                    Open
                  </Button>
                </div>
                {review.intention?.trim() && (
                  <p className="text-[15px]"><span className="text-muted">Focus: </span>{review.intention}</p>
                )}
                {wrapped ? (
                  <p className="text-[14px] text-muted tabular-nums">
                    {review.planned_count === 0
                      ? 'Wrapped up, nothing planned'
                      : `${review.completed_count} of ${review.planned_count} done`}
                    {review.rolled_over_count > 0 && ` · ${review.rolled_over_count} moved on`}
                  </p>
                ) : (
                  <p className="text-[14px] text-muted">Not wrapped up</p>
                )}
                {review.reflection?.trim() && (
                  <p className="text-[14px] whitespace-pre-line text-muted">{review.reflection}</p>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </Dialog>
  )
}
