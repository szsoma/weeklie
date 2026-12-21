import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDate, formatWeekLabel, getWeekId, nextWeek } from '../dates'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useToday } from '../hooks/useToday'
import { calculateReviewStreak, isCompletedReview } from '../lib/streak'
import { computeWeekReviewStats } from '../lib/week-review'
import { getWeekFocus } from '../lib/week-focus'
import { getNextWeekDate, getWrapUpOpen } from '../lib/wrap-up'
import { useStore } from '../store'
import type { WeekReview } from '../types'
import { CloseIcon } from './icons'
import { DecisionList } from './OpenEarlier'

/** Ends a week: what got done, where the rest goes, and a short note. */
export default function WrapUp() {
  const open = useStore((s) => s.wrapUpOpen)
  return open ? <WrapUpDialog /> : null
}

function WrapUpDialog() {
  const tasks = useStore((s) => s.tasks)
  const reviews = useStore((s) => s.reviews)
  const habitTaskIds = useStore((s) => s.habitTaskIds)
  const weekStart = useStore((s) => s.currentWeekStart)
  const saveReview = useStore((s) => s.saveReview)
  const saveIntention = useStore((s) => s.saveIntention)
  const carryTasks = useStore((s) => s.carryTasks)
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart)
  const setWrapUpOpen = useStore((s) => s.setWrapUpOpen)
  const openPlan = useStore((s) => s.openPlan)
  const todayKey = useToday()

  const weekId = getWeekId(weekStart)
  const existing = reviews.find((review) => review.week_id === weekId)
  const [savedFocus] = useState(() => getWeekFocus(reviews, nextWeek(weekStart)) ?? '')
  // Kept outside the dialog, so closing it by accident loses nothing.
  const storedDraft = useStore((s) => s.wrapUpDraft)
  const setWrapUpDraft = useStore((s) => s.setWrapUpDraft)
  const draft = storedDraft?.weekId === weekId ? storedDraft : {
    weekId, reflection: existing?.reflection ?? '', focus: savedFocus,
  }
  const { reflection, focus } = draft
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'error'>('idle')
  // Fixed when wrap-up opens: moving unfinished tasks away would otherwise
  // turn "4 of 9" into "4 of 4".
  const [totals] = useState(() => {
    const { completedTaskIds, weekTasks } = computeWeekReviewStats(tasks, [], weekStart)
    return { completedTaskIds, done: completedTaskIds.length, planned: weekTasks.length }
  })
  const stillOpen = useMemo(
    () => getWrapUpOpen(tasks, { weekStart, todayKey, habitTaskIds }),
    [tasks, weekStart, todayKey, habitTaskIds],
  )
  const [hadOpen] = useState(stillOpen.length > 0)

  // Counts this week as wrapped up, because that is what gets saved. Until it
  // is saved, show only the weeks already earned.
  const streak = calculateReviewStreak(reviews.filter(isCompletedReview).map((review) => review.week_id), weekStart)
  const shownStreak = existing && isCompletedReview(existing) ? streak : streak - 1

  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, true)
  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => returnTo?.focus()
  }, [])

  const close = () => {
    if (saveState !== 'saving') setWrapUpOpen(false)
  }

  // On the document, because focus leaves the dialog when the focused button is
  // disabled while saving, or disappears with the task it moved.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      if (saveState !== 'saving') setWrapUpOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [saveState, setWrapUpOpen])

  const save = async (planNextWeek: boolean) => {
    const now = new Date().toISOString()
    // Read now, so that tasks moved during wrap-up are counted as moved.
    const { tasks: latestTasks, events } = useStore.getState()
    const { rolledOverTaskIds } = computeWeekReviewStats(latestTasks, events, weekStart)
    const review: WeekReview = {
      week_id: weekId,
      completed_count: totals.done,
      planned_count: totals.planned,
      rolled_over_count: rolledOverTaskIds.length,
      reflection,
      intention: existing?.intention ?? null,
      viewed_at: now,
      reviewed_at: now,
      streak,
      completed_task_ids: totals.completedTaskIds,
      rolled_over_task_ids: rolledOverTaskIds,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    }
    setSaveState('saving')
    if (!await saveReview(review)) {
      setSaveState('error')
      return
    }
    if (focus.trim() !== savedFocus && !await saveIntention(nextWeek(weekStart), focus)) {
      setSaveState('error')
      return
    }
    setWrapUpDraft(null)
    setWrapUpOpen(false)
    if (planNextWeek) {
      await setCurrentWeekStart(nextWeek(weekStart))
      openPlan()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center"
      onMouseDown={close}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Wrap up the week"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        className="grid max-h-[92dvh] w-full max-w-[560px] gap-5 overflow-y-auto overscroll-contain rounded-t-3xl bg-bg px-5 shadow-2xl ring-1 ring-rule pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] outline-none lg:rounded-3xl lg:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-medium text-muted">{formatWeekLabel(weekStart)}</p>
            <h2 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">Wrap up the week</h2>
          </div>
          <button type="button" aria-label="Close" disabled={saveState === 'saving'} onClick={close} className="icon-btn -mr-2">
            <CloseIcon className="size-5" />
          </button>
        </div>

        <div className="grid gap-3 rounded-2xl bg-surface p-4 ring-1 ring-rule">
          {totals.planned === 0 ? (
            <p className="text-[15px] text-muted">No tasks were planned this week.</p>
          ) : (
            <>
              <p className="flex items-baseline gap-2 text-[15px] text-muted">
                <span className="text-[36px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums">{totals.done}</span>
                of {totals.planned} tasks done
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-rule">
                <div className="h-full rounded-full bg-accent" style={{ width: `${(totals.done / totals.planned) * 100}%` }} />
              </div>
            </>
          )}
          {shownStreak > 0 && (
            <p className="text-[14px] text-muted">
              {shownStreak} {shownStreak === 1 ? 'week' : 'weeks'} wrapped up in a row
            </p>
          )}
        </div>

        {hadOpen && (
          <section aria-label="Still open" className="text-[15px]">
            <h3 className="font-semibold">Still open</h3>
            {stillOpen.length > 0 ? (
              <>
                <p className="mb-1 text-[14px] text-muted">Anything you leave waits at the top of today.</p>
                <DecisionList
                  tasks={stillOpen}
                  keepLabel="Next week"
                  onKeep={(task) => {
                    void carryTasks([task.id], getNextWeekDate(task.date ?? formatDate(weekStart), weekStart, todayKey))
                  }}
                />
              </>
            ) : (
              <p className="text-[14px] text-muted">All sorted.</p>
            )}
          </section>
        )}

        <label className="grid gap-2 text-[15px] font-semibold">
          What matters most next week?
          <input
            value={focus}
            maxLength={120}
            onChange={(event) => setWrapUpDraft({ ...draft, focus: event.target.value })}
            placeholder="One thing, like “launch the new homepage”"
            name="next-week-focus"
            autoComplete="off"
            className="field bg-surface! font-normal ring-1 ring-rule"
          />
        </label>

        <label className="grid gap-2 text-[15px] font-semibold">
          Anything to remember?
          <textarea
            rows={3}
            value={reflection}
            onChange={(event) => setWrapUpDraft({ ...draft, reflection: event.target.value })}
            placeholder="How did the week go? What would you change?"
            name="reflection"
            className="field resize-y bg-surface! font-normal ring-1 ring-rule"
          />
        </label>

        {saveState === 'error' && (
          <p role="alert" className="text-[14px] text-warn">
            Couldn't save. Check your connection and try again.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={saveState === 'saving'} onClick={() => { void save(true) }} className="primary-btn flex-[2_1_15rem]">
            {saveState === 'saving' ? 'Saving…' : 'Save and plan next week'}
          </button>
          <button type="button" disabled={saveState === 'saving'} onClick={() => { void save(false) }} className="secondary-btn flex-[1_1_6rem]">
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
