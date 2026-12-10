process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { findOverdueTasks } from '../src/rollover.ts'

const TODAY = '2026-12-08'

const task = (overrides) => ({
  id: 't',
  title: 'Task',
  date: '2026-12-07',
  done: false,
  done_at: null,
  color: null,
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

test('skips habit occurrences and habit base tasks passed in skipTaskIds', () => {
  const tasks = [task({ id: 'habit' }), task({ id: 'plain' })]
  assert.deepEqual(ids(findOverdueTasks(tasks, { today: TODAY, skipTaskIds: new Set(['habit']) })), ['plain'])
})
