import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { startReminderScheduler } from '../src/lib/reminders.ts'
import { getTaskIdToComplete, readDoneLink, doneLink } from '../src/lib/notifications.ts'

globalThis.window = globalThis
let shown = []
globalThis.Notification = class {
  static permission = 'granted'
  constructor(title, options) { shown.push({ title, body: options.body }) }
}

const MINUTE = 60_000
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime()
const task = (title, due_time, more) => ({
  id: title, title, due_time, date: '2026-12-21', done: false, deleted_at: null, note: null, ...more,
})
/** Lets the clock and the page run on together. */
async function pass(ms) {
  mock.timers.tick(ms)
  await new Promise((resolve) => setImmediate(resolve))
}
/** The computer sleeps: the clock moves, the page's timers don't. */
const sleepUntil = (time) => mock.timers.setTime(time)
const titles = () => shown.map(({ title }) => title)

let stop = () => {}
function start(now, tasks) {
  stop()
  mock.timers.reset()
  mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now })
  stop = startReminderScheduler(() => tasks)
}
beforeEach(() => { shown = [] })

test('a reminder shows once, when it is due', async () => {
  start(at(21, 8, 58), [task('Call', '09:00', { note: 'about the invoice' })])
  await pass(MINUTE)
  assert.deepEqual(titles(), [])
  await pass(MINUTE + 15_000)
  assert.deepEqual(shown, [{ title: 'Call', body: 'about the invoice' }])
  await pass(30 * MINUTE)
  assert.equal(shown.length, 1)
})

test('a reminder that came due while the computer slept shows when it wakes', async () => {
  start(at(21, 8), [task('Call', '09:00', { note: 'about the invoice' })])
  sleepUntil(at(21, 10, 30))
  await pass(15_000)
  assert.deepEqual(shown, [{ title: 'Call', body: 'Was due at 09:00. about the invoice' }])
})

test("yesterday's reminders are not brought up the next day", async () => {
  start(at(21, 20), [task('Late', '23:00'), task('Morning', '07:00', { date: '2026-12-22' })])
  sleepUntil(at(22, 8))
  await pass(15_000)
  assert.deepEqual(titles(), ['Morning'])
})

test('nothing shows for the past, for done or deleted tasks, or without a day', async () => {
  start(at(21, 8, 59), [
    task('Before opening', '08:30'),
    task('Done', '09:00', { done: true }),
    task('Deleted', '09:00', { deleted_at: 'x' }),
    task('Backlog', '09:00', { date: null }),
    task('Tomorrow', '09:00', { date: '2026-12-22' }),
    task('Broken', '9am'),
    task('None', null),
  ])
  await pass(5 * MINUTE)
  assert.deepEqual(titles(), [])
})

test('a time changed meanwhile counts from the change', async () => {
  const tasks = [task('Call', '09:00')]
  start(at(21, 8, 59), tasks)
  tasks[0] = { ...tasks[0], due_time: '09:05' }
  await pass(2 * MINUTE)
  assert.deepEqual(titles(), [])
  await pass(5 * MINUTE)
  assert.deepEqual(titles(), ['Call'])
})

test('"Mark done" reaches the app through its address when no window is open', () => {
  assert.equal(readDoneLink(new URL(doneLink('a b&c'), 'https://weekly.test').search), 'a b&c')
  assert.equal(readDoneLink(''), null)
  assert.equal(readDoneLink('?done='), null)
  assert.equal(getTaskIdToComplete({ type: 'weeklie:mark-done', action: '', taskId: 'x' }), null)
})
