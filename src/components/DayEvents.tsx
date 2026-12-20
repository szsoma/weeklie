import type { CalendarEvent } from '../lib/calendar-feed'

/** Read-only events from the linked calendar, above a day's tasks. */
export default function DayEvents({ events, className = '' }: { events: CalendarEvent[] | undefined; className?: string }) {
  if (!events?.length) return null
  return (
    <ul aria-label="From your calendar" className={`grid gap-0.5 ${className}`}>
      {events.map((event) => (
        <li key={event.id} className="flex min-w-0 items-baseline gap-2 text-[13px] leading-5 text-muted">
          <span className="w-11 flex-none text-faint tabular-nums">{event.time ?? 'All day'}</span>
          <span className="min-w-0 truncate">{event.title}</span>
        </li>
      ))}
    </ul>
  )
}
