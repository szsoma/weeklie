import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreDeletedTask, revertDayCheckin, revertFields, revertTaskUpdate } from '../src/lib/optimistic.ts'

const task = (id, overrides = {}) => ({ id, title: id, date: '2026-12-07', done: false, order: 1, ...overrides })

test('revertFields restores fields that still hold the failed value', () => {
  const previous = { title: 'Old', done: false }
  const current = { title: 'New', done: false }
  assert.deepEqual(revertFields(current, previous, { title: 'New' }), { title: 'Old', done: false })
})

test('revertFields keeps a field a newer write has changed since', () => {
  const previous = { title: 'Old' }
  const current = { title: 'Newest' } // a later edit landed after the failed 'New'
  assert.deepEqual(revertFields(current, previous, { title: 'New' }), { title: 'Newest' })
})

test('revertTaskUpdate leaves other tasks, including ones added meanwhile, untouched', () => {
  const previous = task('a', { title: 'Old' })
  const tasks = [task('a', { title: 'New' }), task('b', { done: true }), task('added-later')]
  const result = revertTaskUpdate(tasks, previous, { title: 'New' })
  assert.equal(result.find((t) => t.id === 'a').title, 'Old')
  assert.deepEqual(result.slice(1), tasks.slice(1))
})

test('restoreDeletedTask re-adds the task once', () => {
  const deleted = task('a')
  const tasks = [task('b')]
  const restored = restoreDeletedTask(tasks, deleted)
  assert.deepEqual(restored.map((t) => t.id), ['b', 'a'])
  assert.equal(restoreDeletedTask(restored, deleted).length, 2)
})

test('revertDayCheckin removes a still-pending new check-in', () => {
  const checkins = [{ id: 'pending-2026-12-07', date: '2026-12-07', energy: 3 }, { id: 'x', date: '2026-12-08', energy: 2 }]
  assert.deepEqual(revertDayCheckin(checkins, '2026-12-07', undefined, { energy: 3 }).map((c) => c.id), ['x'])
})

test('revertDayCheckin keeps a check-in a newer write already saved', () => {
  const checkins = [{ id: 'server-id', date: '2026-12-07', energy: 4 }]
  assert.deepEqual(revertDayCheckin(checkins, '2026-12-07', undefined, { energy: 3 }), checkins)
})

test('revertDayCheckin restores only the failed field on an existing check-in', () => {
  const previous = { id: 'c', date: '2026-12-07', energy: 2, mood: 'Calm' }
  const checkins = [{ id: 'c', date: '2026-12-07', energy: 5, mood: 'Focused' }]
  const [result] = revertDayCheckin(checkins, '2026-12-07', previous, { energy: 5 })
  assert.deepEqual(result, { id: 'c', date: '2026-12-07', energy: 2, mood: 'Focused' })
})
