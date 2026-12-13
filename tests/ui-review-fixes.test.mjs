process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { describeQuickCaptureTarget } from '../src/lib/quick-capture.ts'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('WeekGrid mounts one layout, not a CSS-hidden duplicate of every task', () => {
  const grid = read('components/WeekGrid.tsx')
  assert.match(grid, /useIsDesktop\(\)/)
  // Both trees used to render, one hidden with md:hidden / hidden md:grid.
  assert.doesNotMatch(grid, /md:hidden/)
  assert.doesNotMatch(grid, /hidden mx-6 md:grid/)
})

test('quick capture confirms where the task landed', () => {
  assert.equal(describeQuickCaptureTarget(null, '2026-12-13'), 'backlog')
  assert.equal(describeQuickCaptureTarget('2026-12-13', '2026-12-13'), 'today')
  assert.equal(describeQuickCaptureTarget('2026-12-07', '2026-12-13'), 'Monday, Dec 7')
  const store = read('store.ts')
  assert.match(store, /showToast\(`Added to \$\{describeQuickCaptureTarget\(targetDate\)\}`\)/)
  assert.doesNotMatch(store, /quickCaptureNotice/)
})

test('every delete offers undo and the app renders the store toast', () => {
  const store = read('store.ts')
  assert.match(store, /showToast\('Task deleted', \{ label: 'Undo', run: \(\) => \{ void get\(\)\.restoreTask\(task\) \} \}\)/)
  assert.match(store, /restoreTask: async \(task\) =>/)
  const app = read('App.tsx')
  assert.match(app, /key=\{toast\.id\}/)
  assert.match(app, /action=\{toast\.action\}/)
})

test('toast timer is not restarted by parent re-renders', () => {
  const toast = read('components/Toast.tsx')
  assert.match(toast, /onDismissRef/)
  assert.match(toast, /\}, \[duration\]\)/)
  assert.match(toast, /aria-label="Dismiss"/)
})

test('header offers a way back to the current week', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /!visibleWeekIncludesToday && \(/)
  assert.match(header, /setCurrentWeekStart\(getWeekStart\(new Date\(\)\)\)/)
})

test('forced light theme keeps the today highlight visible', () => {
  const css = read('index.css')
  const light = css.match(/:root\[data-theme="light"\] \{([^}]*)\}/)[1]
  assert.match(light, /--today: #f8f2d8/)
})

test('review closes on Escape and only shows an earned streak', () => {
  const review = read('components/ReviewScreen.tsx')
  assert.match(review, /role="dialog"/)
  assert.match(review, /useFocusTrap\(dialogRef, true\)/)
  assert.match(review, /event\.key === "Escape"/)
  assert.match(review, /reviewedThisWeek \? streak : streak - 1/)
  assert.match(review, /Nothing completed yet\./)
})

test('closed nav menu leaves the tab order', () => {
  const nav = read('components/FloatingNav.tsx')
  assert.match(nav, /inert=\{!open\}/)
  assert.doesNotMatch(nav, /href="#"/)
})

test('task checkbox is labelled and the row is not a nested button', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /aria-label=\{task\.done \? `Mark "\$\{task\.title\}" not done`/)
  assert.match(row, /\{\.\.\.attributes\}[\s\S]*?role="group"/)
})

test('demo seed uses real colors and correct shortcut hints', () => {
  const demo = read('lib/demo-client.ts')
  const seed = demo.slice(demo.indexOf('const samples'), demo.indexOf('const tasks = samples'))
  for (const [, color] of seed.matchAll(/, '(\w+)'\],/g)) {
    assert.ok(['red', 'orange', 'yellow', 'green'].includes(color), `unknown color ${color}`)
  }
  assert.doesNotMatch(seed, /Press N for quick capture/)
  assert.match(seed, /Cmd\/Ctrl \+ K/)
})

test('README no longer advertises the removed week intention bar', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.doesNotMatch(readme, /Week intention/)
})
