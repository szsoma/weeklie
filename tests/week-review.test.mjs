process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { computeWeekReviewStats, getNextWeekStartKey } from '../src/lib/week-review.ts'

const WEEK = new Date(2026, 11, 7) // Monday 2026-12-07

const task = (id, date, done) => ({
  id, title: id, date, done, done_at: null, color: null, recurrence: null, note: null,
  due_time: null, order: 1, created_at: '2026-12-01T08:00:00.000Z', updated_at: '2026-12-01T08:00:00.000Z',
  deleted_at: null, planned_date: date, rolled_over_count: 1, last_rolled_over_at: null,
})
const event = (task_id, type, created_at) => ({ id: `${task_id}-${type}-${created_at}`, task_id, type, from_date: null, to_date: null, created_at })
const ids = (tasks) => tasks.map((t) => t.id)

test('completed only counts done tasks dated in the week, so it never exceeds planned', () => {
  const tasks = [
    task('mon-done', '2026-12-07', true),
    task('tue-open', '2026-12-08', false),
    task('sun-done', '2026-12-13', true),
    task('backlog-done', null, true),
    task('last-week-done', '2026-12-06', true),
  ]
  const events = tasks.map((t) => event(t.id, 'completed', '2026-12-08T10:00:00.000Z'))
  const stats = computeWeekReviewStats(tasks, events, WEEK)
  assert.deepEqual(ids(stats.weekTasks), ['mon-done', 'tue-open', 'sun-done'])
  assert.deepEqual(ids(stats.completed), ['mon-done', 'sun-done'])
  assert.deepEqual(stats.completedTaskIds, ['mon-done', 'sun-done'])
})

test('a task completed then reopened is not completed', () => {
  const tasks = [task('reopened', '2026-12-08', false)]
  const events = [event('reopened', 'completed', '2026-12-08T10:00:00.000Z'), event('reopened', 'reopened', '2026-12-08T11:00:00.000Z')]
  assert.deepEqual(computeWeekReviewStats(tasks, events, WEEK).completed, [])
})

test('slipped tasks are bucketed by local date, not UTC date', () => {
  const tasks = [task('early-monday', '2026-12-07', false), task('late-sunday', '2026-12-06', false)]
  const events = [
    event('early-monday', 'rolled-over', '2026-12-06T23:30:00.000Z'), // Mon 00:30 in Budapest
    event('late-sunday', 'rolled-over', '2026-12-06T22:30:00.000Z'), // Sun 23:30 in Budapest
  ]
  const stats = computeWeekReviewStats(tasks, events, WEEK)
  assert.deepEqual(ids(stats.rolledOver), ['early-monday'])
  assert.deepEqual(stats.rolledOverTaskIds, ['early-monday'])
})

test('next week starts on the following Monday', () => {
  assert.equal(getNextWeekStartKey(WEEK), '2026-12-14')
  assert.equal(getNextWeekStartKey(new Date(2026, 11, 28)), '2027-01-04')
})
