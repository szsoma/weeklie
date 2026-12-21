import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('accounts print the visible week on an A4 landscape sheet; the demo asks to sign in', () => {
  const print = read('lib/print.ts')
  assert.match(print, /if \(!isDemoMode\) \{\s*window\.print\(\)/)
  assert.match(print, /Sign in to print your week/)
  assert.match(read('components/AppMenu.tsx'), /onClick=\{run\(printWeek\)\}/)
  assert.match(read('App.tsx'), /isDemoMode \? <PrintSignIn \/> : <PrintWeek \/>/)
  assert.match(read('index.css'), /@page\s*\{\s*size: A4 landscape/)
})

test('the sheet shows the same tasks as the screen', () => {
  const sheet = read('components/PrintWeek.tsx')
  assert.match(sheet, /useWeekSections\(\)/)
  assert.match(sheet, /\[\.\.\.openEarlier, \.\.\.open, \.\.\.done\]/)
})

test('the sheet stays on one page: sized by its width, shrunk before printing', () => {
  const css = read('index.css')
  const sheetCss = css.slice(css.indexOf('.print-week {'), css.indexOf('@page'))
  assert.match(sheetCss, /aspect-ratio: 277 \/ 186/)
  assert.match(sheetCss, /container-type: size/)
  assert.doesNotMatch(sheetCss, /\d(mm|pt);/, 'Safari enlarges mm and pt on paper')
  assert.match(read('components/PrintWeek.tsx'), /addEventListener\('beforeprint'/)
})
