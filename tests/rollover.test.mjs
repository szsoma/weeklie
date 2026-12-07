process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import { findOverdueTasks } from '../src/rollover.ts'
import { getRecurringSeedsForWeek } from '../src/lib/recurrence.ts'
import { getWeekStart } from '../src/dates.ts'

const TODAY = '2026-12-08'

const task = (overrides) => ({
  id: 't',
  title: 'Task',
  date: '2026-12-07',
  done: false,
  done_at: null,
  color: null,
  recurrence: null,
  note: null,
  due_time: null,
  order: 1,
  created_at: '2026-12-01T08:00:00.000Z',
  updated_at: '2026-12-01T08:00:00.000Z',
  deleted_at: null,
  planned_date: '2026-12-07',
  rolled_over_count: 0,
  last_rolled_over_at: null,
  ...overrides,
})

const ids = (tasks) => tasks.map((t) => t.id)

test('rolls undone one-off tasks from past days', () => {
  const tasks = [task({ id: 'a' }), task({ id: 'b', date: '2026-11-30' })]
  assert.deepEqual(ids(findOverdueTasks(tasks, { today: TODAY })), ['a', 'b'])
})

test('leaves done, backlog, today, and already-rolled tasks alone', () => {
  const tasks = [
    task({ id: 'done', done: true }),
    task({ id: 'backlog', date: null }),
    task({ id: 'today', date: TODAY }),
    task({ id: 'rolled', last_rolled_over_at: TODAY }),
  ]
  assert.deepEqual(findOverdueTasks(tasks, { today: TODAY }), [])
})

test('skips legacy recurring tasks', () => {
  const tasks = [task({ id: 'daily', recurrence: 'daily' }), task({ id: 'weekly', recurrence: 'weekly' })]
  assert.deepEqual(findOverdueTasks(tasks, { today: TODAY }), [])
})

test('skips habit occurrences and habit base tasks passed in skipTaskIds', () => {
  const tasks = [task({ id: 'habit' }), task({ id: 'plain' })]
  assert.deepEqual(ids(findOverdueTasks(tasks, { today: TODAY, skipTaskIds: new Set(['habit']) })), ['plain'])
})

test('regression: generating today\'s recurring copy then rolling over leaves one task today', () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 8, 9, 0, 0) })
  try {
    let tasks = [task({ id: 'yesterday', title: 'Stretch', recurrence: 'daily' })]
    const seeds = getRecurringSeedsForWeek(tasks, getWeekStart(new Date()))
    tasks = tasks.concat(seeds.map((seed, i) => task({ id: `seed${i}`, title: 'Stretch', recurrence: 'daily', date: seed.date })))
    for (const overdue of findOverdueTasks(tasks)) overdue.date = TODAY
    assert.deepEqual(ids(tasks.filter((t) => t.date === TODAY)), ['seed0'])
  } finally {
    mock.timers.reset()
  }
})
