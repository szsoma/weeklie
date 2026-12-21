import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { addDaysToDateKey, formatDate, formatWeekLabel, getWeekId, getWeekStart, parseDateKey, weekStartFromId } from '../dates'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useToday } from '../hooks/useToday'
import {
  doneByDay, doneByTag, doneByWeekday, finishedShare, notesArchive, slipping, trend, yearGrid,
} from '../lib/stats'
import { useStore } from '../store'
import type { Task } from '../types'
import TrendBars from './charts/TrendBars'
import WeekdayBars from './charts/WeekdayBars'
import YearGrid from './charts/YearGrid'
import { CloseIcon } from './icons'

const WEEKS = 12
/** Below this many weeks with a record, the charts would say little. */
const MIN_WEEKS = 3
const ARCHIVE_PREVIEW = 6
const DAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']

export default function StatsScreen() {
  const open = useStore((s) => s.statsOpen)
  return open ? <StatsDialog /> : null
}

function StatsDialog() {
  const tasks = useStore((s) => s.tasks)
  const reviews = useStore((s) => s.reviews)
  const weekStats = useStore((s) => s.weekStats)
  const loadWeekStats = useStore((s) => s.loadWeekStats)
  const setStatsOpen = useStore((s) => s.setStatsOpen)
  const todayKey = useToday()
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [showAllNotes, setShowAllNotes] = useState(false)
  const close = () => setStatsOpen(false)

  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, true)
  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    let live = true
    void loadWeekStats().then((loaded) => { if (live) setStatus(loaded ? 'ready' : 'failed') })
    return () => {
      live = false
      returnTo?.focus()
    }
  }, [loadWeekStats])
  const retry = async () => {
    setStatus('loading')
    setStatus(await loadWeekStats() ? 'ready' : 'failed')
  }
  // On the window, so Esc still works after the focused button goes away (Let go).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStatsOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setStatsOpen])

  const weeks = useMemo(() => trend(weekStats, reviews, WEEKS, todayKey), [weekStats, reviews, todayKey])
  const share = finishedShare(weeks)
  const knownWeeks = weeks.filter((week) => week.source !== 'none').length
  const enough = knownWeeks >= MIN_WEEKS

  const thisWeekStart = formatDate(getWeekStart(parseDateKey(todayKey)))
  const lastDay = addDaysToDateKey(thisWeekStart, -1)
  const byWeekday = doneByWeekday(tasks, weeks[0].weekStart, lastDay)
  const bestDay = byWeekday.indexOf(Math.max(...byWeekday))
  const year = parseDateKey(todayKey).getFullYear()
  const days = useMemo(() => doneByDay(tasks, year), [tasks, year])
  const grid = useMemo(() => yearGrid(days, year), [days, year])
  const yearTotal = [...days.values()].reduce((sum, count) => sum + count, 0)
  const tags = doneByTag(tasks, weeks[WEEKS - 4].weekStart, lastDay)
  const stuck = slipping(tasks, 5)
  const archive = notesArchive(reviews, getWeekId(parseDateKey(todayKey)))
  const shownArchive = showAllNotes ? archive : archive.slice(0, ARCHIVE_PREVIEW)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onMouseDown={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-title"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        className="grid max-h-[92dvh] w-full max-w-[600px] grid-cols-[minmax(0,1fr)] gap-7 overflow-y-auto overscroll-contain rounded-t-3xl bg-bg px-5 shadow-2xl ring-1 ring-rule pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] outline-none lg:max-h-[85dvh] lg:rounded-3xl lg:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="stats-title" className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">Stats</h2>
            <p className="mt-1 text-[14px] text-muted">How your weeks have gone. Only you see this.</p>
          </div>
          <button type="button" aria-label="Close" title="Close (Esc)" onClick={close} className="icon-btn -mr-2">
            <CloseIcon className="size-5" />
          </button>
        </div>

        {status === 'failed' && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4 text-[14px] text-muted ring-1 ring-rule">
            Couldn't load your weekly counts.
            <button type="button" onClick={() => void retry()} className="secondary-btn">Retry</button>
          </div>
        )}

        {enough ? (
          <Section title={`Last ${WEEKS} weeks`}>
            {share && (
              <p className="mb-4 text-[15px] text-ink">
                You finished <strong className="font-semibold">{share.percent}%</strong> of what you planned
                over {share.weeks === 1 ? 'one week' : `${share.weeks} weeks`}.
              </p>
            )}
            <div className={status === 'loading' ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <TrendBars weeks={weeks} />
            </div>
          </Section>
        ) : status !== 'failed' && (
          <p className="rounded-2xl bg-surface p-4 text-[14px] leading-relaxed text-muted ring-1 ring-rule" role="status">
            {status === 'loading'
              ? 'Loading your weeks…'
              : 'Stats fill in as your weeks end; charts appear after three. Wrap up on Sunday to add your notes.'}
          </p>
        )}

        <Section title="Keeps slipping">
          {stuck.length === 0 ? (
            <p className="text-[14px] text-muted">Nothing keeps slipping. Nice.</p>
          ) : (
            <>
              <p className="mb-3 text-[14px] text-muted">Open tasks moved to another day twice or more. Give each a day, park it, or let it go.</p>
              <ul className="grid gap-2">
                {stuck.map((task) => <SlippingRow key={task.id} task={task} todayKey={todayKey} />)}
              </ul>
            </>
          )}
        </Section>

        {enough && byWeekday.some((count) => count > 0) && (
          <Section title="Best days">
            <p className="mb-4 text-[15px] text-ink">You finish the most on <strong className="font-semibold">{DAY_NAMES[bestDay]}</strong>.</p>
            <WeekdayBars counts={byWeekday} />
            <p className="mt-2 text-[12px] text-faint">Tasks done on the day they were planned for, over the last {WEEKS} weeks.</p>
          </Section>
        )}

        {enough && (
          <Section title={`This year`}>
            <p className="mb-3 text-[15px] text-ink">
              {yearTotal === 0
                ? `Nothing finished in ${year} yet.`
                : <><strong className="font-semibold">{yearTotal}</strong> {yearTotal === 1 ? 'task' : 'tasks'} done in {year}, on {days.size} {days.size === 1 ? 'day' : 'days'}.</>}
            </p>
            <YearGrid weeks={grid.weeks} todayKey={todayKey} />
          </Section>
        )}

        {enough && tags.length > 0 && (
          <Section title="Per tag">
            <p className="mb-3 text-[14px] text-muted">Done in the last four weeks.</p>
            <TagBars tags={tags.slice(0, 8)} />
          </Section>
        )}

        <Section title="Focus and notes">
          {archive.length === 0 ? (
            <p className="text-[14px] text-muted">Each week's focus and wrap-up note will be kept here.</p>
          ) : (
            <>
              <ol className="grid gap-2">
                {shownArchive.map((week) => {
                  const start = weekStartFromId(week.weekId)
                  return (
                    <li key={week.weekId} className="rounded-2xl bg-surface p-4 ring-1 ring-rule">
                      <p className="flex flex-wrap justify-between gap-x-3 text-[13px] font-medium text-muted">
                        <span>{start ? formatWeekLabel(start) : week.weekId}</span>
                        {week.reviewed && <span className="tabular-nums">{week.done} of {week.planned} done</span>}
                      </p>
                      {week.focus && <p className="mt-1 text-[15px] font-semibold wrap-anywhere">{week.focus}</p>}
                      {week.reflection && <p className="mt-1 text-[14px] leading-relaxed text-muted whitespace-pre-line wrap-anywhere">{week.reflection}</p>}
                    </li>
                  )
                })}
              </ol>
              {archive.length > ARCHIVE_PREVIEW && (
                <button type="button" onClick={() => setShowAllNotes((value) => !value)} className="secondary-btn mt-3">
                  {showAllNotes ? 'Show fewer' : `Show all ${archive.length} weeks`}
                </button>
              )}
            </>
          )}
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13px] font-semibold text-muted">{title}</h3>
      {children}
    </section>
  )
}

function SlippingRow({ task, todayKey }: { task: Task; todayKey: string }) {
  const openPlan = useStore((s) => s.openPlan)
  const setStatsOpen = useStore((s) => s.setStatsOpen)
  const moveTasksToBacklog = useStore((s) => s.moveTasksToBacklog)
  const deleteTask = useStore((s) => s.deleteTask)
  const showToast = useStore((s) => s.showToast)
  // Plan mode asks about leftovers and the backlog; a task with a day still ahead keeps it.
  const plannable = task.date === null || task.date < todayKey
  const where = task.date === null
    ? 'In the backlog'
    : task.date < todayKey ? 'Still open from earlier' : `On ${format(parseDateKey(task.date), 'EEE, MMM d')}`

  const planIt = () => {
    setStatsOpen(false)
    openPlan([task.id])
  }
  const park = async () => {
    if (await moveTasksToBacklog([task.id])) showToast('Moved to the backlog')
  }

  return (
    <li className="grid gap-2.5 rounded-2xl bg-surface p-4 ring-1 ring-rule">
      <div>
        <p className="text-[15px] font-semibold wrap-anywhere">{task.title}</p>
        <p className="text-[13px] text-muted">
          <span className="text-warn">Moved {task.rolled_over_count} times</span> · {where}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {plannable && <button type="button" onClick={planIt} className="secondary-btn flex-1">Plan it</button>}
        {task.date !== null && <button type="button" onClick={() => void park()} className="secondary-btn flex-1">Backlog</button>}
        <button type="button" onClick={() => void deleteTask(task.id)} title="Delete it; Undo is offered" className="secondary-btn flex-1">Let go</button>
      </div>
    </li>
  )
}

function TagBars({ tags }: { tags: { tag: string; done: number }[] }) {
  const max = Math.max(1, ...tags.map((tag) => tag.done))
  return (
    <ul className="grid gap-2">
      {tags.map(({ tag, done }) => (
        <li key={tag} className="grid grid-cols-[minmax(4rem,8rem)_1fr] items-center gap-3 text-[13px]">
          <span className="truncate text-muted">#{tag}</span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-r-[4px] bg-accent" style={{ width: `calc((100% - 2.5rem) * ${done / max})` }} />
            <span className="font-medium text-ink tabular-nums">{done}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
