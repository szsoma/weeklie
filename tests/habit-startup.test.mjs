import assert from 'node:assert/strict'
import test from 'node:test'
import * as startup from '../src/lib/habit-startup.ts'

test('habit week generation waits for instances and skips after a load failure', async () => {
  const calls = []
  const deps = {
    loadInstances: async () => { calls.push('instances'); return true },
    generate: async () => { calls.push('generate') },
  }
  assert.equal(await startup.loadHabitWeek(new Date(2026, 9, 5), deps), true)
  assert.deepEqual(calls, ['instances', 'generate'])
  calls.length = 0
  assert.equal(await startup.loadHabitWeek(new Date(2026, 9, 5), {
    ...deps,
    loadInstances: async () => false,
  }), false)
  assert.deepEqual(calls, [])
})
