import assert from 'node:assert/strict'
import test from 'node:test'
import { formatWeekMeta } from '../src/dates.ts'

test('labels a mid-year week', () => {
  assert.equal(formatWeekMeta(new Date(2026, 11, 7)), 'Week 50 · 2026')
})

test('uses the ISO week-year across New Year (53-week year)', () => {
  assert.equal(formatWeekMeta(new Date(2026, 11, 28)), 'Week 53 · 2026')
})

test('first ISO week of the next year', () => {
  assert.equal(formatWeekMeta(new Date(2027, 0, 4)), 'Week 1 · 2027')
})
