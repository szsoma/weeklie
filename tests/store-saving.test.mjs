// What the real store does when saving or loading fails, and with repeating
// tasks. Runs against the demo's in-browser database, fresh for every test.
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
globalThis.window = { location: { pathname: '/', hash: '', search: '', reload() {} } }

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { useStore } = await vite.ssrLoadModule('/src/store.ts')
const { supabase } = await vite.ssrLoadModule('/src/lib/supabase.ts')
const { resetDemo } = await vite.ssrLoadModule('/src/lib/demo-client.ts')
const { formatDate, getWeekId, getWeekStart } = await vite.ssrLoadModule('/src/dates.ts')

const state = () => useStore.getState()
const day = (n) => formatDate(addDays(new Date(), n))
const find = (id) => state().tasks.find((task) => task.id === id)
const saved = (id) => JSON.parse(storage.get('weeklie.demo.v4')).tasks.find((task) => task.id === id)
const add = (title, date, options) => state().addTask(title, date, { silent: true, ...options })
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

const realFrom = supabase.from
/** Requests to `table` fail, like without a connection, until `online()`. */
function offline(table, operation) {
  const failed = new Proxy({}, {
    get: (_, key) => key === 'then'
      ? (...handlers) => Promise.resolve({ data: null, error: { message: 'offline' } }).then(...handlers)
      : () => failed,
  })
  supabase.from = (name) => name === table ? { ...realFrom(name), [operation]: () => failed } : realFrom(name)
}
const online = () => { supabase.from = realFrom }

const errors = console.error
beforeEach(async () => {
  online()
  console.error = () => {}
  resetDemo()
  state().clearSessionData()
  await state().load()
  await state().setCurrentWeekStart(getWeekStart(new Date()))
})
after(() => { console.error = errors })

// --- Saving fails -----------------------------------------------------------

test('a change that was not saved is taken back, and Retry makes it again', async () => {
  const task = await add('before', day(0))
  offline('tasks', 'update')
  assert.equal(await state().updateTask(task.id, { title: 'after' }), false)
  assert.equal(find(task.id).title, 'before')
  assert.match(state().toast.message, /Couldn't save/)
  assert.equal(state().toast.action.label, 'Retry')

  online()
  state().toast.action.run()
  await settle()
  assert.equal(saved(task.id).title, 'after')
})

test('ticking off says when it was not saved', async () => {
  const task = await add('tick', day(0))
  offline('tasks', 'update')
  await state().toggleDone(task.id)
  assert.equal(find(task.id).done, false)
  assert.equal(state().toast.action.label, 'Retry')

  online()
  state().toast.action.run()
  await settle()
  assert.equal(saved(task.id).done, true)
})

test('Retry is gone once the task has changed again, so it never brings back an old value', async () => {
  const task = await add('task', day(0))
  const other = await add('other', day(0))
  const attempts = [
    () => state().updateTask(task.id, { note: 'old' }),
    () => state().toggleDone(task.id),
    () => state().moveTask(task.id, day(1), 1),
    () => state().carryTasks([other.id, task.id], day(1)),
    () => state().deleteTask(task.id),
  ]
  for (const attempt of attempts) {
    offline('tasks', 'update')
    await attempt()
    assert.equal(state().toast.action.label, 'Retry')
    online()
    await state().updateTask(task.id, { note: 'new' })
    assert.equal(state().toast, null)
  }

  offline('tasks', 'update')
  await state().updateTask(task.id, { note: 'old' })
  online()
  await state().updateTask(other.id, { note: 'elsewhere' })
  assert.equal(state().toast.action.label, 'Retry') // still true for its own task
})

test('moves report whether they worked', async () => {
  const task = await add('move', day(0))
  offline('tasks', 'update')
  assert.equal(await state().moveTask(task.id, day(1), 1), false)
  assert.equal(await state().moveTasksToBacklog([task.id]), false)
  assert.equal(await state().carryTasks([task.id], day(1)), false)
  assert.equal(await state().deleteTask(task.id), false)
  assert.equal(find(task.id).date, day(0))
  assert.equal(state().toast.action.label, 'Retry')

  online()
  assert.equal(await state().moveTask(task.id, day(1), 1), true)
  assert.equal(await state().moveTasksToBacklog([task.id]), true)
  assert.equal(await state().carryTasks([task.id], day(1)), true)
  assert.equal(await state().deleteTask(task.id), true)
})

test('carrying several tasks reports them together, and Retry carries them all', async () => {
  const ids = [(await add('one', day(0))).id, (await add('two', day(0))).id]
  offline('tasks', 'update')
  assert.equal(await state().carryTasks(ids, day(1)), false)
  assert.equal(state().toast.message, "Couldn't move 2 tasks.")

  online()
  state().toast.action.run()
  await settle()
  assert.deepEqual(ids.map((id) => saved(id).date), [day(1), day(1)])
})

test('a failed wrap-up leaves the other weeks alone', async () => {
  const [review] = state().reviews
  offline('week_reviews', 'select')
  const saving = state().saveReview({ ...review, reflection: 'lost' })
  useStore.setState({ reviews: state().reviews.concat({ ...review, week_id: '2030-W01' }) }) // saved meanwhile
  assert.equal(await saving, false)
  assert.equal(state().reviews.find((item) => item.week_id === review.week_id).reflection, review.reflection)
  assert.ok(state().reviews.some((item) => item.week_id === '2030-W01'))
})

// --- Loading fails ----------------------------------------------------------

for (const table of ['tasks', 'week_reviews', 'habit_templates']) {
  test(`the first load says so when ${table} cannot be read`, async () => {
    state().clearSessionData()
    assert.equal(state().isLoading, true)
    offline(table, 'select')
    await state().load()
    assert.deepEqual([state().isLoading, state().loadFailed, state().loadedAt], [false, true, null])

    online()
    await state().load()
    assert.deepEqual([state().isLoading, state().loadFailed], [false, false])
    assert.ok(state().loadedAt > 0)
    assert.ok(state().tasks.length > 0)
  })
}

test('a refresh brings in changes from another device; a failed one changes nothing', async () => {
  const task = await add('here', day(0))
  await realFrom('tasks').update({ title: 'renamed elsewhere' }).eq('id', task.id)

  offline('tasks', 'select')
  await state().load()
  assert.equal(find(task.id).title, 'here')
  assert.equal(state().loadFailed, false)

  online()
  await state().load()
  assert.equal(find(task.id).title, 'renamed elsewhere')
})

test('a refresh that overlaps with a save does not undo it on screen', async () => {
  const task = await add('old title', day(0))
  const refresh = state().load() // reads the old title…
  const rename = state().updateTask(task.id, { title: 'new title' })
  // …and its answer arrives only after the rename.
  const { tasks } = state()
  await Promise.all([refresh, rename])
  assert.equal(find(task.id).title, 'new title')
  assert.equal(tasks.find((item) => item.id === task.id).title, 'new title')
})

// --- Repeating tasks --------------------------------------------------------

const DAILY = { freq: 'daily', interval: 1, byWeekdays: [] }
const nextWeek = () => getWeekStart(addDays(new Date(), 7))
const weekDay = (n) => formatDate(addDays(nextWeek(), n))
const datesOf = (title) => state().tasks.filter((task) => task.title === title).map((task) => task.date).sort()

/** "water plants", daily from next week's Monday, with that week on screen. */
async function addRepeating(options) {
  await state().setCurrentWeekStart(nextWeek())
  const first = await add('water plants', weekDay(0), options)
  await state().upsertHabitTemplate(first.id, DAILY)
  assert.equal(datesOf('water plants').length, 7)
  return first
}
const copyOn = (n) => state().tasks.find((task) => task.title === 'water plants' && task.date === weekDay(n))

test('copies of a repeating task keep its tags', async () => {
  await addRepeating({ tags: ['home'] })
  assert.deepEqual(copyOn(3).tags, ['home'])
})

test('deleting the first task of a repeat skips that day and keeps the repeat going', async () => {
  const first = await addRepeating()
  await state().deleteTask(first.id)
  assert.deepEqual(datesOf('water plants'), [1, 2, 3, 4, 5, 6].map(weekDay))
  assert.match(state().toast.message, /deleted\. Next one: /)

  // Nor does the day come back, and the week after is filled as before.
  await state().loadHabitInstancesForWeek(nextWeek())
  await state().generateHabitInstancesForWeek(nextWeek())
  await state().loadHabitInstancesForWeek(addDays(nextWeek(), 7))
  await state().generateHabitInstancesForWeek(addDays(nextWeek(), 7))
  assert.deepEqual(datesOf('water plants'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(weekDay))

  // The same after a reload.
  await state().load()
  assert.equal(datesOf('water plants').length, 13)
})

test('Undo brings that day back', async () => {
  const first = await addRepeating()
  await state().toggleDone(first.id)
  await state().deleteTask(first.id)
  state().toast.action.run()
  await settle()
  assert.deepEqual(datesOf('water plants'), [0, 1, 2, 3, 4, 5, 6].map(weekDay))
  assert.equal(find(first.id).date, weekDay(0))
  assert.equal(find(first.id).done, true)
  await state().load()
  assert.deepEqual(datesOf('water plants'), [0, 1, 2, 3, 4, 5, 6].map(weekDay))
})

test('a copy that was changed is left alone when the repeat moves on', async () => {
  const first = await addRepeating()
  const tuesday = copyOn(1)
  await state().updateTask(tuesday.id, { note: 'only the ferns' })
  await state().toggleDone(copyOn(2).id)
  await state().deleteTask(first.id)
  assert.equal(find(tuesday.id).note, 'only the ferns')
  assert.equal(find(first.id).date, weekDay(3))
  assert.deepEqual(datesOf('water plants'), [1, 2, 3, 4, 5, 6].map(weekDay))
})

test('deleting the first task when it cannot be saved leaves everything as it was', async () => {
  const first = await addRepeating()
  offline('tasks', 'update')
  assert.equal(await state().deleteTask(first.id), false)
  assert.deepEqual(datesOf('water plants'), [0, 1, 2, 3, 4, 5, 6].map(weekDay))
  assert.equal(state().toast.action.label, 'Retry')
})

test('undoing an add takes its copies back too', async () => {
  const first = await addRepeating()
  await state().deleteTask(first.id, { silent: true })
  assert.deepEqual(datesOf('water plants'), [])
  await state().generateHabitInstancesForWeek(nextWeek())
  assert.deepEqual(datesOf('water plants'), [])
})

// --- Wrap up ----------------------------------------------------------------

test('a week that has not started cannot be wrapped up', async () => {
  await state().setCurrentWeekStart(nextWeek())
  state().setWrapUpOpen(true)
  assert.equal(state().wrapUpOpen, false)
  assert.match(state().toast.message, /once it has started/)

  await state().setCurrentWeekStart(getWeekStart(new Date()))
  state().setWrapUpOpen(true)
  assert.equal(state().wrapUpOpen, true)
  assert.ok(getWeekId(state().currentWeekStart))
})
