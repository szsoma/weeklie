import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { addDays, format } from 'date-fns'
import { formatDate, getWeekId, parseDateKey } from '../dates'
import { useCalendarEvents } from '../hooks/useCalendarEvents'
import { useDayDrop } from '../hooks/useDayDrop'
import { useToday } from '../hooks/useToday'
import { useWeekSections } from '../hooks/useWeekSections'
import { addTaskTo } from '../lib/navigation'
import type { CalendarEvent } from '../lib/calendar-feed'
import type { DaySection } from '../lib/week-sections'
import { useStore } from '../store'
import BacklogList from './BacklogList'
import CaptureBar from './CaptureBar'
import DayEvents from './DayEvents'
import { ChevronRightIcon } from './icons'
import OpenEarlier from './OpenEarlier'
import TaskList from './TaskList'

/** Phone and tablet: one scrolling list for the week, today first. */
export default function WeekFlow() {
  const sections = useWeekSections()
  const events = useCalendarEvents(useStore((s) => s.currentWeekStart))
  const setWrapUpOpen = useStore((s) => s.setWrapUpOpen)
  const setPlanOpen = useStore((s) => s.setPlanOpen)
  const intention = useStore((s) => s.reviews.find((r) => r.week_id === getWeekId(s.currentWeekStart))?.intention?.trim() ?? '')
  const [earlierOpen, setEarlierOpen] = useState(false)
  const thisWeekShown = sections.some((day) => day.isToday)
  const earlier = thisWeekShown ? sections.filter((day) => day.isPast) : []
  const rest = sections.slice(earlier.length)
  const earlierDone = earlier.reduce((sum, day) => sum + day.done.length, 0)

  return (
    <>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-[680px] px-4 pb-28">
          {intention ? (
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              aria-label={`This week's aim: ${intention}. Change it`}
              className="mt-1 mb-2 block w-full px-1 py-2 text-left text-[15px] text-muted"
            >
              {intention}
            </button>
          ) : sections.some((day) => !day.isPast) && (
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              className="mt-2 mb-2 grid w-full gap-1 rounded-2xl border border-dashed border-faint px-4 py-3.5 text-left"
            >
              <span className="text-[16px] font-semibold">Plan the week</span>
              <span className="text-[14px] text-muted">Pick what matters and give backlog tasks a day.</span>
            </button>
          )}
          {earlier.length > 0 && (
            <button
              type="button"
              aria-expanded={earlierOpen}
              onClick={() => setEarlierOpen(!earlierOpen)}
              className="flex h-11 w-full items-center gap-2 px-1 text-[14px] text-muted"
            >
              <ChevronRightIcon className={`size-3.5 transition-transform ${earlierOpen ? 'rotate-90' : ''}`} />
              Earlier this week
              <span className="ml-auto text-[13px] text-faint tabular-nums">{earlierDone} done</span>
            </button>
          )}
          {earlierOpen && earlier.map((day) => <Day key={day.dateKey} section={day} events={events.get(day.dateKey)} />)}
          {rest.map((day) => <Day key={day.dateKey} section={day} events={events.get(day.dateKey)} />)}
          <button
            type="button"
            onClick={() => setWrapUpOpen(true)}
            className="mt-5 grid w-full gap-1 rounded-2xl border border-dashed border-faint px-4 py-3.5 text-left"
          >
            <span className="text-[16px] font-semibold">Wrap up the week</span>
            <span className="text-[14px] text-muted">See what got done and decide where the rest goes.</span>
          </button>
          <Backlog />
        </div>
      </main>
      <div data-dock className="pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-bg from-40% to-transparent px-3 pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
        <div className="pointer-events-auto mx-auto flex max-w-[656px]"><CaptureBar board={false} /></div>
      </div>
    </>
  )
}

function Day({ section, events }: { section: DaySection; events: CalendarEvent[] | undefined }) {
  const { dateKey, isToday, isPast, open, done, openEarlier } = section
  const setFocusedColumn = useStore((s) => s.setFocusedColumn)
  const todayKey = useToday()
  const { setNodeRef, isTarget } = useDayDrop(section)
  const date = parseDateKey(dateKey)
  const isTomorrow = dateKey === formatDate(addDays(parseDateKey(todayKey), 1))
  const name = isToday ? 'Today' : isTomorrow ? 'Tomorrow' : format(date, 'EEEE')
  const targetClass = isTarget ? 'rounded-2xl outline-2 outline-offset-4 outline-accent' : ''

  if (!isToday && open.length + done.length === 0 && !events?.length) {
    const label = <span><b className="mr-2 text-[16px] font-semibold text-ink">{name}</b>{format(date, 'MMM d')}</span>
    const className = `mt-2 flex min-h-12 w-full items-center justify-between border-b border-rule px-1 text-left text-[14px] text-faint ${targetClass}`
    return isPast ? (
      <div ref={setNodeRef} data-column-id={dateKey} className={className}>{label}</div>
    ) : (
      <button
        ref={setNodeRef}
        type="button"
        data-column-id={dateKey}
        aria-label={`${name}, nothing planned. Add a task`}
        onClick={() => addTaskTo(dateKey)}
        className={className}
      >
        {label}
        <span className="font-semibold text-accent">+ Add</span>
      </button>
    )
  }

  return (
    <section
      ref={setNodeRef}
      data-column-id={dateKey}
      aria-label={format(date, 'EEEE, MMMM d')}
      tabIndex={-1}
      onFocus={() => setFocusedColumn(dateKey)}
      className={`mt-4 outline-none ${targetClass}`}
    >
      <header className="flex items-baseline gap-2.5 px-1 pt-1 pb-2.5">
        <h2 className={`text-[18px] font-semibold tracking-[-0.015em] ${isToday ? 'text-accent' : ''}`}>
          {name}
        </h2>
        <span className="text-[14px] text-muted">
          {format(date, isToday || isTomorrow ? 'EEE, MMM d' : 'MMM d')}
        </span>
        {!isPast && !isToday && (
          <button
            type="button"
            aria-label={`Add a task to ${name}`}
            onClick={() => addTaskTo(dateKey)}
            className="-my-2 ml-auto h-11 px-1 text-[14px] font-semibold text-accent"
          >
            + Add
          </button>
        )}
      </header>
      <DayEvents events={events} className="mb-2.5 px-1" />
      {openEarlier.length > 0 && (
        <div className="mb-3"><OpenEarlier tasks={openEarlier} inlineDetails /></div>
      )}
      <TaskList
        id={`day-${dateKey}`}
        open={open}
        done={done}
        showDone={isPast}
        emptyText={!isToday ? undefined : done.length > 0 ? 'Nothing left for today.' : openEarlier.length > 0 ? undefined : 'Nothing planned for today.'}
        inlineDetails
      />
    </section>
  )
}

function Backlog() {
  const count = useStore((s) => s.tasks.filter((task) => task.date === null && !task.done).length)
  const [open, setOpen] = useState(true)
  const { setNodeRef, isOver } = useDroppable({ id: 'backlog', data: { date: null } })

  return (
    <section
      ref={setNodeRef}
      data-column-id="backlog"
      aria-label="Backlog"
      tabIndex={-1}
      className={`mt-7 outline-none ${isOver ? 'rounded-2xl outline-2! outline-offset-4 outline-accent!' : ''}`}
    >
      <BacklogList
        collapsed={!open}
        onFind={() => setOpen(true)}
        headerClassName="flex items-center gap-3 px-1 pb-2.5"
        header={(
          <h2>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex h-11 items-center gap-2 text-[18px] font-semibold tracking-[-0.015em]"
            >
              <ChevronRightIcon className={`size-4 transition-transform ${open ? 'rotate-90' : ''}`} />
              Backlog
              <span className="text-[14px] font-normal tracking-normal text-muted tabular-nums">{count}</span>
            </button>
          </h2>
        )}
      />
    </section>
  )
}
