import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { demoLimitMessage, SAMPLE_ID_PREFIX } from '../src/lib/demo-limits.ts'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const DAY = '2026-12-17'
const task = (over = {}) => ({ id: Math.random().toString(36), date: DAY, deleted_at: null, done: false, ...over })
const tasks = (count, over) => Array.from({ length: count }, () => task(over))

test('a day takes three tasks, then refuses', () => {
  assert.equal(demoLimitMessage([], DAY), null)
  assert.equal(demoLimitMessage(tasks(2), DAY), null)
  assert.equal(demoLimitMessage(tasks(3), DAY), 'The demo holds 3 tasks a day')
  assert.equal(demoLimitMessage(tasks(3), '2026-12-18'), null)
})

test('the backlog counts as one day', () => {
  assert.equal(demoLimitMessage(tasks(3), null), null)
  assert.equal(demoLimitMessage(tasks(3, { date: null }), null), 'The demo holds 3 backlog tasks')
})

test('samples and deleted tasks do not count; done tasks do', () => {
  const samples = [1, 2, 3].map((n) => task({ id: `${SAMPLE_ID_PREFIX}${n}` }))
  assert.equal(demoLimitMessage([...samples, ...tasks(2)], DAY), null)
  assert.equal(demoLimitMessage(tasks(3, { deleted_at: '2026-12-17T08:00:00Z' }), DAY), null)
  assert.notEqual(demoLimitMessage(tasks(3, { done: true }), DAY), null)
})

test('only the demo is limited, and the typed text survives a refusal', () => {
  const bar = read('components/CaptureBar.tsx')
  assert.match(bar, /isDemoMode \? demoLimitMessage\(/)
  // The bar is cleared only after the limit check (commands clear it earlier, in runCommand).
  const adding = bar.slice(bar.indexOf('const refusal'))
  assert.ok(adding.indexOf('if (refusal)') < adding.indexOf('    reset()\n'))
})

test('the demo header offers sign in on both layouts', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /href="\/login"/)
  assert.match(header, /isDemoMode && !board/)
  assert.match(header, /isDemoMode && board/)
})
