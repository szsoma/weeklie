import assert from 'node:assert/strict'
import test from 'node:test'
import { getRolloverBadge } from '../src/lib/task-badges.ts'

test('no badge for tasks that never slipped', () => {
  assert.equal(getRolloverBadge({ done: false, rolled_over_count: 0 }), null)
})

test('no badge once a task is done', () => {
  assert.equal(getRolloverBadge({ done: true, rolled_over_count: 4 }), null)
})

test('a task moved once gets a singular title', () => {
  assert.deepEqual(getRolloverBadge({ done: false, rolled_over_count: 1 }), {
    label: '↻1', title: 'Moved forward 1 time', chronic: false,
  })
})

test('three or more moves is chronic, matching the review nudge', () => {
  assert.deepEqual(getRolloverBadge({ done: false, rolled_over_count: 3 }), {
    label: '↻3', title: 'Moved forward 3 times', chronic: true,
  })
})
