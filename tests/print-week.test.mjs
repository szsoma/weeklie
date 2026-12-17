import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('the menu prints the visible week on an A4 landscape sheet', () => {
  assert.match(read('components/AppMenu.tsx'), /window\.print\(\)[^\n]*Print week/)
  assert.match(read('App.tsx'), /<PrintWeek \/>/)
  assert.match(read('index.css'), /@page\s*\{\s*size: A4 landscape/)
})

test('the sheet shows the same tasks as the screen', () => {
  const sheet = read('components/PrintWeek.tsx')
  assert.match(sheet, /useWeekSections\(\)/)
  assert.match(sheet, /\[\.\.\.openEarlier, \.\.\.open, \.\.\.done\]/)
})
