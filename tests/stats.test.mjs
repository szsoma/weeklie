import assert from 'node:assert/strict'
import test from 'node:test'
import {
  doneByDay, doneByTag, doneByWeekday, finishedShare, niceMax, notesArchive, slipping, trend, weekStartOfId, yearGrid,
} from '../src/lib/stats.ts'

const task = (id, fields = {}) => ({
  id, title: id, date: null, done: false, deleted_at: null, rolled_over_count: 0, tags: [], ...fields,
})
const review = (week_id, fields = {}) => ({
  week_id, completed_count: 0, planned_count: 0, rolled_over_count: 0, reflection: '', intention: null,
  reviewed_at: null, ...fields,
})
const snapshot = (week_id, planned, done) => ({ week_id, planned, done, carried: 0, done_by_weekday: [0, 0, 0, 0, 0, 0, 0] })

// Sunday 20 Dec 2026 is in 2026-W51, so the weeks before it end at W50.
const TODAY = '2026-12-20'

test('trend lists the weeks before this one, oldest first', () => {
  const weeks = trend([], [], 3, TODAY)
  assert.deepEqual(weeks.map((week) => week.weekId), ['2026-W48', '2026-W49', '2026-W50'])
  assert.equal(weeks[0].weekStart, '2026-11-23')
})

test('trend prefers the snapshot, falls back to a finished wrap-up, and leaves gaps', () => {
  const weeks = trend(
    [snapshot('2026-W50', 8, 6)],
    [
      review('2026-W50', { completed_count: 1, planned_count: 2, reviewed_at: '2026-12-13T20:00:00Z' }),
      review('2026-W49', { completed_count: 3, planned_count: 5, reviewed_at: '2026-12-06T20:00:00Z' }),
      review('2026-W48', { completed_count: 4, planned_count: 4 }), // opened, never finished
    ],
    3, TODAY,
  )
  assert.deepEqual(weeks.map(({ source, planned, done }) => [source, planned, done]), [
    ['none', 0, 0], ['review', 5, 3], ['snapshot', 8, 6],
  ])
})

test('a week with nothing planned is a zero, not a gap', () => {
  const [week] = trend([snapshot('2026-W50', 0, 0)], [], 1, TODAY)
  assert.equal(week.source, 'snapshot')
})

test('the trend crosses the year boundary', () => {
  const weeks = trend([], [], 3, '2027-01-06')
  assert.deepEqual(weeks.map((week) => week.weekId), ['2026-W51', '2026-W52', '2026-W53'])
})

test('the finished share skips gaps and empty weeks', () => {
  const weeks = trend([snapshot('2026-W50', 8, 6), snapshot('2026-W49', 2, 2)], [], 3, TODAY)
  assert.deepEqual(finishedShare(weeks), { weeks: 2, planned: 10, done: 8, percent: 80 })
  assert.equal(finishedShare(trend([], [], 3, TODAY)), null)
  assert.equal(finishedShare(trend([snapshot('2026-W50', 0, 0)], [], 1, TODAY)), null)
})

test('slipping lists open tasks moved twice or more, most moved first', () => {
  const tasks = [
    task('once', { rolled_over_count: 1 }),
    task('twice', { rolled_over_count: 2 }),
    task('four', { rolled_over_count: 4, date: '2026-12-21' }),
    task('done', { rolled_over_count: 5, done: true }),
    task('gone', { rolled_over_count: 5, deleted_at: '2026-12-01T00:00:00Z' }),
    task('three', { rolled_over_count: 3 }),
  ]
  assert.deepEqual(slipping(tasks, 5).map((item) => item.id), ['four', 'three', 'twice'])
  assert.deepEqual(slipping(tasks, 2).map((item) => item.id), ['four', 'three'])
})

test('done by weekday counts the planned day, Monday first and Sunday last', () => {
  const tasks = [
    task('mon', { done: true, date: '2026-12-14' }),
    task('sun', { done: true, date: '2026-12-20' }),
    task('sun2', { done: true, date: '2026-12-13' }),
    task('open', { date: '2026-12-15' }),
    task('outside', { done: true, date: '2026-12-01' }),
    task('backlog', { done: true }),
    task('gone', { done: true, date: '2026-12-15', deleted_at: '2026-12-16T00:00:00Z' }),
  ]
  assert.deepEqual(doneByWeekday(tasks, '2026-12-07', '2026-12-20'), [1, 0, 0, 0, 0, 0, 2])
})

test('done by day keeps only the given year', () => {
  const tasks = [
    task('a', { done: true, date: '2026-01-01' }),
    task('b', { done: true, date: '2026-01-01' }),
    task('c', { done: true, date: '2026-12-31' }),
    task('d', { done: true, date: '2025-12-31' }),
    task('e', { done: true, date: '2027-01-01' }),
    task('f', { date: '2026-06-01' }),
  ]
  assert.deepEqual([...doneByDay(tasks, 2026)].sort(), [['2026-01-01', 2], ['2026-12-31', 1]])
})

test('the year grid starts on the Monday on or before 1 January and has a level per day', () => {
  const grid = yearGrid(new Map([['2026-01-01', 1], ['2026-03-02', 9]]), 2026)
  // 1 Jan 2026 is a Thursday, so the first column starts on Monday 29 Dec 2025.
  assert.equal(grid.weeks[0][0].date, '2025-12-29')
  assert.equal(grid.weeks[0][0].inYear, false)
  assert.equal(grid.weeks[0][3].date, '2026-01-01')
  assert.equal(grid.weeks[0][3].level, 1)
  assert.ok(grid.weeks.every((week) => week.length === 7))
  assert.equal(grid.weeks.at(-1).some((day) => day.date === '2026-12-31'), true)
  assert.equal(grid.max, 9)
  const top = grid.weeks.flat().find((day) => day.date === '2026-03-02')
  assert.equal(top.level, 4)
  const empty = grid.weeks.flat().find((day) => day.date === '2026-03-03')
  assert.equal(empty.level, 0)
})

test('done by tag counts each task once per tag, most done first', () => {
  const tasks = [
    task('a', { done: true, date: '2026-12-14', tags: ['acme', 'home'] }),
    task('b', { done: true, date: '2026-12-15', tags: ['acme', 'acme'] }),
    task('c', { done: true, date: '2026-12-15' }),
    task('d', { date: '2026-12-15', tags: ['acme'] }),
    task('e', { done: true, date: '2026-11-01', tags: ['old'] }),
    task('f', { done: true, date: '2026-12-16', tags: null }),
  ]
  assert.deepEqual(doneByTag(tasks, '2026-11-23', '2026-12-20'), [{ tag: 'acme', done: 2 }, { tag: 'home', done: 1 }])
})

test('the archive keeps weeks with a focus or a finished wrap-up, newest first, nothing ahead', () => {
  const archive = notesArchive([
    review('2026-W48', { reflection: 'Calm week', reviewed_at: '2026-11-29T20:00:00Z', completed_count: 5, planned_count: 7 }),
    review('2026-W50', { intention: 'Ship the homepage' }),
    review('2026-W49'), // opened only
    review('2026-W52', { intention: 'Rest' }), // a later week
    review('2026-W51', { intention: '  ' }),
  ], '2026-W51')
  assert.deepEqual(archive, [
    { weekId: '2026-W50', focus: 'Ship the homepage', reflection: '', reviewed: false, done: 0, planned: 0 },
    { weekId: '2026-W48', focus: null, reflection: 'Calm week', reviewed: true, done: 5, planned: 7 },
  ])
})

test('a week id turns back into its Monday', () => {
  assert.equal(weekStartOfId('2026-W50'), '2026-12-07')
  assert.equal(weekStartOfId('2026-W01'), '2025-12-29')
  assert.equal(weekStartOfId('2026-W53'), '2026-12-28')
  assert.equal(weekStartOfId('2027-W01'), '2027-01-04')
  assert.equal(weekStartOfId('nonsense'), null)
})

test('the axis top is a round number at or above the largest value', () => {
  assert.deepEqual([0, 1, 3, 4, 5, 7, 11, 23, 60].map(niceMax), [1, 1, 3, 4, 5, 10, 20, 50, 100])
})

test('Stats opens from the menu and from /stats', async () => {
  const { readFileSync } = await import('node:fs')
  const { matchSlash } = await import('../src/lib/slash-commands.ts')
  assert.equal(matchSlash('/stats')[0].command.id, 'stats')
  assert.match(readFileSync('src/components/AppMenu.tsx', 'utf8'), /setStatsOpen\(true\)\)\} className=\{ITEM_CLASS\}>Stats</)
  assert.match(readFileSync('src/lib/run-slash-command.ts', 'utf8'), /case 'stats':\s+state\.setStatsOpen\(true\)/)
  assert.match(readFileSync('src/App.tsx', 'utf8'), /<StatsScreen \/>/)
})
