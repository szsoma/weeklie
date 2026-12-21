// The week's focus is stored as week_reviews.intention.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, beforeEach, test } from 'node:test'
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
const { getWeekId, getWeekStart, nextWeek, prevWeek } = await vite.ssrLoadModule('/src/dates.ts')
const { getWeekFocus } = await vite.ssrLoadModule('/src/lib/week-focus.ts')

const state = () => useStore.getState()
const week = getWeekStart(new Date())
const row = (weekStart = week) => state().reviews.find((r) => r.week_id === getWeekId(weekStart))
const savedRow = (weekStart = week) =>
  JSON.parse(storage.get('weeklie.demo.v4')).week_reviews.find((r) => r.week_id === getWeekId(weekStart))

function reviewFor(weekStart, overrides = {}) {
  const now = new Date().toISOString()
  return {
    week_id: getWeekId(weekStart), completed_count: 2, planned_count: 3, rolled_over_count: 0,
    reflection: 'Good week', intention: null, viewed_at: now, reviewed_at: now, streak: 1,
    completed_task_ids: [], rolled_over_task_ids: [], created_at: now, updated_at: now, ...overrides,
  }
}

beforeEach(async () => {
  storage.clear()
  state().clearSessionData()
  await state().loadReviews()
})

test('saving a focus creates a row that does not count as reviewed', async () => {
  assert.equal(await state().saveIntention(week, '  Ship the homepage  '), true)
  assert.equal(row().intention, 'Ship the homepage')
  assert.equal(row().reviewed_at, null)
  assert.equal(savedRow().intention, 'Ship the homepage')
  assert.equal(savedRow().reviewed_at, null)
})

test('saving a focus keeps an existing review intact', async () => {
  await state().saveReview(reviewFor(week))
  await state().saveIntention(week, 'Rest')
  assert.equal(row().reflection, 'Good week')
  assert.ok(row().reviewed_at)
  assert.equal(row().intention, 'Rest')
  assert.equal(savedRow().reflection, 'Good week')
  assert.equal(savedRow().intention, 'Rest')
})

test('an empty focus clears it', async () => {
  await state().saveIntention(week, 'Something')
  await state().saveIntention(week, '   ')
  assert.equal(row().intention, null)
  assert.equal(savedRow().intention, null)
})

test('a focus survives a reload', async () => {
  await state().saveIntention(nextWeek(week), 'Plan Q1')
  state().clearSessionData()
  await state().loadReviews()
  assert.equal(getWeekFocus(state().reviews, nextWeek(week)), 'Plan Q1')
})

test('getWeekFocus reads one week and ignores blanks', () => {
  const reviews = [
    reviewFor(week, { intention: '  Launch  ' }),
    reviewFor(prevWeek(week), { intention: '   ' }),
  ]
  assert.equal(getWeekFocus(reviews, week), 'Launch')
  assert.equal(getWeekFocus(reviews, prevWeek(week)), null)
  assert.equal(getWeekFocus(reviews, nextWeek(week)), null)
})

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('the header shows and edits the focus', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /getWeekFocus\(/)
  assert.match(header, /WeekFocus/)
  const focus = read('components/WeekFocus.tsx')
  assert.match(focus, /saveIntention\(/)
  assert.match(focus, /Add a focus/)
})

test('wrap-up asks for next week\'s focus', () => {
  const wrapUp = read('components/WrapUp.tsx')
  assert.match(wrapUp, /What matters most next week\?/)
  assert.match(wrapUp, /saveIntention\(nextWeek\(weekStart\)/)
})

test('the printed week shows the focus', () => {
  assert.match(read('components/PrintWeek.tsx'), /getWeekFocus\(/)
})
