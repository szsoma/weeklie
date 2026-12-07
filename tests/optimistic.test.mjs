import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreDeletedTask, revertFields, revertTaskUpdate } from '../src/lib/optimistic.ts'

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

