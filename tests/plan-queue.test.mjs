import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildPlanQueue, countByDay } from '../src/lib/plan-queue.ts'

const task = (id, fields = {}) => ({
  id, title: id, date: null, done: false, deleted_at: null, order: 1, rolled_over_count: 0, ...fields,
})
const TODAY = '2026-12-16'
const ids = (queue) => queue.map((item) => `${item.source}:${item.task.id}`)

test('leftovers come first, then the backlog in its order', () => {
  const tasks = [
    task('b2', { order: 2 }), task('b1', { order: 1 }),
    task('old', { date: '2026-12-14' }), task('older', { date: '2026-12-10', rolled_over_count: 2 }),
    task('today', { date: TODAY }), task('later', { date: '2026-12-20' }),
  ]
  assert.deepEqual(ids(buildPlanQueue(tasks, { todayKey: TODAY, habitTaskIds: new Set() })),
    ['earlier:older', 'earlier:old', 'backlog:b1', 'backlog:b2'])
})

test('done, deleted and repeating tasks are left out', () => {
  const tasks = [
    task('done', { done: true }), task('gone', { deleted_at: '2026-12-01' }),
    task('habit', { date: '2026-12-14' }), task('keep'),
  ]
  assert.deepEqual(ids(buildPlanQueue(tasks, { todayKey: TODAY, habitTaskIds: new Set(['habit']) })), ['backlog:keep'])
})

test('until repeats are known, leftovers wait but the backlog is listed', () => {
  const tasks = [task('old', { date: '2026-12-14' }), task('b')]
  assert.deepEqual(ids(buildPlanQueue(tasks, { todayKey: TODAY, habitTaskIds: null })), ['backlog:b'])
})

test('only the asked tasks, when given', () => {
  const tasks = [task('a'), task('b'), task('c', { date: '2026-12-14' })]
  assert.deepEqual(ids(buildPlanQueue(tasks, { todayKey: TODAY, habitTaskIds: new Set(), only: ['c', 'b'] })),
    ['earlier:c', 'backlog:b'])
})

test('countByDay counts open tasks per day of the week', () => {
  const days = ['2026-12-14', '2026-12-15', '2026-12-16']
  const tasks = [
    task('a', { date: '2026-12-14' }), task('b', { date: '2026-12-14' }),
    task('c', { date: '2026-12-14', done: true }), task('d', { date: '2026-12-16', deleted_at: 'x' }),
    task('e', { date: '2026-12-30' }),
  ]
  assert.deepEqual(countByDay(tasks, days), { '2026-12-14': 2, '2026-12-15': 0, '2026-12-16': 0 })
})

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('Plan mode: keys, a fixed queue, Undo instead of confirm, and its entry points', () => {
  const plan = read('components/PlanMode.tsx')
  assert.match(plan, /role="dialog"/)
  assert.match(plan, /useFocusTrap\(/)
  assert.match(plan, /useState\(\(\) => buildPlanQueue\(/)
  assert.match(plan, /dateForDigit\(/)
  assert.match(plan, /canMoveTo\(/)
  assert.doesNotMatch(plan, /window\.confirm/)
  assert.match(read('hooks/useGlobalShortcuts.ts'), /case 'p'/)
  assert.match(read('components/WeekHeader.tsx'), /title="Plan the week \(P\)"/)
  assert.match(read('components/AppMenu.tsx'), /Plan the week/)
  assert.match(read('components/WrapUp.tsx'), /openPlan\(\)/)
  assert.match(read('lib/slash-commands.ts'), /id: 'plan'/)
  assert.match(read('lib/shortcuts.ts'), /'Plan the week', 'P'/)
})
