import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MAX_ESTIMATE_MINUTES, formatEstimate, parseEstimate } from '../src/lib/estimate.ts'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('an estimate is written short', () => {
  for (const [minutes, text] of [[5, '5m'], [45, '45m'], [60, '1h'], [90, '1h 30m'], [120, '2h'], [1440, '24h']]) {
    assert.equal(formatEstimate(minutes), text)
  }
})

test('the ways people type a length are read as minutes', () => {
  for (const [text, minutes] of [
    ['45', 45], ['45m', 45], [' 45 min ', 45], ['45 minutes', 45], ['90m', 90],
    ['1h', 60], ['2 hours', 120], ['1h30', 90], ['1h 30m', 90], ['1H 30 MIN', 90],
    ['1.5h', 90], ['1,5h', 90], ['.5h', 30], ['1:30', 90], ['0:45', 45], ['24h', 1440],
  ]) assert.equal(parseEstimate(text), minutes, text)
})

test('anything else is not a length', () => {
  for (const text of ['', ' ', '0', '0m', '0h', 'soon', '-30', '1h 75m', '1:75', '1.5', '1.5h 10m', '25h', '1441', '1h 2h', 'h', 'm']) {
    assert.equal(parseEstimate(text), null, JSON.stringify(text))
  }
  assert.equal(parseEstimate(String(MAX_ESTIMATE_MINUTES)), MAX_ESTIMATE_MINUTES)
})

test('every written length can be typed back', () => {
  for (let minutes = 1; minutes <= MAX_ESTIMATE_MINUTES; minutes += 1) {
    assert.equal(parseEstimate(formatEstimate(minutes)), minutes)
  }
})

test('the row shows the estimate and the details set it', () => {
  assert.match(read('components/TaskRow.tsx'), /formatEstimate\(task\.estimate_minutes\)/)
  assert.match(read('components/TaskDetails.tsx'), /<Section label="Length">/)
})
