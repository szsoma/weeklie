// The demo's weekly counts must follow the same rules as rollup_week_stats().
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { computeWeekStats } from '../src/lib/week-stats.ts'

const t = (id, date, done = false, deleted_at = null) => ({ id, date, done, deleted_at })
const e = (task_id, type, from_date, to_date) => ({ id: `${task_id}-${type}`, task_id, type, from_date, to_date, created_at: '' })

test('same counts as the database for the same tasks', () => {
  const tasks = [
    t('a1', '2026-11-30', true), t('a2', '2026-12-02', true), t('a3', '2026-12-06'),
    t('moved', '2026-12-08', true), t('parked', null), t('gone', '2026-12-01', true, 'x'),
    t('b1', '2026-12-13', true), t('now', '2026-12-20', true),
  ]
  const events = [
    e('moved', 'rolled-over', '2026-12-03', '2026-12-08'),
    e('parked', 'moved', '2026-12-04', null),
    e('a2', 'moved', '2026-12-01', '2026-12-02'),
  ]
  const rows = computeWeekStats(tasks, events, '2026-12-20')
  const show = (week) => {
    const row = rows.find((r) => r.week_id === week)
    return `${row.planned}/${row.done}/${row.carried}/${row.done_by_weekday.join(',')}`
  }
  assert.equal(show('2026-W49'), '5/2/1/1,0,1,0,0,0,0')
  assert.equal(show('2026-W50'), '2/2/0/0,1,0,0,0,0,1')
  assert.deepEqual(rows.map((r) => r.week_id), ['2026-W49', '2026-W50'])
})

test('a week counts once its Sunday is before yesterday', () => {
  const tasks = [t('x', '2026-12-13', true)]
  assert.equal(computeWeekStats(tasks, [], '2026-12-14').length, 0)
  assert.equal(computeWeekStats(tasks, [], '2026-12-15').length, 1)
})

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the table is in the reference schema, the store reads it, and the demo computes it', () => {
  assert.match(read('supabase/schema.sql'), /create table if not exists public\.week_stats/)
  assert.match(read('src/store.ts'), /loadWeekStats: async/)
  assert.match(read('src/lib/demo-client.ts'), /computeWeekStats\(/)
  assert.match(read('docs/legal/privacy-policy.md'), /show your stats/)
  assert.match(read('README.md'), /20261221010000_week_stats\.sql/)
})
