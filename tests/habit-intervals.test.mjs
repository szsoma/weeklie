import assert from 'node:assert/strict'
import test from 'node:test'
import { formatDate } from '../src/dates.ts'
import * as habits from '../src/lib/habits.ts'

const { getDueDatesForWeek } = habits

const dates = (rule, week, anchor) =>
  getDueDatesForWeek(rule, new Date(`${week}T00:00:00`), new Date(`${anchor}T00:00:00`)).map(formatDate)

test('daily interval follows the base date across week boundaries', () => {
  const rule = { freq: 'daily', interval: 2, byWeekdays: [] }
  assert.deepEqual(dates(rule, '2026-10-05', '2026-10-05'), ['2026-10-05', '2026-10-07', '2026-10-09', '2026-10-11'])
  assert.deepEqual(dates(rule, '2026-10-12', '2026-10-05'), ['2026-10-13', '2026-10-15', '2026-10-17'])
})

test('biweekly and custom weekly rules skip intervening weeks', () => {
  const biweekly = { freq: 'weekly', interval: 2, byWeekdays: [3] }
  assert.deepEqual(dates(biweekly, '2026-09-28', '2026-09-30'), ['2026-09-30'])
  assert.deepEqual(dates(biweekly, '2026-10-05', '2026-09-30'), [])
  assert.deepEqual(dates(biweekly, '2026-10-12', '2026-09-30'), ['2026-10-14'])

  const custom = { freq: 'weekly', interval: 3, byWeekdays: [1, 3] }
  assert.deepEqual(dates(custom, '2026-10-05', '2026-10-06'), ['2026-10-07'])
  assert.deepEqual(dates(custom, '2026-10-26', '2026-10-06'), ['2026-10-26', '2026-10-28'])
})

test('monthly and yearly intervals respect calendar periods and missing dates', () => {
  const everyOtherMonth = { freq: 'monthly', interval: 2, byWeekdays: [], startDayOfMonth: 15 }
  assert.deepEqual(dates(everyOtherMonth, '2026-02-09', '2026-01-15'), [])
  assert.deepEqual(dates(everyOtherMonth, '2026-03-09', '2026-01-15'), ['2026-03-15'])

  const monthly = { freq: 'monthly', interval: 2, byWeekdays: [], startDayOfMonth: 31 }
  assert.deepEqual(dates(monthly, '2026-01-26', '2026-01-31'), ['2026-01-31'])
  assert.deepEqual(dates(monthly, '2026-02-23', '2026-01-31'), [])
  assert.deepEqual(dates(monthly, '2026-03-30', '2026-01-31'), ['2026-03-31'])

  const yearly = { freq: 'yearly', interval: 2, byWeekdays: [], startDayOfMonth: 29, startMonth: 2 }
  assert.deepEqual(dates(yearly, '2025-02-24', '2024-02-29'), [])
  assert.deepEqual(dates(yearly, '2028-02-28', '2024-02-29'), ['2028-02-29'])

  const everyOtherYear = { freq: 'yearly', interval: 2, byWeekdays: [], startDayOfMonth: 5, startMonth: 6 }
  assert.deepEqual(dates(everyOtherYear, '2025-06-02', '2024-06-05'), [])
  assert.deepEqual(dates(everyOtherYear, '2026-06-01', '2024-06-05'), ['2026-06-05'])
})

test('habit anchor stays at the original planned date after moving its base task', () => {
  const task = {
    planned_date: '2026-09-30',
    date: '2026-10-05',
    created_at: new Date(2026, 8, 29, 12).toISOString(),
  }
  assert.equal(formatDate(habits.getHabitAnchorDate(task)), '2026-09-30')
  assert.equal(formatDate(habits.getHabitAnchorDate({ ...task, planned_date: null, date: null })), '2026-09-29')
})

test('a repeat on the 31st falls on the last day of shorter months', () => {
  const monthly = { freq: 'monthly', interval: 1, byWeekdays: [], startDayOfMonth: 31 }
  assert.deepEqual(dates(monthly, '2027-01-25', '2026-12-31'), ['2027-01-31'])
  assert.deepEqual(dates(monthly, '2027-02-22', '2026-12-31'), ['2027-02-28'])
  assert.deepEqual(dates(monthly, '2027-04-26', '2026-12-31'), ['2027-04-30'])
  assert.deepEqual(dates(monthly, '2028-02-28', '2026-12-31'), ['2028-02-29'])
  // Exactly once in every month of two years.
  const months = []
  for (let week = 0; week < 106; week += 1) {
    const monday = new Date(2026, 11, 28 + week * 7)
    months.push(...getDueDatesForWeek(monthly, monday, new Date(2026, 11, 31)).map((day) => formatDate(day).slice(0, 7)))
  }
  assert.equal(new Set(months).size, months.length)
  assert.ok(months.length >= 24)

  const leapDay = { freq: 'yearly', interval: 1, byWeekdays: [], startDayOfMonth: 29, startMonth: 2 }
  assert.deepEqual(dates(leapDay, '2027-02-22', '2024-02-29'), ['2027-02-28'])
  assert.deepEqual(dates(leapDay, '2028-02-28', '2024-02-29'), ['2028-02-29'])
})

test('the next day of a repeat is found however far away it is', () => {
  const next = (rule, anchor, from, accepts = () => true) =>
    habits.findRepeatDay(rule, new Date(`${anchor}T00:00:00`), from, accepts)
  const weekly = { freq: 'weekly', interval: 1, byWeekdays: [1, 4] }
  assert.equal(next(weekly, '2026-12-21', '2026-12-22'), '2026-12-24')
  assert.equal(next(weekly, '2026-12-21', '2026-12-25'), '2026-12-28')
  assert.equal(next(weekly, '2026-12-21', '2026-12-22', (day) => day !== '2026-12-24'), '2026-12-28')
  assert.equal(next({ freq: 'weekly', interval: 2, byWeekdays: [1] }, '2026-12-21', '2026-12-22'), '2027-01-04')
  assert.equal(next({ freq: 'yearly', interval: 5, byWeekdays: [] }, '2026-12-21', '2026-12-22'), '2031-12-21')
  assert.equal(next({ freq: 'yearly', interval: 900, byWeekdays: [] }, '2026-12-21', '2026-12-22'), null)
})
