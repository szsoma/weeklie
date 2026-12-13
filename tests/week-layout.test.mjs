import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldCollapseDay } from '../src/lib/week-layout.ts'

test('an empty past day collapses', () => {
  assert.equal(shouldCollapseDay('2026-12-07', '2026-12-13', 0), true)
})

test('today never collapses, even when empty', () => {
  assert.equal(shouldCollapseDay('2026-12-13', '2026-12-13', 0), false)
})

test('future days never collapse', () => {
  assert.equal(shouldCollapseDay('2026-12-14', '2026-12-13', 0), false)
})

test('a past day with tasks stays open', () => {
  assert.equal(shouldCollapseDay('2026-12-07', '2026-12-13', 2), false)
})
