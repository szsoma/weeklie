process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { canMoveTo, dateForDigit, weekdayForDigit } from '../src/lib/week-keys.ts'

const WEEK = new Date(2026, 11, 14) // Monday, Dec 14
const NEXT = new Date(2026, 11, 21)
const days = (start) => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(start); d.setDate(d.getDate() + i)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})

test('1 to 7 are Monday to Sunday; other keys are not days', () => {
  assert.equal(weekdayForDigit('1'), 0)
  assert.equal(weekdayForDigit('7'), 6)
  for (const key of ['0', '8', '9', 'a', '', '11', 'F1']) assert.equal(weekdayForDigit(key), null, key)
})

test('a digit names a day of the week on screen', () => {
  assert.equal(dateForDigit('5', WEEK), '2026-12-18')
  assert.equal(dateForDigit('1', NEXT), '2026-12-21')
  assert.equal(dateForDigit('7', NEXT), '2026-12-27')
  assert.equal(dateForDigit('8', WEEK), null)
})

test('a task moves to today or later in the current week', () => {
  const today = '2026-12-16'
  assert.equal(canMoveTo('2026-12-16', days(WEEK), today), true)
  assert.equal(canMoveTo('2026-12-20', days(WEEK), today), true)
  assert.equal(canMoveTo('2026-12-15', days(WEEK), today), false)
})

test('any day of a future week is fine, and days outside the week are not', () => {
  assert.equal(canMoveTo('2026-12-21', days(NEXT), '2026-12-16'), true)
  assert.equal(canMoveTo('2026-12-21', days(WEEK), '2026-12-16'), false)
})

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('the store moves the focused task by date and reuses the rule', () => {
  const store = read('store.ts')
  assert.match(store, /moveFocusedTaskTo: async/)
  assert.match(store, /canMoveTo\(/)
})

test('rows take 1 to 7 and I', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /dateForDigit\(/)
  assert.match(row, /moveFocusedTaskTo\(/)
  assert.match(row, /IMPORTANT_COLOR/)
})

test('global keys change weeks, jump to days, open wrap-up and undo', () => {
  const hook = read('hooks/useGlobalShortcuts.ts')
  for (const key of [',', '.', 'w']) assert.ok(hook.includes(`case '${key}'`), key)
  assert.match(hook, /dateForDigit\(/)
  assert.match(hook, /label === 'Undo'/)
  // Undo must not take over Cmd+Z while typing.
  const undo = hook.indexOf("label === 'Undo'")
  assert.ok(hook.lastIndexOf('isEditableShortcutTarget', undo) !== -1)
})

test('the shortcut list names the new keys', () => {
  const list = read('lib/shortcuts.ts')
  for (const text of ['Previous or next week', 'Go to a day', 'Move a task to a day', 'Mark important', 'Wrap up the week', 'Undo']) {
    assert.ok(list.includes(text), text)
  }
})

test('buttons and the demo hint at the keys', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /title="Previous week \( , \)"/)
  assert.match(header, /title="Next week \( \. \)"/)
  assert.match(header, /title="Wrap up the week \(W\)"/)
  assert.match(header, /title="Go to this week \(T\)"/)
  assert.match(read('components/TaskDetails.tsx'), /Press I on a selected task/)
  assert.match(read('lib/demo-client.ts'), /press 1 to 7 for Monday to Sunday/)
})

test('rename, duplicate and bracket keys are wired and listed', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /key === 'd'/)
  assert.match(row, /key === 'e' \|\| event\.key === 'F2'/)
  assert.match(row, /focusTaskTitle\(\)/)
  const hook = read('hooks/useGlobalShortcuts.ts')
  assert.match(hook, /case '\[':/)
  assert.match(hook, /case '\]':/)
  const list = read('lib/shortcuts.ts')
  assert.match(list, /'Rename a task', 'E or F2'/)
  assert.match(list, /'Duplicate a task', 'D'/)
  assert.match(read('components/TaskDetails.tsx'), /Press D on a selected task to duplicate it/)
  assert.match(read('components/FeaturesScreen.tsx'), /E renames it and D duplicates it/)
})
