// Runs the real store against the demo's in-browser database.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { addWeeks } from 'date-fns'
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
const { weekStartFromId, getWeekId, getWeekStart, formatDate } = await vite.ssrLoadModule('/src/dates.ts')
const { calculateReviewStreak, isCompletedReview } = await vite.ssrLoadModule('/src/lib/streak.ts')

const state = () => useStore.getState()

test('week ids turn back into their Monday', () => {
  assert.equal(formatDate(weekStartFromId('2026-W51')), '2026-12-14')
  assert.equal(formatDate(weekStartFromId('2027-W01')), '2027-01-04')
  assert.equal(formatDate(weekStartFromId('2026-W53')), '2026-12-28') // 2026 has 53 ISO weeks
  assert.equal(formatDate(weekStartFromId('2026-W01')), '2025-12-29')
  assert.equal(weekStartFromId('2027-W53'), null) // 2027 does not
  assert.equal(weekStartFromId('nonsense'), null)
  for (const id of ['2025-W01', '2026-W10', '2028-W52']) assert.equal(getWeekId(weekStartFromId(id)), id)
})

test('an intention is saved, changed and cleared without a second row', async () => {
  await state().loadReviews()
  assert.equal(await state().saveIntention(weekStartFromId('2026-W51'), '  Finish the draft  '), true)
  assert.equal(state().reviews.find((r) => r.week_id === '2026-W51').intention, 'Finish the draft')
  assert.equal(await state().saveIntention(weekStartFromId('2026-W51'), 'Rest'), true)
  assert.equal(await state().saveIntention(weekStartFromId('2026-W52'), ''), true)
  await state().loadReviews()
  const rows = state().reviews
  assert.equal(rows.filter((r) => r.week_id === '2026-W51').length, 1)
  assert.equal(rows.find((r) => r.week_id === '2026-W51').intention, 'Rest')
  assert.equal(rows.find((r) => r.week_id === '2026-W52').intention, null)
})

test('planning a week does not count as wrapping it up', async () => {
  // The demo seeds wrapped-up weeks before this one, so plan a later week.
  const planned = getWeekStart(addWeeks(new Date(), 5))
  await state().saveIntention(planned, 'Ship it')
  await state().loadReviews()
  const wrapped = state().reviews.filter(isCompletedReview).map((r) => r.week_id)
  assert.equal(state().reviews.find((r) => r.week_id === getWeekId(planned)).intention, 'Ship it')
  assert.equal(wrapped.includes(getWeekId(planned)), false)
  assert.equal(calculateReviewStreak(wrapped, addWeeks(planned, 1)), 1)
})

test('wrapping up keeps the intention set while planning', async () => {
  const existing = state().reviews.find((r) => r.week_id === '2026-W51')
  const now = new Date().toISOString()
  await state().saveReview({
    ...existing, reflection: 'Good week', reviewed_at: now, completed_count: 3, planned_count: 4,
    rolled_over_count: 0, streak: 1, completed_task_ids: [], rolled_over_task_ids: [], updated_at: now,
  })
  await state().loadReviews()
  const row = state().reviews.find((r) => r.week_id === '2026-W51')
  assert.equal(row.intention, 'Rest')
  assert.equal(isCompletedReview(row), true)
})
