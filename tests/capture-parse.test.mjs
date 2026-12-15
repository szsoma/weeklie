process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCapture } from '../src/lib/capture-parse.ts'

const TODAY = '2026-12-15' // Tuesday of the week starting Monday 14
const WEEK = new Date(2026, 11, 14)
const parse = (text, overrides = {}) =>
  parseCapture(text, { todayKey: TODAY, weekStart: WEEK, fallback: TODAY, ...overrides })
const read = (text, overrides) => {
  const { title, date, dueTime } = parse(text, overrides)
  return [title, date, dueTime]
}

test('reads a day and a time from the end, in either order', () => {
  assert.deepEqual(read('gym fri 7am'), ['gym', '2026-12-18', '07:00'])
  assert.deepEqual(read('call Anna 3 pm on Friday'), ['call Anna', '2026-12-18', '15:00'])
  assert.deepEqual(read('standup at 9'), ['standup', TODAY, '09:00'])
})

test('reads a day from the start and a time from the end', () => {
  assert.deepEqual(read('tomorrow pay rent 17:00'), ['pay rent', '2026-12-16', '17:00'])
})

test('@ times work anywhere, including named ones', () => {
  assert.deepEqual(read('Lunch @12:30 with Bob'), ['Lunch with Bob', TODAY, '12:30'])
  assert.deepEqual(read('Walk @noon sat'), ['Walk', '2026-12-19', '12:00'])
})

test('words for the backlog and next week', () => {
  for (const word of ['later', 'someday', 'backlog']) {
    assert.deepEqual(read(`renew passport ${word}`), ['renew passport', null, null])
  }
  assert.deepEqual(read('budget next week'), ['budget', '2026-12-21', null])
  assert.deepEqual(read('call Bob next fri'), ['call Bob', '2026-12-25', null])
})

test('ordinary words and numbers stay in the title', () => {
  for (const text of ['review PR 8', 'buy sat nav', 'Sunscreen', 'pay 12.50', 'pick the later train', 'read 1984', 'run 99:99', 'call 25pm']) {
    assert.deepEqual(read(text), [text, TODAY, null])
    assert.deepEqual(parse(text).matches, [])
  }
})

test('never leaves a task without a name', () => {
  for (const text of ['fri 3pm', 'tomorrow', '@12:00', 'next week']) {
    assert.deepEqual(read(text), [text, TODAY, null])
  }
  assert.deepEqual(read('   '), ['', TODAY, null])
})

test('a weekday is its next occurrence, counting today', () => {
  assert.equal(parse('a tue').date, TODAY)
  assert.equal(parse('a mon').date, '2026-12-21')
  // Today is Sunday.
  assert.equal(parse('a sun', { todayKey: '2026-12-20' }).date, '2026-12-20')
  assert.equal(parse('a mon', { todayKey: '2026-12-20' }).date, '2026-12-21')
  // Across the year boundary: Thursday Dec 31 → Friday Jan 1.
  assert.equal(parse('a fri', { todayKey: '2026-12-31', weekStart: new Date(2026, 11, 28) }).date, '2027-01-01')
})

test('in a future week a weekday means the day on screen; in a past week, the next one', () => {
  assert.equal(parse('a fri', { weekStart: new Date(2027, 0, 4) }).date, '2027-01-08')
  assert.equal(parse('a fri', { weekStart: new Date(2026, 11, 7) }).date, '2026-12-18')
})

test('matches point at the words in the input', () => {
  const text = 'tomorrow pay rent @9'
  const words = parse(text).matches.map(m => text.slice(m.start, m.end))
  assert.deepEqual(words, ['tomorrow', '@9'])
})

test('only one day and one time are taken', () => {
  assert.deepEqual(read('compare mon fri'), ['compare mon', '2026-12-18', null])
  assert.deepEqual(read('move 9:00 to 10:00'), ['move 9:00 to', TODAY, '10:00'])
})

test('ignored words stay, and other words still match', () => {
  const ignored = new Set(['next week'])
  assert.deepEqual(read('plan next week', { ignored }), ['plan next week', TODAY, null])
  assert.deepEqual(read('plan next week fri', { ignored }), ['plan next week', '2026-12-18', null])
  assert.deepEqual(read('mail @12:00', { ignored: new Set(['@12:00']) }), ['mail @12:00', TODAY, null])
})

test('uses the fallback when no day is named', () => {
  assert.equal(parse('milk', { fallback: null }).date, null)
  assert.equal(parse('milk', { fallback: '2026-12-19' }).date, '2026-12-19')
})
