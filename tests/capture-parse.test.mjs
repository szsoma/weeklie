process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCapture } from '../src/lib/capture-parse.ts'

const TODAY = '2026-12-15' // Tuesday of the week starting Monday 14
const WEEK = new Date(2026, 11, 14)
const parse = (text, overrides = {}) =>
  parseCapture(text, { todayKey: TODAY, weekStart: WEEK, fallback: TODAY, ...overrides })
const read = (text, overrides) => {
  const { title, date, dueTime } = parse(text, overrides)
  return [title, date, dueTime]
}

test('reads a day and a time from the end, in either order', () => {
  assert.deepEqual(read('gym fri 7am'), ['gym', '2026-12-18', '07:00'])
  assert.deepEqual(read('call Anna 3 pm on Friday'), ['call Anna', '2026-12-18', '15:00'])
  assert.deepEqual(read('standup at 9'), ['standup', TODAY, '09:00'])
})

test('reads a day from the start and a time from the end', () => {
  assert.deepEqual(read('tomorrow pay rent 17:00'), ['pay rent', '2026-12-16', '17:00'])
})

test('@ times work anywhere, including named ones', () => {
  assert.deepEqual(read('Lunch @12:30 with Bob'), ['Lunch with Bob', TODAY, '12:30'])
  assert.deepEqual(read('Walk @noon sat'), ['Walk', '2026-12-19', '12:00'])
})

test('words for the backlog and next week', () => {
  for (const word of ['later', 'someday', 'backlog']) {
    assert.deepEqual(read(`renew passport ${word}`), ['renew passport', null, null])
  }
  assert.deepEqual(read('budget next week'), ['budget', '2026-12-21', null])
  assert.deepEqual(read('call Bob next fri'), ['call Bob', '2026-12-25', null])
})

test('ordinary words and numbers stay in the title', () => {
  for (const text of ['review PR 8', 'buy sat nav', 'Sunscreen', 'pay 12.50', 'pick the later train', 'read 1984', 'run 99:99', 'call 25pm']) {
    assert.deepEqual(read(text), [text, TODAY, null])
    assert.deepEqual(parse(text).matches, [])
  }
})

test('never leaves a task without a name', () => {
  for (const text of ['fri 3pm', 'tomorrow', '@12:00', 'next week']) {
    assert.deepEqual(read(text), [text, TODAY, null])
  }
  assert.deepEqual(read('   '), ['', TODAY, null])
})

test('a weekday is its next occurrence, counting today', () => {
  assert.equal(parse('a tue').date, TODAY)
  assert.equal(parse('a mon').date, '2026-12-21')
  // Today is Sunday.
  assert.equal(parse('a sun', { todayKey: '2026-12-20' }).date, '2026-12-20')
  assert.equal(parse('a mon', { todayKey: '2026-12-20' }).date, '2026-12-21')
  // Across the year boundary: Thursday Dec 31 → Friday Jan 1.
  assert.equal(parse('a fri', { todayKey: '2026-12-31', weekStart: new Date(2026, 11, 28) }).date, '2027-01-01')
})

test('in a future week a weekday means the day on screen; in a past week, the next one', () => {
  assert.equal(parse('a fri', { weekStart: new Date(2027, 0, 4) }).date, '2027-01-08')
  assert.equal(parse('a fri', { weekStart: new Date(2026, 11, 7) }).date, '2026-12-18')
})

test('matches point at the words in the input', () => {
  const text = 'tomorrow pay rent @9'
  const words = parse(text).matches.map(m => text.slice(m.start, m.end))
  assert.deepEqual(words, ['tomorrow', '@9'])
})

test('only one day and one time are taken', () => {
  assert.deepEqual(read('compare mon fri'), ['compare mon', '2026-12-18', null])
  assert.deepEqual(read('move 9:00 to 10:00'), ['move 9:00 to', TODAY, '10:00'])
})

test('ignored words stay, and other words still match', () => {
  const ignored = new Set(['next week'])
  assert.deepEqual(read('plan next week', { ignored }), ['plan next week', TODAY, null])
  assert.deepEqual(read('plan next week fri', { ignored }), ['plan next week', '2026-12-18', null])
  assert.deepEqual(read('mail @12:00', { ignored: new Set(['@12:00']) }), ['mail @12:00', TODAY, null])
})

test('uses the fallback when no day is named', () => {
  assert.equal(parse('milk', { fallback: null }).date, null)
  assert.equal(parse('milk', { fallback: '2026-12-19' }).date, '2026-12-19')
})

test('@ days work anywhere', () => {
  assert.deepEqual(read('call @fri Anna'), ['call Anna', '2026-12-18', null])
  assert.deepEqual(read('budget @next-week'), ['budget', '2026-12-21', null])
  assert.deepEqual(read('renew passport @later'), ['renew passport', null, null])
  assert.deepEqual(read('Lunch @tomorrow @12:30'), ['Lunch', '2026-12-16', '12:30'])
  assert.deepEqual(read('@Sat hike'), ['hike', '2026-12-19', null])
})

test('an @ day beats a plain day word', () => {
  assert.deepEqual(read('gym @sat fri'), ['gym fri', '2026-12-19', null])
})

test('@ words that are not days stay in the title', () => {
  assert.deepEqual(read('email @anna'), ['email @anna', TODAY, null])
  assert.deepEqual(read('bob@fri.com'), ['bob@fri.com', TODAY, null])
})

test('a lone ! marks important; an attached ! stays', () => {
  assert.equal(parse('invoice client !').important, true)
  assert.equal(parse('! invoice client fri').important, true)
  assert.deepEqual(read('! invoice client fri'), ['invoice client', '2026-12-18', null])
  assert.equal(parse('invoice client !').title, 'invoice client')
  assert.equal(parse('Ship it!').important, false)
  assert.equal(parse('Ship it!').title, 'Ship it!')
})

test('" // " starts the note; days before it still count', () => {
  const p = parse('call Anna fri // ask about the invoice')
  assert.deepEqual([p.title, p.date, p.note], ['call Anna', '2026-12-18', 'ask about the invoice'])
  assert.equal(parse('call Anna // fri 3pm').date, TODAY)
  assert.equal(parse('call Anna // fri 3pm').note, 'fri 3pm')
  assert.equal(parse('read https://example.com').note, null)
  assert.equal(parse('read https://example.com').title, 'read https://example.com')
  assert.equal(parse('call Anna //').note, null)
})

test('matches cover every token and never overlap', () => {
  const text = '! call @fri Anna @3pm // bring the contract'
  const { matches } = parse(text)
  assert.deepEqual(matches.map(({ start, end }) => text.slice(start, end)), ['!', '@fri', '@3pm', '// bring the contract'])
  for (let i = 1; i < matches.length; i += 1) assert.ok(matches[i].start >= matches[i - 1].end)
})

test('kept words stay in the title', () => {
  assert.equal(parse('call @fri', { ignored: new Set(['@fri']) }).title, 'call @fri')
  assert.equal(parse('wow !', { ignored: new Set(['!']) }).important, false)
  const kept = parse('see a // b', { ignored: new Set(['// b']) })
  assert.deepEqual([kept.title, kept.note], ['see a // b', null])
})

test('nothing but tokens is still a title', () => {
  const p = parse('@fri !')
  assert.deepEqual([p.title, p.important, p.note], ['@fri !', false, null])
})

test('the bar saves the mark and the note, and shows both before saving', async () => {
  const { readFileSync } = await import('node:fs')
  const bar = readFileSync(new URL('../src/components/CaptureBar.tsx', import.meta.url), 'utf8')
  assert.match(bar, /color: important \? IMPORTANT_COLOR : null, note/)
  assert.match(bar, /parsed\.important &&/)
  assert.match(bar, /parsed\.note &&/)
  // A word being typed is never marked twice (overlapping marks break the input).
  assert.match(bar, /match\.start <= pending && pending < match\.end/)
})

test('"=" sets the length anywhere in the text', () => {
  const length = (text, overrides) => {
    const { title, estimate, dueTime } = parse(text, overrides)
    return [title, estimate, dueTime]
  }
  assert.deepEqual(length('gym =0.5h'), ['gym', 30, null])
  assert.deepEqual(length('=45m call Anna'), ['call Anna', 45, null])
  assert.deepEqual(length('gym =1h fri 7am'), ['gym', 60, '07:00'])
  assert.deepEqual(length('gym fri 7am =1h30'), ['gym', 90, '07:00'])
  assert.deepEqual(length('gym =1h 30m 7am'), ['gym', 90, '07:00'])
  assert.deepEqual(length('gym =1h 3pm'), ['gym', 60, '15:00'])
  assert.deepEqual(length('gym =1:30'), ['gym', 90, null])
  assert.deepEqual(length('gym =1H =2h'), ['gym', 120, null])
  assert.equal(parse('gym =1h every mon').repeat, 'every mon')
  assert.equal(parse('gym fri =1h').date, '2026-12-18')

  const text = 'gym =1h 30m // not =2h'
  const read = parse(text)
  assert.deepEqual([read.title, read.estimate, read.note], ['gym', 90, 'not =2h'])
  assert.ok(read.matches.some(({ start, end }) => text.slice(start, end) === '=1h 30m'))
})

test('a "=" that is not a length stays in the title', () => {
  for (const text of ['a = b', 'x=1h', 'check =sum', 'gym =25h', 'gym =0', '=1h', 'gym ==1h']) {
    const { title, estimate, matches } = parse(text)
    assert.deepEqual([title, estimate, matches], [text, null, []])
  }
  const kept = parse('gym =1h', { ignored: new Set(['=1h']) })
  assert.deepEqual([kept.title, kept.estimate], ['gym =1h', null])
})

test('the bar saves the length, from typed and pasted text, and the help lists it', async () => {
  const { readFile } = await import('node:fs/promises')
  const src = (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const bar = await src('components/CaptureBar.tsx')
  assert.match(bar, /estimate_minutes: read\.estimate/)
  assert.match(bar, /estimate_minutes: estimate/)
  assert.match(await src('lib/shortcuts.ts'), /=0\.5h/)
  assert.match(await src('components/FeaturesScreen.tsx'), /=0\.5h/)
})
