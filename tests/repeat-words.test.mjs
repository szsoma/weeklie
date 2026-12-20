process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readRepeat } from '../src/lib/repeat-words.ts'
import { parseCapture } from '../src/lib/capture-parse.ts'

const FRI = new Date(2026, 11, 18) // a Friday, the 18th
const TODAY = '2026-12-15' // Tuesday
const parse = (text, overrides = {}) =>
  parseCapture(text, { todayKey: TODAY, weekStart: new Date(2026, 11, 14), fallback: TODAY, ...overrides })

test('every … words become repeat rules', () => {
  assert.deepEqual(readRepeat('every day', FRI), { freq: 'daily', interval: 1, byWeekdays: [] })
  assert.deepEqual(readRepeat('every weekday', FRI), { freq: 'weekly', interval: 1, byWeekdays: [1, 2, 3, 4, 5] })
  assert.deepEqual(readRepeat('Every Weekend', FRI), { freq: 'weekly', interval: 1, byWeekdays: [0, 6] })
  assert.deepEqual(readRepeat('every week', FRI), { freq: 'weekly', interval: 1, byWeekdays: [5] })
  assert.deepEqual(readRepeat('every other week', FRI), { freq: 'weekly', interval: 2, byWeekdays: [5] })
  assert.deepEqual(readRepeat('every 2 weeks', FRI), { freq: 'weekly', interval: 2, byWeekdays: [5] })
  assert.deepEqual(readRepeat('every month', FRI), { freq: 'monthly', interval: 1, byWeekdays: [], startDayOfMonth: 18 })
  assert.deepEqual(readRepeat('every year', FRI).freq, 'yearly')
})

test('every with weekday names repeats on those days', () => {
  assert.deepEqual(readRepeat('every mon', FRI), { freq: 'weekly', interval: 1, byWeekdays: [1] })
  assert.deepEqual(readRepeat('every mon wed fri', FRI).byWeekdays, [1, 3, 5])
  assert.deepEqual(readRepeat('every tue and thu', FRI).byWeekdays, [2, 4])
  assert.deepEqual(readRepeat('every sunday, saturday', FRI).byWeekdays, [0, 6])
})

test('other words are not repeats', () => {
  for (const words of ['every chapter', 'every', 'weekly', 'daily', 'every 3 weeks']) assert.equal(readRepeat(words, FRI), null, words)
})

test('the bar reads a repeat at the end, after the time', () => {
  const p = parse('standup every weekday 9:30')
  assert.deepEqual([p.title, p.dueTime, p.repeat], ['standup', '09:30', 'every weekday'])
  assert.deepEqual([parse('read every chapter').title, parse('read every chapter').repeat], ['read every chapter', null])
  assert.equal(parse('gym every mon wed').title, 'gym')
})

test('a weekday repeat with no day starts on the next matching day', () => {
  assert.equal(parse('gym every thu').date, '2026-12-17')
  assert.equal(parse('gym every tue').date, TODAY)
  assert.equal(parse('gym every mon').date, '2026-12-21')
  assert.equal(parse('gym fri every mon').date, '2026-12-18') // a day given wins
})

test('a repeat needs a day: on the backlog it starts today', () => {
  assert.equal(parse('water plants every week later').date, TODAY)
  assert.equal(parse('water plants every week', { fallback: null }).date, TODAY)
})

test('the bar saves the repeat after adding the task, and keeps the task if that fails', () => {
  const bar = readFileSync(new URL('../src/components/CaptureBar.tsx', import.meta.url), 'utf8')
  assert.match(bar, /upsertHabitTemplate\(/)
  assert.match(bar, /couldn't set the repeat/)
  assert.match(bar, /RepeatIcon/)
})

test('weekday and weekend repeats also start on a matching day', () => {
  const sat = { todayKey: '2026-12-19', weekStart: new Date(2026, 11, 14), fallback: '2026-12-19' }
  assert.equal(parseCapture('standup every weekday', sat).date, '2026-12-21')
  assert.equal(parseCapture('hike every weekend', sat).date, '2026-12-19')
  assert.equal(parseCapture('rent every month', sat).date, '2026-12-19')
})
