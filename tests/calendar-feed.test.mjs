// Run in a fixed zone, so "09:30 in New York" has one right answer here.
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseFeed } from '../src/lib/calendar-feed.ts'
import { looksLikeFeedUrl } from '../src/lib/calendar-settings.ts'

const eventsInRange = (text, from, to) => parseFeed(text)(from, to)
const ics = readFileSync(new URL('./fixtures/calendar.ics', import.meta.url), 'utf8')
const week = () => eventsInRange(ics, new Date(2026, 11, 14), new Date(2026, 11, 21))
const brief = (events) => events.map(({ dateKey, time, title }) => `${dateKey} ${time ?? 'all day'} ${title}`)

test('a feed becomes local days and times, with repeats, skips and moves applied', () => {
  assert.deepEqual(brief(week()), [
    '2026-12-14 15:30 Standup', // 09:30 New York is 15:30 in Budapest
    '2026-12-15 15:00 Dentist', // 14:00 UTC
    // Wednesday's standup was skipped (EXDATE); the cancelled event is left out
    '2026-12-17 23:00 Late call', // ends at midnight, so not on the 18th
    '2026-12-18 17:00 Standup (moved)', // Friday's standup moved to 11:00 New York
    '2026-12-19 all day Holiday', // all-day end dates are exclusive
    '2026-12-20 all day Holiday',
  ])
})

test('every shown event has its own id', () => {
  const ids = week().map((event) => event.id)
  assert.equal(new Set(ids).size, ids.length)
})

test('a repeating event shows in a week long after it started', () => {
  const later = eventsInRange(ics, new Date(2027, 5, 7), new Date(2027, 5, 14))
  // Summer: New York is UTC-4 and Budapest UTC+2, still six hours apart.
  assert.deepEqual(brief(later), ['2027-06-07 15:30 Standup', '2027-06-09 15:30 Standup', '2027-06-11 15:30 Standup'])
})

const feed = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:test', ...events.flat(), 'END:VCALENDAR'].join('\r\n')
const event = (uid, title, ...lines) => ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${title}`, ...lines, 'END:VEVENT']
const tuesdays = (uid, title, ...more) => event(uid, title, 'DTSTART:20261201T090000', 'DTEND:20261201T100000', 'RRULE:FREQ=WEEKLY', ...more)
/** Monday 21 to Sunday 27 December 2026. */
const shown = (text) => brief(eventsInRange(text, new Date(2026, 11, 21), new Date(2026, 11, 28)))

test('moving one meeting leaves another at the same time alone', () => {
  assert.deepEqual(shown(feed(
    tuesdays('a', 'Standup'),
    tuesdays('b', 'Client call'),
    event('a', 'Standup (moved)', 'RECURRENCE-ID:20261222T090000', 'DTSTART:20261223T140000', 'DTEND:20261223T150000'),
  )), ['2026-12-22 09:00 Client call', '2026-12-23 14:00 Standup (moved)'])
})

test('cancelling one meeting leaves another at the same time alone', () => {
  assert.deepEqual(shown(feed(
    tuesdays('a', 'Standup'),
    tuesdays('b', 'Client call'),
    event('a', 'Standup', 'RECURRENCE-ID:20261222T090000', 'DTSTART:20261222T090000', 'DTEND:20261222T100000', 'STATUS:CANCELLED'),
  )), ['2026-12-22 09:00 Client call'])
})

test("next week's meeting shows this week when it is moved forward", () => {
  assert.deepEqual(shown(feed(
    tuesdays('a', 'Standup'),
    event('a', 'Standup (early)', 'RECURRENCE-ID:20261229T090000', 'DTSTART:20261224T110000', 'DTEND:20261224T120000'),
  )), ['2026-12-22 09:00 Standup', '2026-12-24 11:00 Standup (early)'])
})

test('a move given in UTC still replaces the meeting it moves', () => {
  assert.deepEqual(shown(feed(
    event('a', 'Standup', 'DTSTART:20261201T080000Z', 'DTEND:20261201T090000Z', 'RRULE:FREQ=WEEKLY'),
    event('a', 'Standup (moved)', 'RECURRENCE-ID:20261222T080000Z', 'DTSTART:20261223T080000Z', 'DTEND:20261223T090000Z'),
  )), ['2026-12-23 09:00 Standup (moved)'])
})

test('skipped days are left out, even after skips that match nothing', () => {
  assert.deepEqual(shown(feed(
    tuesdays('a', 'Standup', 'EXDATE:20261214T080000', 'EXDATE:20261214T090000', 'EXDATE:20261222T090000'),
  )), [])
})

test('an event repeated daily for decades still shows', () => {
  const text = feed(event('d', 'Pills', 'DTSTART:19900101T080000', 'DTEND:19900101T081000', 'RRULE:FREQ=DAILY'))
  assert.equal(shown(text).length, 7)
})

test('an event that started last week and lasts into this one shows on its days', () => {
  const text = feed(event('trip', 'Trip', 'DTSTART;VALUE=DATE:20261218', 'DTEND;VALUE=DATE:20261223'))
  assert.deepEqual(shown(text), ['2026-12-21 all day Trip', '2026-12-22 all day Trip'])
})

test('one broken entry does not hide the rest', (t) => {
  t.mock.method(console, 'warn', () => {})
  const START = 'DTSTART:20261222T080000'
  const broken = {
    'no start': event('bad', 'Bad'),
    'unreadable start': event('bad', 'Bad', 'DTSTART:notadate'),
    'unreadable repeat': event('bad', 'Bad', START, 'RRULE:FREQ=MONTHLY;BYMONTHDAY=32'),
    'repeat as text': event('bad', 'Bad', START, 'RRULE;VALUE=TEXT:FREQ=DAILY'),
    'change to an unreadable day': event('a', 'Bad', START, 'RECURRENCE-ID:notadate'),
    'status that is no text': event('bad', 'Bad', START, 'STATUS;VALUE=DATE:CONFIRMED'),
    'line without a value': event('bad', 'Bad', START, 'LOCATION'),
    'time zone without a name': 'BEGIN:VTIMEZONE\r\nX-NAME:Nowhere\r\nEND:VTIMEZONE',
    'time zone with a broken line': 'BEGIN:VTIMEZONE\r\nTZID\r\nEND:VTIMEZONE',
    'broken line in the calendar itself': 'X-WR-CALNAME',
  }
  for (const [name, entry] of Object.entries(broken)) {
    for (const entries of [[entry, tuesdays('a', 'Standup')], [tuesdays('a', 'Standup'), entry]]) {
      assert.deepEqual(shown(feed(...entries)), ['2026-12-22 09:00 Standup'], name)
    }
  }
})

test('an unreadable skipped day leaves the repeat itself on screen', () => {
  assert.deepEqual(
    shown(feed(tuesdays('a', 'Standup', 'EXDATE:notadate', 'EXDATE:20261229T090000'))),
    ['2026-12-22 09:00 Standup'],
  )
})

test('one feed can be read week after week, in any order', () => {
  const read = parseFeed(feed(tuesdays('a', 'Standup')))
  const week = (day) => brief(read(new Date(2026, 11, day), new Date(2026, 11, day + 7)))
  assert.deepEqual(week(21), ['2026-12-22 09:00 Standup'])
  assert.deepEqual(week(28), ['2026-12-29 09:00 Standup'])
  assert.deepEqual(week(14), ['2026-12-15 09:00 Standup'])
  assert.deepEqual(week(21), ['2026-12-22 09:00 Standup'])
})

test('text that is not a calendar throws', () => {
  assert.throws(() => eventsInRange('<html>nope</html>', new Date(), new Date()))
})

test('feed links: https and webcal only', () => {
  assert.equal(looksLikeFeedUrl('https://calendar.google.com/calendar/ical/x/private-y/basic.ics'), true)
  assert.equal(looksLikeFeedUrl('webcal://p01-caldav.icloud.com/published/2/abc'), true)
  assert.equal(looksLikeFeedUrl('http://example.com/a.ics'), false)
  assert.equal(looksLikeFeedUrl('file:///etc/passwd'), false)
})
