process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { countHiddenDone, planCopyLastWeek } from '../src/lib/week-tasks.ts'

const WEEK = new Date(2026, 11, 7) // Monday 2026-12-07; previous week starts 2026-11-30
const task = (id, date, overrides = {}) => ({
  id, title: id, date, done: false, order: 1, deleted_at: null, ...overrides,
})
const plan = (tasks) => planCopyLastWeek(tasks, WEEK).map(({ source, targetDate }) => [source.id, targetDate])

test('copies undone previous-week tasks onto the same weekday, in day then order', () => {
  const tasks = [
    task('wed', '2026-12-02'),
    task('mon-2', '2026-11-30', { order: 2 }),
    task('mon-1', '2026-11-30', { order: 1 }),
    task('done', '2026-12-01', { done: true }),
    task('backlog', null),
  ]
  assert.deepEqual(plan(tasks), [['mon-1', '2026-12-07'], ['mon-2', '2026-12-07'], ['wed', '2026-12-09']])
})

test('a second copy plans nothing', () => {
  const tasks = [task('a', '2026-11-30', { title: 'Email' }), task('copy', '2026-12-07', { title: 'Email' })]
  assert.deepEqual(plan(tasks), [])
})

test('a deleted copy does not block copying again', () => {
  const tasks = [
    task('a', '2026-11-30', { title: 'Email' }),
    task('copy', '2026-12-07', { title: 'Email', deleted_at: '2026-12-07T09:00:00Z' }),
  ]
  assert.deepEqual(plan(tasks), [['a', '2026-12-07']])
})

test('countHiddenDone counts done tasks in the visible week and the backlog only', () => {
  const tasks = [
    task('week-done', '2026-12-08', { done: true }),
    task('backlog-done', null, { done: true }),
    task('week-open', '2026-12-09'),
    task('old-done', '2026-11-30', { done: true }),
    task('next-done', '2026-12-14', { done: true }),
  ]
  assert.equal(countHiddenDone(tasks, WEEK), 2)
})

test('recurring tasks from last week are not planned', () => {
  const tasks = [task('rec', '2026-11-30', { recurrence: 'daily' }), task('one', '2026-11-30')]
  assert.deepEqual(plan(tasks), [['one', '2026-12-07']])
})

test('tasks in skipTaskIds are not planned but siblings still are', () => {
  const tasks = [task('habit', '2026-11-30'), task('one', '2026-11-30', { order: 2 })]
  const planned = planCopyLastWeek(tasks, WEEK, new Set(['habit'])).map(i => i.source.id)
  assert.deepEqual(planned, ['one'])
})
