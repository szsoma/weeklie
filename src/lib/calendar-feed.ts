// Read-only events from an iCalendar (.ics) feed, for showing beside tasks.
import ICAL from 'ical.js'
import { addDays } from 'date-fns'
import { formatDate } from '../dates.ts'

export type CalendarEvent = {
  id: string
  title: string
  dateKey: string
  /** "09:30" on the day a timed event starts; null for all-day events and later days of long ones. */
  time: string | null
}

/** Stops a broken or endless rule from hanging the page. */
const MAX_OCCURRENCES = 5000

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`
const dateOnly = (time: ICAL.Time) => new Date(time.year, time.month - 1, time.day)

function addOccurrence(
  out: CalendarEvent[],
  id: string,
  title: string,
  start: ICAL.Time,
  end: ICAL.Time | null,
  rangeStart: Date,
  rangeEnd: Date,
) {
  if (start.isDate) {
    const first = dateOnly(start)
    // An all-day end date is exclusive.
    const last = end && end.isDate ? addDays(dateOnly(end), -1) : first
    for (let day = first; day <= last && day < rangeEnd; day = addDays(day, 1)) {
      if (day >= rangeStart) out.push({ id: `${id}@${formatDate(day)}`, title, dateKey: formatDate(day), time: null })
    }
    return
  }
  const startsAt = start.toJSDate()
  const endsAt = end ? end.toJSDate() : startsAt
  if (endsAt < rangeStart || startsAt >= rangeEnd) return
  const firstDay = new Date(startsAt.getFullYear(), startsAt.getMonth(), startsAt.getDate())
  for (let day = firstDay; day < rangeEnd; day = addDays(day, 1)) {
    const isFirst = day.getTime() === firstDay.getTime()
    // A timed event that ends exactly at midnight does not spill into the next day.
    if (!isFirst && day >= endsAt) break
    if (day >= rangeStart) {
      out.push({ id: `${id}@${formatDate(day)}`, title, dateKey: formatDate(day), time: isFirst ? hhmm(startsAt) : null })
    }
  }
}

/**
 * Every event that touches [rangeStart, rangeEnd), in local days, with
 * repeating events expanded. Throws on text that is not iCalendar.
 */
export function eventsInRange(icsText: string, rangeStart: Date, rangeEnd: Date): CalendarEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(icsText))
  for (const zone of calendar.getAllSubcomponents('vtimezone')) {
    ICAL.TimezoneService.register(zone)
  }

  const masters = new Map<string, ICAL.Event>()
  const exceptions: ICAL.Event[] = []
  for (const component of calendar.getAllSubcomponents('vevent')) {
    if (component.getFirstPropertyValue('status') === 'CANCELLED') continue
    const event = new ICAL.Event(component)
    if (!event.startDate) continue
    if (event.isRecurrenceException()) exceptions.push(event)
    else masters.set(event.uid ?? `${masters.size}`, event)
  }
  for (const exception of exceptions) {
    const master = masters.get(exception.uid)
    if (master) master.relateException(exception)
    else masters.set(`${exception.uid}-${exception.recurrenceId}`, exception)
  }

  const end = ICAL.Time.fromJSDate(rangeEnd, false)
  const out: CalendarEvent[] = []
  for (const [uid, event] of masters) {
    if (!event.isRecurring()) {
      addOccurrence(out, uid, event.summary || 'Busy', event.startDate, event.endDate, rangeStart, rangeEnd)
      continue
    }
    const iterator = event.iterator()
    for (let i = 0, next = iterator.next(); next && i < MAX_OCCURRENCES; i++, next = iterator.next()) {
      if (next.compare(end) >= 0) break
      const details = event.getOccurrenceDetails(next)
      if (details.item.component.getFirstPropertyValue('status') === 'CANCELLED') continue
      addOccurrence(
        out,
        `${uid}#${next.toString()}`,
        details.item.summary || 'Busy',
        details.startDate,
        details.endDate,
        rangeStart,
        rangeEnd,
      )
    }
  }

  return out.sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
    || (a.time === null ? -1 : 0) - (b.time === null ? -1 : 0)
    || (a.time ?? '').localeCompare(b.time ?? '')
    || a.title.localeCompare(b.title))
}
