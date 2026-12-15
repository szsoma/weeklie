import assert from 'node:assert/strict'
import test from 'node:test'
import { pickDropTarget } from '../src/lib/drop-target.ts'

const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height })
const saturday = { id: 'sat', rect: box(0, 0, 100, 100) }
const sunday = { id: 'sun', rect: box(0, 110, 100, 100) }
const rows = [
  { id: 'sat-1', zoneId: 'sat', rect: box(0, 20, 100, 40) },
  // Scrolled out of view inside Saturday, so its box lies behind Sunday.
  { id: 'sat-hidden', zoneId: 'sat', rect: box(0, 120, 100, 40) },
  { id: 'sun-1', zoneId: 'sun', rect: box(0, 130, 100, 40) },
]
const pick = (x, y, zones = [saturday, sunday]) => pickDropTarget({ x, y }, zones, rows)

test('picks the task under the pointer, or the day when there is none', () => {
  assert.equal(pick(50, 30), 'sat-1')
  assert.equal(pick(50, 80), 'sat')
})

test('a task scrolled out of view never catches a drop on the day below it', () => {
  assert.equal(pick(50, 125), 'sun')
  assert.equal(pick(50, 150), 'sun-1')
})

test('the zone in front wins', () => {
  const backlog = { id: 'backlog', rect: box(0, 0, 200, 200) }
  assert.equal(pick(50, 150, [backlog, saturday, sunday]), 'backlog')
})

test('past days and empty space take no drops', () => {
  assert.equal(pick(50, 30, [{ ...saturday, blocked: true }, sunday]), null)
  assert.equal(pick(500, 500), null)
})
