import assert from 'node:assert/strict'
import test from 'node:test'
import { findDueTimeTokens, findPendingDueTimeToken, parseDueTimeToken } from '../src/lib/due-time-token.ts'

test('@HH:MM sets the due time and is removed from the title', () => {
  assert.deepEqual(parseDueTimeToken('Lunch with Anna @12:00'), { title: 'Lunch with Anna', dueTime: '12:00' })
  assert.deepEqual(parseDueTimeToken('@9:05 standup'), { title: 'standup', dueTime: '09:05' })
  assert.deepEqual(parseDueTimeToken('Call @17:30 mom'), { title: 'Call mom', dueTime: '17:30' })
})

test('hour-only, dot separator and am/pm forms are understood', () => {
  assert.equal(parseDueTimeToken('Gym @18').dueTime, '18:00')
  assert.equal(parseDueTimeToken('Gym @7').dueTime, '07:00')
  assert.equal(parseDueTimeToken('Gym @12.30').dueTime, '12:30')
  assert.equal(parseDueTimeToken('Gym @9am').dueTime, '09:00')
  assert.equal(parseDueTimeToken('Gym @9:15PM').dueTime, '21:15')
  assert.equal(parseDueTimeToken('Gym @12am').dueTime, '00:00')
  assert.equal(parseDueTimeToken('Gym @12pm').dueTime, '12:00')
})

test('the last valid token wins and every recognised token is stripped', () => {
  assert.deepEqual(parseDueTimeToken('Pay @9 rent @14:00'), { title: 'Pay rent', dueTime: '14:00' })
})

test('text that is not a time token is left alone', () => {
  const none = (title) => assert.deepEqual(parseDueTimeToken(title), { title, dueTime: null })
  none('Email bob@12.com')
  none('Ping @anna')
  none('Meet @25:00')
  none('Meet @12:60')
  none('Meet @13pm')
  none('Meet @0am')
  none('Meet @12:00x')
  none('Plain task')
})

test('a title made only of a token keeps the text so the task is not empty', () => {
  assert.deepEqual(parseDueTimeToken('@12:00'), { title: '@12:00', dueTime: null })
})

test('named times map to fixed hours', () => {
  assert.deepEqual(parseDueTimeToken('Run @morning'), { title: 'Run', dueTime: '09:00' })
  assert.equal(parseDueTimeToken('Lunch @noon').dueTime, '12:00')
  assert.equal(parseDueTimeToken('Call @Afternoon').dueTime, '15:00')
  assert.equal(parseDueTimeToken('Read @evening').dueTime, '20:00')
  assert.equal(parseDueTimeToken('Read @evenings').dueTime, null)
})

test('token ranges cover the @ and the time, not the leading space', () => {
  assert.deepEqual(findDueTimeTokens('Lunch @12:00 now'), [{ start: 6, end: 12, time: '12:00' }])
  assert.deepEqual(findDueTimeTokens('@noon x'), [{ start: 0, end: 5, time: '12:00' }])
  assert.deepEqual(findDueTimeTokens('mail bob@12'), [])
})

test('a token still being typed at the end is reported as pending', () => {
  assert.equal(findPendingDueTimeToken('Lunch @'), 6)
  assert.equal(findPendingDueTimeToken('Lunch @1'), 6)
  assert.equal(findPendingDueTimeToken('Lunch @12:'), 6)
  assert.equal(findPendingDueTimeToken('Lunch @9p'), 6)
  assert.equal(findPendingDueTimeToken('Lunch @mor'), 6)
  assert.equal(findPendingDueTimeToken('Lunch @anna'), null)
  assert.equal(findPendingDueTimeToken('Lunch @12 '), null)
  assert.equal(findPendingDueTimeToken('bob@'), null)
})

test('an @ day being typed is marked too', () => {
  assert.equal(findPendingDueTimeToken('call @fr'), 5)
  assert.equal(findPendingDueTimeToken('call @tom'), 5)
  assert.equal(findPendingDueTimeToken('call @next-w'), 5)
  assert.equal(findPendingDueTimeToken('call @xyz'), null)
})
