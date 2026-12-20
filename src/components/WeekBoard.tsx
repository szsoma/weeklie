import { format } from 'date-fns'
import { parseDateKey } from '../dates'
import { useCalendarEvents } from '../hooks/useCalendarEvents'
import { useDayDrop } from '../hooks/useDayDrop'
import { useWeekSections } from '../hooks/useWeekSections'
import { focusNeighborColumn } from '../lib/keyboard'
import { addTaskTo } from '../lib/navigation'
import type { CalendarEvent } from '../lib/calendar-feed'
import type { DaySection } from '../lib/week-sections'
import { useStore } from '../store'
import BacklogPopover from './BacklogPopover'
import CaptureBar from './CaptureBar'
import DayEvents from './DayEvents'
import { PlusIcon } from './icons'
import OpenEarlier from './OpenEarlier'
import TaskList from './TaskList'
import TaskPanel from './TaskPanel'

/** Desktop: the whole week on one screen, with the weekend sharing a column. */
export default function WeekBoard() {
  const sections = useWeekSections()
  const events = useCalendarEvents(useStore((s) => s.currentWeekStart))
  const weekdays = sections.slice(0, 5)
  const weekend = sections.slice(5)
  const columnWidths = [...weekdays.map((day) => day.isToday), weekend.some((day) => day.isToday)]
    .map((isToday) => `minmax(0, ${isToday ? 1.45 : 1}fr)`)
    .join(' ')

  return (
    <>
      <main className="grid min-h-0 flex-1 gap-2 px-4 pb-4" style={{ gridTemplateColumns: columnWidths }}>
        {weekdays.map((section) => <DayColumn key={section.dateKey} section={section} events={events.get(section.dateKey)} />)}
        <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          {weekend.map((section) => <DayColumn key={section.dateKey} section={section} events={events.get(section.dateKey)} />)}
        </div>
      </main>
      <div data-dock className="mx-auto flex w-full max-w-[824px] flex-none gap-2 px-8 pb-5">
        <BacklogPopover />
        <CaptureBar board />
      </div>
      <TaskPanel />
    </>
  )
}

function emptyText({ isToday, done, openEarlier }: DaySection): string | undefined {
  if (!isToday) return undefined
  if (done.length > 0) return 'Nothing left for today.'
  return openEarlier.length > 0 ? undefined : 'Nothing planned for today.'
}

function DayColumn({ section, events }: { section: DaySection; events: CalendarEvent[] | undefined }) {
  const { dateKey, isToday, isPast, open, done, openEarlier } = section
  const setFocusedColumn = useStore((s) => s.setFocusedColumn)
  const { setNodeRef, isTarget } = useDayDrop(section)
  const date = parseDateKey(dateKey)

  return (
    <section
      ref={setNodeRef}
      data-column-id={dateKey}
      aria-label={format(date, 'EEEE, MMMM d')}
      tabIndex={0}
      onFocus={() => setFocusedColumn(dateKey)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' && !isPast) addTaskTo(dateKey)
        else if (event.key === 'ArrowLeft') focusNeighborColumn(dateKey, -1)
        else if (event.key === 'ArrowRight') focusNeighborColumn(dateKey, 1)
        else if (event.key === 'ArrowDown') event.currentTarget.querySelector<HTMLElement>('[data-task-id]')?.focus()
        else return
        event.preventDefault()
      }}
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[14px] transition-[box-shadow,background-color] ${
        isTarget ? 'bg-accent-soft ring-2 ring-accent'
          : isToday ? 'bg-surface ring-2 ring-accent'
            : isPast ? 'ring-1 ring-rule' : 'bg-surface ring-1 ring-rule'
      }`}
    >
      <header className="flex min-h-12 flex-none items-center gap-1.5 pt-1.5 pr-2 pl-3.5">
        <h2 className={`truncate text-[15px] font-semibold ${isPast ? 'text-muted' : ''}`}>
          {format(date, 'EEE')}
        </h2>
        <span className="text-[14px] text-muted tabular-nums">{format(date, 'd')}</span>
        {isToday && <span className="ml-auto text-[13px] font-semibold text-accent">Today</span>}
        {!isPast && (
          <button
            type="button"
            aria-label={`Add a task to ${format(date, 'EEEE')}`}
            onClick={() => addTaskTo(dateKey)}
            className={`grid size-8 flex-none place-items-center rounded-[10px] text-faint transition-colors hover:bg-ink/[0.06] hover:text-ink ${
              isToday ? '' : 'ml-auto'
            }`}
          >
            <PlusIcon className="size-4" />
          </button>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3">
        <DayEvents events={events} className={`mb-1.5 px-2.5 ${isPast ? 'opacity-60' : ''}`} />
        {openEarlier.length > 0 && (
          <div className="mx-1 mb-2"><OpenEarlier tasks={openEarlier} inlineDetails={false} /></div>
        )}
        <TaskList
          id={`day-${dateKey}`}
          open={open}
          done={done}
          showDone={isPast}
          emptyText={emptyText(section)}
          inlineDetails={false}
          dense
        />
      </div>
    </section>
  )
}
