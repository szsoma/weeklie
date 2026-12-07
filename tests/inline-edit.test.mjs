import assert from 'node:assert/strict'
import test from 'node:test'
import { createEditGate, resolveTitleCommit } from '../src/lib/inline-edit.ts'

test('a cleared title asks for deletion', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', '   '), { kind: 'delete' })
})

test('an unchanged title (after trimming) sends no write', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', '  Buy milk '), { kind: 'noop' })
})

test('a changed title is trimmed and saved', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', ' Buy oat milk '), { kind: 'update', title: 'Buy oat milk' })
})

test('the gate lets an edit end exactly once', () => {
  const gate = createEditGate()
  assert.equal(gate.close(), false, 'nothing to end before the edit starts')
  gate.open()
  assert.equal(gate.close(), true, 'Enter or Escape ends the edit')
  assert.equal(gate.close(), false, 'the blur that follows is ignored')
  gate.open()
  gate.open()
  assert.equal(gate.close(), true)
  assert.equal(gate.close(), false)
})
