process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { dayLabel } from '../src/lib/day-label.ts'
import { isImportant } from '../src/lib/important.ts'
import { getOpenEarlier } from '../src/lib/open-earlier.ts'
import { getEndOrderForDate } from '../src/lib/reorder.ts'
import { buildWeekSections, earlierSummary, splitBacklog } from '../src/lib/week-sections.ts'
import { getNextWeekDate, getWrapUpOpen } from '../src/lib/wrap-up.ts'

const TODAY = '2026-12-15'
const WEEK = new Date(2026, 11, 14)
const NONE = new Set()
const task = (id, date, overrides = {}) => ({
  id, title: id, date, done: false, color: null, order: 1, rolled_over_count: 0, ...overrides,
})
const ids = tasks => tasks.map(t => t.id)
const sections = (tasks, overrides = {}) =>
  buildWeekSections({ tasks, weekStart: WEEK, todayKey: TODAY, habitTaskIds: NONE, foldingIds: NONE, ...overrides })

test('unfinished tasks from before today wait for a decision, most moved first', () => {
  const tasks = [
    task('mon', '2026-12-14'),
    task('old', '2026-12-01', { rolled_over_count: 3 }),
    task('done', '2026-12-14', { done: true }),
    task('today', TODAY),
    task('backlog', null),
    task('habit', '2026-12-14'),
  ]
  assert.deepEqual(ids(getOpenEarlier(tasks, { todayKey: TODAY, habitTaskIds: new Set(['habit']) })), ['old', 'mon'])
})

test('nothing waits until it is known which tasks repeat', () => {
  assert.deepEqual(getOpenEarlier([task('mon', '2026-12-14')], { todayKey: TODAY, habitTaskIds: null }), [])
})

test('unfinished tasks stay on the day they were planned for', () => {
  const tasks = [
    task('waiting', '2026-12-14'),
    task('today', TODAY),
    task('sunday', '2026-12-20'),
  ]
  const days = sections(tasks)
  assert.deepEqual(ids(days[0].open), ['waiting'])
  assert.deepEqual(ids(days[1].open), ['today'])
  const shown = days.flatMap(d => [...ids(d.open), ...ids(d.done)])
  assert.deepEqual(shown.slice().sort(), ids(tasks).sort())
})

test('a past week shows its own unfinished tasks', () => {
  const days = sections([task('old', '2026-12-09')], { weekStart: new Date(2026, 11, 7) })
  assert.deepEqual(ids(days[2].open), ['old'])
  assert.ok(days.every(d => !d.isToday && d.isPast))
})

test('the folded earlier days say what is still open', () => {
  const monday = tasks => sections(tasks).filter(d => d.isPast)
  assert.deepEqual(
    earlierSummary(monday([task('a', '2026-12-14'), task('b', '2026-12-14', { done: true })])),
    { hasOpen: true, label: '1 open · 1 done' })
  assert.deepEqual(
    earlierSummary(monday([task('b', '2026-12-14', { done: true })])),
    { hasOpen: false, label: '1 done' })
  assert.deepEqual(earlierSummary([]), { hasOpen: false, label: '0 done' })
})

test('a task just checked off stays in place until it folds', () => {
  const tasks = [task('b', TODAY, { order: 2 }), task('a', TODAY, { done: true })]
  assert.deepEqual(ids(sections(tasks, { foldingIds: new Set(['a']) })[1].open), ['a', 'b'])
  const folded = sections(tasks)[1]
  assert.deepEqual([ids(folded.open), ids(folded.done)], [['b'], ['a']])
})

test('an empty week has seven empty days', () => {
  const days = sections([])
  assert.equal(days.length, 7)
  assert.ok(days.every(d => d.open.length + d.done.length === 0))
})

test('the backlog splits into open and done by order', () => {
  const tasks = [task('b', null, { order: 2 }), task('a', null), task('c', null, { done: true }), task('x', TODAY)]
  const { open, done } = splitBacklog(tasks, NONE)
  assert.deepEqual([ids(open), ids(done)], [['a', 'b'], ['c']])
})

test('wrap-up asks about days up to today, and up to Sunday for a past week', () => {
  const tasks = [
    task('mon', '2026-12-14'), task('today', TODAY), task('fri', '2026-12-18'),
    task('last-sun', '2026-12-13'), task('habit', TODAY),
  ]
  const open = (weekStart, todayKey = TODAY) =>
    ids(getWrapUpOpen(tasks, { weekStart, todayKey, habitTaskIds: new Set(['habit']) })).sort()
  assert.deepEqual(open(WEEK), ['last-sun', 'mon', 'today'])
  assert.deepEqual(open(new Date(2026, 11, 7)), ['last-sun'])
  assert.deepEqual(open(WEEK, '2026-12-20'), ['fri', 'last-sun', 'mon', 'today'])
})

test('next week keeps the weekday and never lands in the past', () => {
  assert.equal(getNextWeekDate('2026-12-17', WEEK, TODAY), '2026-12-24')
  assert.equal(getNextWeekDate('2026-12-31', new Date(2026, 11, 28), '2027-01-03'), '2027-01-07')
  // Wrapping up last week on a Tuesday: its Monday has already gone.
  assert.equal(getNextWeekDate('2026-12-07', new Date(2026, 11, 7), TODAY), TODAY)
  assert.equal(getNextWeekDate('2026-12-11', new Date(2026, 11, 7), TODAY), '2026-12-18')
})

test('day labels', () => {
  assert.equal(dayLabel(null, TODAY), 'Backlog')
  assert.equal(dayLabel(TODAY, TODAY), 'Today')
  assert.equal(dayLabel('2026-12-16', TODAY), 'Tomorrow')
  assert.equal(dayLabel('2026-12-18', TODAY), 'Fri 18')
  assert.equal(dayLabel('2026-12-29', TODAY), 'Tue, Dec 29')
})

test('only red means important; older colors show no mark', () => {
  assert.equal(isImportant({ color: 'red' }), true)
  for (const color of ['orange', 'yellow', 'green', null]) assert.equal(isImportant({ color }), false)
})

test('new tasks go to the end of their day', () => {
  const tasks = [task('a', TODAY, { order: 2.5 }), task('b', null, { order: 9 })]
  assert.equal(getEndOrderForDate(tasks, TODAY), 3.5)
  assert.equal(getEndOrderForDate(tasks, '2026-12-18'), 1)
})
