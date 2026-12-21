// Read-only events from an iCalendar (.ics) feed, for showing beside tasks.
// The app runs this in a worker, see calendar-client.ts.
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

/** Every event that touches [rangeStart, rangeEnd), in local days, with repeating events expanded. */
export type ReadFeed = (rangeStart: Date, rangeEnd: Date) => CalendarEvent[]

/** A daily event since 1900 stays under this. */
const MAX_OCCURRENCES = 50_000
const DAY_MS = 24 * 60 * 60 * 1000

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`
const dateOnly = (time: ICAL.Time) => new Date(time.year, time.month - 1, time.day)
const later = (a: Date, b: Date) => (a > b ? a : b)

/** Names one occurrence of a series, whichever time zone it is written in. */
const occurrenceKey = (time: ICAL.Time) => (time.isDate ? time.toString() : String(time.toUnixTime()))

function addOccurrence(
  out: CalendarEvent[],
  id: string,
  title: string,
  start: ICAL.Time,
  end: ICAL.Time | null,
  rangeStart: Date,
  rangeEnd: Date,
) {
  const add = (day: Date, time: string | null) => {
    const dateKey = formatDate(day)
    out.push({ id: `${id}@${dateKey}`, title, dateKey, time })
  }
  if (start.isDate) {
    const first = dateOnly(start)
    // An all-day end date is exclusive. Some calendars repeat the start date instead.
    const last = end?.isDate && end.compare(start) > 0 ? addDays(dateOnly(end), -1) : first
    for (let day = later(first, rangeStart); day <= last && day < rangeEnd; day = addDays(day, 1)) add(day, null)
    return
  }
  const startsAt = start.toJSDate()
  const endsAt = end ? end.toJSDate() : startsAt
  if (endsAt < rangeStart || startsAt >= rangeEnd) return
  const firstDay = new Date(startsAt.getFullYear(), startsAt.getMonth(), startsAt.getDate())
  for (let day = later(firstDay, rangeStart); day < rangeEnd; day = addDays(day, 1)) {
    const isFirst = day.getTime() === firstDay.getTime()
    // A timed event that ends exactly at midnight does not spill into the next day.
    if (!isFirst && day >= endsAt) break
    add(day, isFirst ? hhmm(startsAt) : null)
  }
}

/** One entry that can't be read must not hide the rest of the calendar. */
function attempt(read: () => void) {
  try {
    read()
  } catch (error) {
    console.warn('Skipped part of a calendar that could not be read', error)
  }
}

/** Throws on text that is not iCalendar. */
function parseCalendar(icsText: string): ICAL.Component {
  try {
    return new ICAL.Component(ICAL.parse(icsText))
  } catch (error) {
    // The library gives up at the first broken line, so read the entries one by one.
    const entries = icsText.match(/^BEGIN:(VEVENT|VTIMEZONE)\r?\n[\s\S]*?^END:\1/gim) ?? []
    if (entries.length === 0) throw error
    const calendar = new ICAL.Component('vcalendar')
    for (const entry of entries) {
      attempt(() => { calendar.addSubcomponent(new ICAL.Component(ICAL.parse(entry))) })
    }
    return calendar
  }
}

/** A repeating event's starts, worked out as far as asked and kept, so each week carries on from the last. */
function startsOf(event: ICAL.Event): (end: ICAL.Time) => ICAL.Time[] {
  const iterator = event.iterator()
  const starts: ICAL.Time[] = []
  let finished = false
  return (end) => {
    while (!finished && starts.length < MAX_OCCURRENCES) {
      const last = starts.at(-1)
      if (last && last.compare(end) >= 0) break
      const next = iterator.next()
      if (next) starts.push(next)
      else finished = true
    }
    return starts
  }
}

/** Reads a feed once and answers for any range. Throws on text that is not iCalendar. */
export function parseFeed(icsText: string): ReadFeed {
  const calendar = parseCalendar(icsText)
  for (const zone of calendar.getAllSubcomponents('vtimezone')) {
    attempt(() => { ICAL.TimezoneService.register(zone) })
  }

  const events = new Map<string, ICAL.Event>()
  // Single occurrences that were changed: moved, renamed or cancelled.
  const changes: ICAL.Event[] = []
  for (const component of calendar.getAllSubcomponents('vevent')) {
    attempt(() => {
      // Without `exceptions`, ical.js looks for them in the whole calendar, once
      // per event, and mixes up series that happen at the same time.
      const event = new ICAL.Event(component, { exceptions: [] })
      if (!event.startDate) return
      if (event.isRecurrenceException()) changes.push(event)
      else events.set(event.uid ?? `${events.size}`, event)
    })
  }

  const isCancelled = (event: ICAL.Event) => event.component.getFirstPropertyValue('status') === 'CANCELLED'
  const readers: ((out: CalendarEvent[], rangeStart: Date, rangeEnd: Date) => void)[] = []
  const readOne = (id: string, event: ICAL.Event) => {
    readers.push((out, rangeStart, rangeEnd) =>
      addOccurrence(out, id, event.summary || 'Busy', event.startDate, event.endDate, rangeStart, rangeEnd))
  }

  const changed = new Map<string, Set<string>>()
  for (const change of changes) {
    attempt(() => {
      const key = occurrenceKey(change.recurrenceId)
      changed.set(change.uid, (changed.get(change.uid) ?? new Set()).add(key))
      // Shown on its own, because it may have left the week it was planned for.
      if (!isCancelled(change)) readOne(`${change.uid}#${key}`, change)
      if (change.modifiesFuture()) events.get(change.uid)?.relateException(change)
    })
  }

  for (const [uid, event] of events) {
    attempt(() => {
      if (isCancelled(event)) return
      if (!event.isRecurring()) {
        readOne(uid, event)
        return
      }
      const { component } = event
      // An added or skipped day the library can't read would stop the whole repeat.
      for (const property of [...component.getAllProperties('rdate'), ...component.getAllProperties('exdate')]) {
        try {
          property.getValues()
        } catch {
          component.removeProperty(property)
        }
      }
      const skipped = new Set(changed.get(uid))
      for (const property of component.getAllProperties('exdate')) {
        for (const day of property.getValues()) skipped.add(occurrenceKey(day as ICAL.Time))
      }
      let startsUntil: ReturnType<typeof startsOf> | null = null
      readers.push((out, rangeStart, rangeEnd) => {
        startsUntil ??= startsOf(event)
        const starts = startsUntil(ICAL.Time.fromJSDate(rangeEnd, false))
        const length = event.duration.toSeconds() * 1000
        // From the newest back, to stop at the first one that is over by then.
        for (let i = starts.length - 1; i >= 0; i--) {
          const start = starts[i]
          if (start.toJSDate().getTime() + length < rangeStart.getTime() - DAY_MS) break
          if (skipped.has(occurrenceKey(start)) || skipped.has(start.toString().slice(0, 10))) continue
          const { item, startDate, endDate } = event.getOccurrenceDetails(start)
          addOccurrence(out, `${uid}#${start.toString()}`, item.summary || 'Busy', startDate, endDate, rangeStart, rangeEnd)
        }
      })
    })
  }

  return (rangeStart, rangeEnd) => {
    const out: CalendarEvent[] = []
    for (const read of readers) attempt(() => { read(out, rangeStart, rangeEnd) })
    return out.sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
      || (a.time === null ? -1 : 0) - (b.time === null ? -1 : 0)
      || (a.time ?? '').localeCompare(b.time ?? '')
      || a.title.localeCompare(b.title))
  }
}
