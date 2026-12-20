import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SLASH_COMMANDS, matchSlash, readSlash } from '../src/lib/slash-commands.ts'

const ids = (input) => matchSlash(input).map(({ command }) => command.id)

test('only text that starts with / is a command', () => {
  assert.equal(readSlash('call Bob'), null)
  assert.equal(readSlash(' /etc cleanup'), null)
  assert.deepEqual(readSlash('/Focus Ship it'), { query: 'focus ship it', raw: 'Focus Ship it' })
})

test('a bare / lists every command in order', () => {
  assert.deepEqual(ids('/'), SLASH_COMMANDS.map((command) => command.id))
})

test('names and aliases match by their start, ignoring case', () => {
  assert.equal(ids('/ne')[0], 'next-week')
  assert.equal(ids('/prev')[0], 'last-week')
  assert.equal(ids('/NEXT')[0], 'next-week')
  assert.equal(ids('/wrap')[0], 'wrap-up')
  assert.equal(ids('/help')[0], 'shortcuts')
  assert.deepEqual(ids('/zzz'), [])
})

test('an exact name or alias comes before a prefix match', () => {
  assert.equal(ids('/later')[0], 'backlog')
  assert.equal(ids('/print')[0], 'print')
})

test('focus takes the rest of the text, keeping its case', () => {
  const [match] = matchSlash('/focus Ship the Site')
  assert.equal(match.command.id, 'focus')
  assert.equal(match.text, 'Ship the Site')
  assert.equal(matchSlash('/focus')[0].text, '')
  assert.equal(matchSlash('/fo')[0].command.id, 'focus')
})

test('a command without text does not match extra words', () => {
  assert.deepEqual(ids('/print now'), [])
})

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('the bar runs commands and never adds a "/" task', () => {
  const bar = read('components/CaptureBar.tsx')
  assert.match(bar, /readSlash\(text\)/)
  assert.match(bar, /runSlashCommand\(/)
  assert.match(bar, /role="combobox"/)
  assert.match(bar, /aria-activedescendant/)
  const menu = read('components/SlashMenu.tsx')
  assert.match(menu, /role="listbox"/)
  assert.match(menu, /No command called/)
})

test('print is shared by the menu and the command', () => {
  assert.match(read('components/AppMenu.tsx'), /from '\.\.\/lib\/print'/)
  assert.match(read('lib/run-slash-command.ts'), /printWeek\(/)
})
