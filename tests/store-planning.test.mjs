// Runs the real store against the demo's in-browser database.
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { addDays } from 'date-fns'
import { createServer } from 'vite'

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
}
globalThis.window = { location: { pathname: '/', hash: '', search: '' } }

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { useStore } = await vite.ssrLoadModule('/src/store.ts')
const { formatDate, getWeekStart } = await vite.ssrLoadModule('/src/dates.ts')

const state = () => useStore.getState()
const day = (n) => formatDate(addDays(new Date(), n))
const find = (id) => state().tasks.find((task) => task.id === id)
const saved = (id) => JSON.parse(storage.get('weeklie.demo.v4')).tasks.find((task) => task.id === id)
const add = (title, date, options) => state().addTask(title, date, { silent: true, ...options })

beforeEach(async () => {
  state().clearSessionData()
  await state().loadTasks()
  await state().setCurrentWeekStart(getWeekStart(new Date()))
})

test('the demo starts with an unfinished task from yesterday', () => {
  assert.ok(state().tasks.some((task) => task.date === day(-1) && !task.done))
})

test('sample tasks are marked so the demo limit can skip them', () => {
  const samples = state().tasks.filter((task) => task.id.startsWith('sample-') && !task.id.startsWith('sample-history-'))
  assert.equal(samples.length, 9)
  // Past weeks of done tasks give Stats something to show; none of them is open.
  const history = state().tasks.filter((task) => task.id.startsWith('sample-history-'))
  assert.ok(history.length > 30)
  assert.ok(history.every((task) => task.done && task.date < day(0)))
})

test('carrying a task counts the move, keeps its first day, and puts it last', async () => {
  const other = await add('already there', day(3))
  const task = await add('slipped', day(-2))
  await state().carryTasks([task.id], day(3))

  const moved = find(task.id)
  assert.equal(moved.date, day(3))
  assert.equal(moved.planned_date, day(-2))
  assert.equal(moved.rolled_over_count, 1)
  assert.ok(moved.order > find(other.id).order)
  assert.equal(saved(task.id).date, day(3))
  // Wrap-up reads this event from memory, without reloading.
  const event = state().events.find((item) => item.task_id === task.id && item.type === 'rolled-over')
  assert.deepEqual([event.from_date, event.to_date], [day(-2), day(3)])
})

test('carrying several tasks keeps their order', async () => {
  const first = await add('first', day(-1))
  const second = await add('second', day(-1))
  await state().carryTasks([first.id, second.id], day(0))
  assert.ok(find(first.id).order < find(second.id).order)
})

test('a checked task is marked as folding, and its details close', async () => {
  const task = await add('finish me', day(0))
  state().setOpenTask(task.id)
  await state().toggleDone(task.id)
  assert.equal(find(task.id).done, true)
  assert.ok(state().foldingIds.has(task.id))
  assert.equal(state().openTaskId, null)
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.ok(!state().foldingIds.has(task.id))
})

test('deleting offers undo; undoing an add stays quiet', async () => {
  const task = await add('remove me', day(0))
  await state().deleteTask(task.id)
  assert.equal(state().toast.action.label, 'Undo')
  state().toast.action.run()
  assert.ok(find(task.id))

  state().dismissToast()
  await state().deleteTask(task.id, { silent: true })
  assert.equal(find(task.id), undefined)
  assert.equal(state().toast, null)
})

test('the keyboard cannot move a task into a past day of this week', async () => {
  const task = await add('today', day(0))
  state().setFocusedTask(task.id)
  await state().moveFocusedTask(-1)
  assert.equal(find(task.id).date, day(0))
})

test('repeating tasks are known, including occurrences created later', async () => {
  assert.equal(state().habitTaskIds, null)
  await state().loadHabitTaskIds()
  const task = await add('stretch', day(0))
  assert.ok(!state().habitTaskIds.has(task.id))

  await state().upsertHabitTemplate(task.id, { freq: 'daily', interval: 1, byWeekdays: [] })
  // Next week too: on a Sunday, this week has no days left to repeat on.
  await state().generateHabitInstancesForWeek(getWeekStart(addDays(new Date(), 7)))
  const occurrences = state().habitInstances.map((item) => item.task_id)
  assert.ok(occurrences.length > 0)
  for (const id of [task.id, ...occurrences]) assert.ok(state().habitTaskIds.has(id))

  // "Never" from today's occurrence keeps it and removes the later ones.
  await state().upsertHabitTemplate(task.id, null, 1, day(1))
  const left = state().tasks.filter((item) => occurrences.includes(item.id))
  assert.ok(left.every((item) => item.date <= day(0)))
  assert.ok(!state().habitTaskIds.has(task.id))
})

const DAILY = { freq: 'daily', interval: 1, byWeekdays: [] }
const nextWeekStart = () => getWeekStart(addDays(new Date(), 7))
const nextWeekDay = (n) => formatDate(addDays(nextWeekStart(), n))
const datesOf = (title) => state().tasks.filter((task) => task.title === title).map((task) => task.date).sort()

test('a repeating task is not doubled on its first day', async () => {
  await state().setCurrentWeekStart(nextWeekStart())
  const task = await add('water plants', nextWeekDay(4))
  await state().upsertHabitTemplate(task.id, DAILY)
  assert.deepEqual(datesOf('water plants'), [4, 5, 6].map(nextWeekDay))

  // Nor when the week is opened again.
  await state().generateHabitInstancesForWeek(nextWeekStart())
  assert.deepEqual(datesOf('water plants'), [4, 5, 6].map(nextWeekDay))
})

test('a task moved before it repeats is not doubled on its new day', async () => {
  await state().setCurrentWeekStart(nextWeekStart())
  const task = await add('moved first', nextWeekDay(2))
  await state().moveTask(task.id, nextWeekDay(4), 1)
  await state().upsertHabitTemplate(task.id, DAILY)
  const dates = datesOf('moved first')
  assert.equal(new Set(dates).size, dates.length)
  assert.ok(dates.includes(nextWeekDay(4)))
})

test('moving the first task of a series does not bring back its old day', async () => {
  await state().setCurrentWeekStart(nextWeekStart())
  const task = await add('weekly call', nextWeekDay(1))
  await state().upsertHabitTemplate(task.id, { freq: 'weekly', interval: 1, byWeekdays: [2] })
  await state().moveTask(task.id, nextWeekDay(2), 1)
  await state().generateHabitInstancesForWeek(nextWeekStart())
  assert.deepEqual(datesOf('weekly call'), [nextWeekDay(2)])
})

// Days no other test uses, whatever today is: the demo database persists
// between tests and holds 3 tasks a day.
test('duplicating a task adds an open copy right below it, and Undo takes it back', async () => {
  const date = day(40)
  const first = await add('draft hero copy', date, { note: 'two options', due_time: '10:00', color: '#f00', tags: ['acme'], estimate_minutes: 45 })
  const second = await add('send to client', date)
  await state().toggleDone(first.id)

  const copy = await state().duplicateTask(first.id)
  assert.ok(copy && copy.id !== first.id)
  assert.equal(copy.title, 'draft hero copy')
  assert.equal(copy.done, false)
  assert.equal(copy.rolled_over_count, 0)
  assert.deepEqual([copy.note, copy.due_time, copy.color, copy.tags, copy.estimate_minutes], ['two options', '10:00', '#f00', ['acme'], 45])
  assert.ok(copy.order > find(first.id).order && copy.order < find(second.id).order)
  assert.equal(saved(copy.id).title, 'draft hero copy')
  assert.equal(state().toast.message, 'Task duplicated')

  state().toast.action.run()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(find(copy.id), undefined)
  assert.ok(find(first.id))
})

test('the demo limit applies to duplicates', async () => {
  const date = day(41)
  const task = await add('one', date)
  await add('two', date)
  await add('three', date)
  assert.equal(await state().duplicateTask(task.id), null)
  assert.equal(state().toast.message, 'The demo holds 3 tasks a day')
  assert.equal(state().tasks.filter((t) => t.date === date && t.title === 'one').length, 1)
})
