import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MAX_PASTED_TASKS, readPastedLines } from '../src/lib/paste-lines.ts'

const lines = (text) => readPastedLines(text)?.lines ?? null

test('one line is not a list', () => {
  assert.equal(readPastedLines('call Anna fri'), null)
  assert.equal(readPastedLines('call Anna\n\n'), null)
  assert.equal(readPastedLines(''), null)
})

test('lines become tasks; blank lines go', () => {
  assert.deepEqual(lines('a\n\nb'), ['a', 'b'])
  assert.deepEqual(lines('gym fri 7am\r\npay rent tomorrow\r\n'), ['gym fri 7am', 'pay rent tomorrow'])
  assert.deepEqual(lines('  a  \n\tb'), ['a', 'b'])
})

test('bullets, numbers and checkboxes are removed', () => {
  assert.deepEqual(
    lines('- one\n* two\n• three\n– four\n1. five\n2) six\n[ ] seven\n[x] eight\n- [ ] gym fri\n☐ ten'),
    ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'gym fri', 'ten'],
  )
})

test('a line that is only a marker is dropped; words that look like markers stay', () => {
  assert.deepEqual(lines('-\nreal task\n*\nanother'), ['real task', 'another'])
  assert.deepEqual(lines('-5 degrees check\n2024 budget'), ['-5 degrees check', '2024 budget'])
})

test(`at most ${MAX_PASTED_TASKS} tasks, and the rest is counted`, () => {
  const many = Array.from({ length: 60 }, (_, i) => `task ${i + 1}`).join('\n')
  const read = readPastedLines(many)
  assert.equal(read.lines.length, MAX_PASTED_TASKS)
  assert.equal(read.lines.at(-1), `task ${MAX_PASTED_TASKS}`)
  assert.equal(read.skipped, 10)
})

test('the bar splits a paste only into an empty bar, and checks the demo limit per task', () => {
  const bar = readFileSync(new URL('../src/components/CaptureBar.tsx', import.meta.url), 'utf8')
  assert.match(bar, /onPaste=/)
  assert.match(bar, /text\.trim\(\) !== ''/)
  assert.match(bar, /readPastedLines\(/)
  const paste = bar.slice(bar.indexOf('const addPastedList'))
  assert.ok(paste.indexOf('demoLimitMessage(') !== -1 && paste.indexOf('demoLimitMessage(') < paste.indexOf('await addTask('))
  assert.match(paste, /silent: true/)
})
