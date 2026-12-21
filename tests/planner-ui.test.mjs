import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import test from 'node:test'
import * as habits from '../src/lib/habits.ts'

const { formatRecurrenceShort, formatRecurrenceSummary, WEEKDAYS_FROM_MONDAY } = habits

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('only one layout is mounted, so no task exists twice', () => {
  assert.match(read('App.tsx'), /\{isBoard \? <WeekBoard \/> : <WeekFlow \/>\}/)
  assert.match(read('hooks/useIsBoard.ts'), /min-width: 1024px/)
})

test('the app renders the store toast with its action', () => {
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

test('controls without text are labelled', () => {
  assert.match(read('components/TaskRow.tsx'), /aria-label=\{task\.done \? `Mark "\$\{task\.title\}" not done`/)
  assert.match(read('components/TaskRow.tsx'), /`\$\{task\.title\}, important`/)
  assert.match(read('components/CaptureBar.tsx'), /aria-label="Add a task"/)
})

test('modal dialogs trap focus', () => {
  const modal = globSync('src/{components,ui}/*.tsx').filter((file) => /aria-modal/.test(readFileSync(file, 'utf8')))
  assert.ok(modal.includes('src/ui/Dialog.tsx') && modal.includes('src/components/WrapUp.tsx'))
  for (const file of modal) assert.match(readFileSync(file, 'utf8'), /useFocusTrap/, file)
})

test('every close button uses the shared CloseIcon', () => {
  for (const file of globSync('src/components/*.tsx').filter((name) => !name.endsWith('icons.tsx'))) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /M18 6L6 18|✕|>\s*x\s*</, file)
  }
})

test('shortcuts help and Features list the same shortcuts', () => {
  for (const file of ['KeyboardShortcutsDialog', 'FeaturesScreen']) {
    assert.match(read(`components/${file}.tsx`), /SHORTCUTS\.map/)
  }
})

test('repeat presets save at once and never overlap', () => {
  const repeat = read('components/HabitRepeatPopover.tsx')
  assert.match(repeat, /void save\(nextRule\)/)
  assert.match(repeat, /if \(isSaving\) return/)
  assert.match(repeat, /useEffect\(\(\) => \(\) => window\.clearTimeout\(resetTimer\.current\), \[\]\)/)
})

test('short repeat labels fit a narrow column', () => {
  const weekly = (byWeekdays, interval = 1) => formatRecurrenceShort({ freq: 'weekly', interval, byWeekdays })
  assert.equal(weekly([1, 2, 3, 4, 5]), 'Weekdays')
  assert.equal(weekly([6, 0]), 'Weekends')
  assert.equal(weekly([3]), 'Weekly')
  assert.equal(weekly([1, 3]), 'Weekly on Mon, Wed')
  assert.equal(weekly([3], 2), 'Every 2 weeks on Wed')
  assert.equal(formatRecurrenceShort({ freq: 'daily', interval: 1, byWeekdays: [] }), 'Daily')
})

test('weekdays are listed from Monday, like the week itself', () => {
  assert.deepEqual([...WEEKDAYS_FROM_MONDAY], [1, 2, 3, 4, 5, 6, 0])
  assert.equal(formatRecurrenceSummary({ freq: 'weekly', interval: 1, byWeekdays: [0, 6] }), 'Weekly on Sat, Sun')
  assert.equal(formatRecurrenceSummary({ freq: 'weekly', interval: 3, byWeekdays: [0, 1, 4] }), 'Every 3 weeks on Mon, Thu, Sun')
  assert.match(read('components/HabitRepeatPopover.tsx'), /WEEKDAYS_FROM_MONDAY\.map/)
})

test('Features and About describe the faster planning features', () => {
  const features = read('components/FeaturesScreen.tsx')
  for (const name of ['Important and notes', 'Paste a list', 'Slash commands', 'A focus for the week']) {
    assert.ok(features.includes(`name: "${name}"`), name)
  }
  assert.match(features, /@fri, @tomorrow and @12:30 work anywhere/)
  assert.match(read('components/AboutScreen.tsx'), /give the week one focus/)
})

test('Features, About and the demo describe tags, repeats, Plan mode and Stats', () => {
  const features = read('components/FeaturesScreen.tsx')
  for (const name of ['Tags', 'Repeats as you type', 'Plan mode', 'Stats']) {
    assert.ok(features.includes(`name: "${name}"`), name)
  }
  assert.match(features, /title: "Looking back"/)
  assert.match(read('components/AboutScreen.tsx'), /look back on how your weeks went/)
  const demo = read('lib/demo-client.ts')
  assert.match(demo, /tags: \['demo'\]/)
  assert.match(demo, /every sat/)
  assert.match(read('components/StatsScreen.tsx'), /Wrap up on Sunday to add your notes/)
})
