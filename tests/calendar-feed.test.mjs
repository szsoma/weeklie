// Run in a fixed zone, so "09:30 in New York" has one right answer here.
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { eventsInRange } from '../src/lib/calendar-feed.ts'
import { looksLikeFeedUrl } from '../src/lib/calendar-settings.ts'
import { isPublicAddress } from '../api/ics.ts'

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

test('text that is not a calendar throws', () => {
  assert.throws(() => eventsInRange('<html>nope</html>', new Date(), new Date()))
})

test('feed links: https and webcal only', () => {
  assert.equal(looksLikeFeedUrl('https://calendar.google.com/calendar/ical/x/private-y/basic.ics'), true)
  assert.equal(looksLikeFeedUrl('webcal://p01-caldav.icloud.com/published/2/abc'), true)
  assert.equal(looksLikeFeedUrl('http://example.com/a.ics'), false)
  assert.equal(looksLikeFeedUrl('file:///etc/passwd'), false)
})

test('the feed proxy refuses addresses that are not on the internet', () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPublicAddress(address), false, address)
  }
  for (const address of ['142.250.180.14', '1.1.1.1', '2a00:1450:4001:82b::200e']) {
    assert.equal(isPublicAddress(address), true, address)
  }
})
