process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import { startWeeklyHabitScheduler } from '../src/lib/scheduler.ts'
import { formatDate } from '../src/dates.ts'

const HOUR = 60 * 60 * 1000

function run(start, steps) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: start })
  const calls = []
  const stop = startWeeklyHabitScheduler((weekStart) => calls.push(formatDate(weekStart)))
  try {
    for (const ms of steps) mock.timers.tick(ms)
    return calls
  } finally {
    stop()
    mock.timers.reset()
  }
}

test('Monday midnight generates the week that just started', () => {
  // Sunday 2026-12-06 12:00 -> Monday 2026-12-07 00:00 is 12 hours away.
  assert.deepEqual(run(new Date(2026, 11, 6, 12, 0, 0), [12 * HOUR]), ['2026-12-07'])
})

test('keeps firing on following Mondays', () => {
  assert.deepEqual(
    run(new Date(2026, 11, 6, 12, 0, 0), [12 * HOUR, 168 * HOUR]),
    ['2026-12-07', '2026-12-14'],
  )
})

test('stays on Monday across the end of daylight saving time', () => {
  // DST ends Sun 2026-10-25 in Budapest: Mon 10-19 -> Mon 10-26 is 169 hours.
  // A fixed 168-hour interval would fire Sunday 23:00 and report week 10-19 again.
  assert.deepEqual(
    run(new Date(2026, 9, 18, 12, 0, 0), [12 * HOUR, 169 * HOUR]),
    ['2026-10-19', '2026-10-26'],
  )
})
