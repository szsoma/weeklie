import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { formatDate, getWeekDays, getWeekId, parseDateKey } from '../dates'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useToday } from '../hooks/useToday'
import { getEndOrderForDate } from '../lib/reorder'
import { buildPlanQueue, countByDay } from '../lib/plan-queue'
import { shortcutKey } from '../lib/shortcut-key'
import { taskTags } from '../lib/tags'
import { canMoveTo, dateForDigit } from '../lib/week-keys'
import { useStore } from '../store'
import { CloseIcon } from './icons'

/** Goes through leftovers and the backlog one task at a time. */
export default function PlanMode() {
  const plan = useStore((s) => s.plan)
  return plan ? <PlanDialog only={plan.only} /> : null
}

type Tally = { planned: number; kept: number; dropped: number }

function PlanDialog({ only }: { only?: string[] }) {
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.currentWeekStart)
  const closePlan = useStore((s) => s.closePlan)
  const moveTask = useStore((s) => s.moveTask)
  const carryTasks = useStore((s) => s.carryTasks)
  const moveTasksToBacklog = useStore((s) => s.moveTasksToBacklog)
  const deleteTask = useStore((s) => s.deleteTask)
  const todayKey = useToday()

  // Fixed when Plan mode opens, so items don't jump while you work.
  const [queue] = useState(() => buildPlanQueue(useStore.getState().tasks, {
    todayKey, habitTaskIds: useStore.getState().habitTaskIds, only,
  }))
  const [index, setIndex] = useState(0)
  const [tally, setTally] = useState<Tally>({ planned: 0, kept: 0, dropped: 0 })
  const [busy, setBusy] = useState(false)

  const weekDays = useMemo(() => getWeekDays(weekStart).map(formatDate), [weekStart])
  const counts = countByDay(tasks, weekDays)
  const item = queue[index]
  const finished = index >= queue.length

  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, true)
  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => returnTo?.focus()
  }, [])

  const next = (change: Partial<Tally>) => {
    setTally((current) => ({
      planned: current.planned + (change.planned ?? 0),
      kept: current.kept + (change.kept ?? 0),
      dropped: current.dropped + (change.dropped ?? 0),
    }))
    setIndex((current) => current + 1)
    dialogRef.current?.focus()
  }

  /** Goes on only when it was saved; the store says so when it wasn't. */
  const act = async (run: () => Promise<boolean>, change: Partial<Tally>) => {
    if (busy) return
    setBusy(true)
    let saved: boolean
    try {
      saved = await run()
    } finally {
      setBusy(false)
    }
    if (saved) next(change)
    // The button was disabled while saving, which drops the focus and with it the keys.
    else dialogRef.current?.focus()
  }

  const sendTo = (day: string) => {
    if (!item || !canMoveTo(day, weekDays, todayKey)) return
    const { task, source } = item
    void act(
      // A leftover keeps its first planned day and counts as moved, as from "Still open".
      () => source === 'earlier'
        ? carryTasks([task.id], day)
        : moveTask(task.id, day, getEndOrderForDate(useStore.getState().tasks, day)),
      { planned: 1 },
    )
  }
  const keep = () => {
    if (!item) return
    const { task, source } = item
    void act(() => source === 'earlier' ? moveTasksToBacklog([task.id]) : Promise.resolve(true), { kept: 1 })
  }
  const skip = () => { if (item && !busy) next({}) }
  // The store's delete toast offers Undo, so no confirm here.
  const letGo = () => { if (item) void act(() => deleteTask(item.task.id), { dropped: 1 }) }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Escape') {
      event.stopPropagation()
      closePlan()
      return
    }
    if (finished || (event.target as HTMLElement).tagName === 'INPUT') return
    const key = shortcutKey(event)
    const day = dateForDigit(key, weekStart)
    if (day) sendTo(day)
    else if (key === 'b') keep()
    else if (key === 's' || event.key === 'ArrowRight') skip()
    else if (key === 'x') letGo()
    else return
    event.preventDefault()
  }

  const weekNumber = getWeekId(weekStart).split('-W')[1]
  const moves = item?.task.rolled_over_count ?? 0

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onMouseDown={closePlan}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Plan the week"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
        className="grid max-h-[92dvh] w-full max-w-[600px] gap-5 overflow-y-auto overscroll-contain rounded-t-3xl bg-bg px-5 shadow-2xl ring-1 ring-rule pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] outline-none lg:rounded-3xl lg:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-medium text-muted tabular-nums">
              {finished ? 'All done' : `${index + 1} of ${queue.length}`}
            </p>
            <h2 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">Plan week {Number(weekNumber)}</h2>
          </div>
          <button type="button" aria-label="Close" title="Close (Esc)" onClick={closePlan} className="icon-btn -mr-2">
            <CloseIcon className="size-5" />
          </button>
        </div>

        {queue.length === 0 ? (
          <p className="text-[15px] text-muted">Nothing to plan: the backlog is empty and nothing is left from earlier days.</p>
        ) : finished ? (
          <p className="text-[15px] text-muted" role="status">
            Planned {tally.planned}, kept {tally.kept} in the backlog, let go of {tally.dropped}.
          </p>
        ) : (
          <>
            <div className="grid gap-1.5 rounded-2xl bg-surface p-4 ring-1 ring-rule" aria-live="polite">
              <p className="text-[13px] font-medium text-muted">
                {item.source === 'earlier'
                  ? `Left from ${format(parseDateKey(item.task.date as string), 'EEE, MMM d')}`
                  : 'From the backlog'}
                {moves > 1 && <span className="text-warn"> · moved {moves} times</span>}
              </p>
              <p className="text-[18px] leading-snug font-semibold wrap-anywhere">{item.task.title}</p>
              {item.task.note && <p className="text-[14px] text-muted wrap-anywhere">{item.task.note}</p>}
              {taskTags(item.task).length > 0 && (
                <p className="text-[13px] font-medium text-muted">{taskTags(item.task).map((tag) => `#${tag}`).join(' ')}</p>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-7" role="group" aria-label="Send to a day">
              {weekDays.map((day, i) => {
                const date = parseDateKey(day)
                const allowed = canMoveTo(day, weekDays, todayKey)
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!allowed || busy}
                    onClick={() => sendTo(day)}
                    title={allowed ? `Send to ${format(date, 'EEEE')} (${i + 1})` : 'This day has passed'}
                    className={`grid min-h-14 place-items-center rounded-xl px-1 py-2 text-center ring-1 ring-rule transition-colors enabled:hover:bg-ink/[0.06] disabled:opacity-40 ${
                      day === todayKey ? 'bg-accent-soft text-accent' : 'bg-surface'
                    }`}
                  >
                    <span className="text-[14px] font-semibold">{format(date, 'EEE')} {format(date, 'd')}</span>
                    <span className="text-[12px] text-muted tabular-nums">
                      {counts[day] === 1 ? '1 task' : `${counts[day]} tasks`}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={keep} title="Keep in the backlog (B)" className="secondary-btn flex-1">
                Backlog <kbd className="ml-1 hidden font-mono text-[12px] text-faint lg:inline">B</kbd>
              </button>
              <button type="button" disabled={busy} onClick={skip} title="Decide later (S)" className="secondary-btn flex-1">
                Skip <kbd className="ml-1 hidden font-mono text-[12px] text-faint lg:inline">S</kbd>
              </button>
              <button type="button" disabled={busy} onClick={letGo} title="Delete it; Undo is offered (X)" className="secondary-btn flex-1">
                Let go <kbd className="ml-1 hidden font-mono text-[12px] text-faint lg:inline">X</kbd>
              </button>
            </div>
            <p className="hidden text-[13px] text-faint lg:block">Press 1 to 7 to send it to Monday to Sunday.</p>
          </>
        )}

        {(finished || queue.length === 0) && (
          <button type="button" onClick={closePlan} className="primary-btn">Done</button>
        )}
      </div>
    </div>
  )
}
