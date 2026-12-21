process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { formatTags, normalizeTag, parseTagList, taskTags } from '../src/lib/tags.ts'
import { parseCapture } from '../src/lib/capture-parse.ts'

const TODAY = '2026-12-15'
const parse = (text, overrides = {}) =>
  parseCapture(text, { todayKey: TODAY, weekStart: new Date(2026, 11, 14), fallback: TODAY, ...overrides })

test('a tag starts with a letter and is stored lower case without #', () => {
  assert.equal(normalizeTag('#Acme'), 'acme')
  assert.equal(normalizeTag('q1-launch'), 'q1-launch')
  assert.equal(normalizeTag('#home_office'), 'home_office')
  for (const bad of ['#42', '', '#', '##x', 'a b', `#${'a'.repeat(33)}`]) assert.equal(normalizeTag(bad), null, bad)
  assert.equal(normalizeTag(`#${'a'.repeat(32)}`), 'a'.repeat(32))
})

test('a tag can use the letters of any alphabet', () => {
  assert.equal(normalizeTag('#Család'), 'család')
  assert.equal(normalizeTag('#Büro_2'), 'büro_2')
  assert.equal(normalizeTag('#работа'), 'работа')
  assert.equal(normalizeTag('#仕事'), '仕事')
  // "á" typed as "a" plus an accent is the same tag.
  assert.equal(normalizeTag('#csala\u0301d'), 'család')
  assert.deepEqual([parse('vacsora #Család').title, parse('vacsora #Család').tags], ['vacsora', ['család']])
  assert.equal(normalizeTag('#💼'), null)
})

test('the details field takes tags with or without #, commas or spaces', () => {
  assert.deepEqual(parseTagList('#Acme, home  #acme'), ['acme', 'home'])
  assert.deepEqual(parseTagList('  '), [])
  assert.deepEqual(parseTagList('#42 ok'), ['ok'])
  assert.equal(formatTags(['acme', 'home']), '#acme #home')
})

test('tasks saved before tags existed have none', () => {
  assert.deepEqual(taskTags({}), [])
  assert.deepEqual(taskTags({ tags: null }), [])
  assert.deepEqual(taskTags({ tags: ['a'] }), ['a'])
})

test('the bar reads #tags anywhere', () => {
  const p = parse('homepage hero #Acme fri')
  assert.deepEqual([p.title, p.date, p.tags], ['homepage hero', '2026-12-18', ['acme']])
  assert.deepEqual(parse('#acme copy #site #acme').tags, ['acme', 'site'])
  assert.equal(parse('#acme copy #site').title, 'copy')
})

test('numbers and words with # inside stay in the title', () => {
  assert.deepEqual([parse('issue #42').title, parse('issue #42').tags], ['issue #42', []])
  assert.equal(parse('a#b').title, 'a#b')
})

test('tags are highlighted, can be kept as text, and belong to the note after //', () => {
  const text = 'copy #acme // for #later'
  const p = parse(text)
  assert.deepEqual(p.tags, ['acme'])
  assert.equal(p.note, 'for #later')
  assert.ok(p.matches.some(({ start, end }) => text.slice(start, end) === '#acme'))
  assert.deepEqual(parse('copy #acme', { ignored: new Set(['#acme']) }).tags, [])
})

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the database has a tags column, in the migration and the reference schema', () => {
  const migration = read('supabase/migrations/20261221000000_task_tags.sql')
  assert.match(migration, /add column if not exists tags text\[\] not null default '\{\}'/)
  assert.match(read('supabase/schema.sql'), /add column if not exists tags text\[\] not null default '\{\}'/)
})

test('a task without tags is saved without the column, so it works before the migration', () => {
  const store = read('src/store.ts')
  assert.match(store, /options\.tags\?\.length \? \{ tags: options\.tags \} : \{\}/)
})

test('tags show on rows and in print, edit in details, and filter the week', () => {
  assert.match(read('src/components/TaskRow.tsx'), /taskTags\(task\)/)
  assert.match(read('src/components/TaskRow.tsx'), /tagFilter/)
  assert.match(read('src/components/PrintWeek.tsx'), /taskTags\(task\)/)
  const details = read('src/components/TaskDetails.tsx')
  assert.match(details, /parseTagList\(/)
  assert.match(details, /setTagFilter\(/)
  assert.match(read('src/components/CaptureBar.tsx'), /tags: parsed\.tags|tags: read\.tags/)
  assert.match(read('src/hooks/useGlobalShortcuts.ts'), /setTagFilter\(null\)/)
  assert.match(read('src/lib/slash-commands.ts'), /id: 'tag'/)
})
