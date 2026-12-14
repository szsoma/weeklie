process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('toasts carry a labelled action', () => {
  const store = read('store.ts')
  assert.match(store, /export type ToastAction = \{ label: string; run: \(\) => void \}/)
  assert.match(store, /showToast: \(message: string, action\?: ToastAction\) => void/)
  assert.match(store, /showToast\('Task deleted', \{ label: 'Undo', run: \(\) => \{ void get\(\)\.restoreTask\(task\) \} \}\)/)
  const toast = read('components/Toast.tsx')
  assert.match(toast, /action\?: ToastAction/)
  assert.match(toast, /\{action\.label\}/)
  assert.doesNotMatch(toast, /onUndo/)
  assert.match(read('App.tsx'), /action=\{toast\.action\}/)
})

test('task titles wrap to two lines and expose the full title', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /const TASK_TITLE_BASE_CLASS = "cursor-text line-clamp-2 break-words"/)
  assert.doesNotMatch(row, /const TASK_TITLE_BASE_CLASS = "[^"]*\bblock\b[^"]*"/)
  assert.doesNotMatch(row, /TASK_TITLE_BASE_CLASS = "[^"]*truncate/)
  assert.match(row, /rounded-\[20px\] transition-colors/)
  assert.match(row, /title=\{task\.title\}/)
})

test('rollover returns moved ids and offers to send them to the backlog', () => {
  const store = read('store.ts')
  assert.match(store, /rolloverTasks: \(\) => Promise<string\[\]>/)
  assert.match(store, /moveTasksToBacklog: \(ids: string\[\]\) => Promise<void>/)
  const hook = read('hooks/useRollover.ts')
  assert.match(hook, /label: 'Send to backlog'/)
  assert.match(hook, /moveTasksToBacklog\(ids\)/)
  const row = read('components/TaskRow.tsx')
  assert.match(row, /getRolloverBadge\(task\)/)
})

test('header shows week meta and names the toggle Focus', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /\{formatWeekMeta\(currentWeekStart\)\}/)
  assert.match(header, /aria-label="Focus on today"/)
  assert.match(header, />Focus</)
  assert.doesNotMatch(header, /Toggle today focus/)
  for (const file of ['components/KeyboardShortcutsDialog.tsx', 'components/FeaturesScreen.tsx']) {
    assert.match(read(file), /\["Focus on today", "T"\]/)
  }
})

test('repeat presets autosave; target and Save only for custom', () => {
  const popover = read('components/HabitRepeatPopover.tsx')
  assert.doesNotMatch(popover, />Repeat</)
  assert.match(popover, /void save\(nextRule\)/)
  assert.match(popover, /const save = async \(nextRule: RecurrenceRule \| null = rule\)/)
  assert.match(popover, /\{preset === "custom" && \(\s*<>\s*<section className=\{SETTINGS_SECTION_CLASS\}>\s*<div className=\{SETTINGS_LABEL_CLASS\}>Target per period/)
  // The open panel shows the summary once (in the popover); the row only
  // repeats it in the collapsed Repeat header.
  const row = read('components/TaskRow.tsx')
  assert.doesNotMatch(row, /\{template\s*\?\s*formatRecurrenceSummary/)
  assert.match(row, /<CollapsibleSettingsSection label="Repeat" value=\{repeatSummary\}>/)
})

test('repeat and remind-me settings are collapsed by default', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /<details className="group">/)
  assert.doesNotMatch(row, /<details[^>]*\bopen\b/)
  assert.match(row, /<CollapsibleSettingsSection label="Remind me" value=\{task\.due_time \?\? "Off"\}>/)
})

test('every close button uses the shared CloseIcon', () => {
  const files = ['QuickCaptureDialog', 'KeyboardShortcutsDialog', 'BacklogPanel', 'ReviewScreen',
    'AboutScreen', 'FeaturesScreen', 'Toast', 'TaskRow']
  for (const name of files) {
    const src = read(`components/${name}.tsx`)
    assert.match(src, /<CloseIcon/, `${name} should render <CloseIcon>`)
    assert.doesNotMatch(src, /M18 6L6 18|M6 6l12 12|✕|>\s*x\s*</, `${name} still draws its own close glyph`)
  }
})

test('mobile copy-last-week explains when there is nothing to copy', () => {
  assert.match(read('components/WeekHeader.tsx'), /Nothing to copy from last week/)
})

test('desktop chrome lives in the header; theme applies from App', () => {
  const app = read('App.tsx')
  assert.match(app, /const \{ theme, setTheme \} = useTheme\(\)/)
  const nav = read('components/FloatingNav.tsx')
  assert.match(nav, /if \(isDesktop\) return null/)
  assert.doesNotMatch(nav, /useTheme\(/)
  assert.match(nav, /<AppMenu/)
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /<AppMenu/)
  assert.match(header, /aria-label="Open quick capture"/)
  assert.match(header, /hidden lg:flex items-center gap-2/)
  const menu = read('components/AppMenu.tsx')
  assert.match(menu, /Keyboard shortcuts/)
  assert.match(menu, /onShowShortcuts/)
})

test('mobile grid collapses empty past days', () => {
  const column = read('components/DayColumn.tsx')
  assert.match(column, /collapsible\?: boolean/)
  assert.match(column, /shouldCollapseDay\(dateKey, formatDate\(new Date\(\)\), tasks\.length\)/)
  assert.match(read('lib/week-layout.ts'), /Nothing planned/)
  assert.match(read('components/WeekGrid.tsx'), /<DayColumn date=\{day\} collapsible \/>/)
})

test('review reflection is multi-line and can lead into next week', () => {
  const review = read('components/ReviewScreen.tsx')
  assert.match(review, /<textarea[\s\S]*?aria-label="Weekly reflection"/)
  assert.match(review, /const handleSave = async \(planNextWeek: boolean\)/)
  assert.match(review, /if \(planNextWeek\) void setCurrentWeekStart\(nextWeek\(weekStart\)\)/)
  assert.match(review, /Save & plan next week/)
})

test('habit repeat saves never overlap and the reset timer is cleaned up', () => {
  const popover = read('components/HabitRepeatPopover.tsx')
  assert.match(popover, /const resetTimer = useRef/)
  assert.match(popover, /window\.clearTimeout\(resetTimer\.current\)/)
  assert.match(popover, /resetTimer\.current = window\.setTimeout/)
  assert.match(popover, /useEffect\(\(\) => \(\) => window\.clearTimeout\(resetTimer\.current\), \[\]\)/)
  assert.match(popover, /disabled=\{isSaving\}/g)
  assert.equal(popover.match(/disabled=\{isSaving\}/g).length, 2)
  assert.match(popover, /if \(isSaving\) return/)
})

test('Today pill hides in the narrow desktop column range', () => {
  assert.match(read('components/DayColumn.tsx'), /md:max-xl:hidden[^"]*bg-ink/)
})

test('collapsed day labels count done tasks hidden by Hide done', async () => {
  const { collapsedDayLabel } = await import('../src/lib/week-layout.ts')
  assert.equal(collapsedDayLabel(0), 'Nothing planned')
  assert.equal(collapsedDayLabel(2), '2 done')
  const column = read('components/DayColumn.tsx')
  assert.match(column, /collapsedDayLabel\(hiddenDoneCount\)/)
  assert.match(column, /\{summary\} · \{dayName\}/)
  assert.match(column, /\$\{summary\.toLowerCase\(\)\}\. Show day/)
})

test('mobile copy hint keeps full opacity when the item is disabled', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /group \$\{MOBILE_MENU_ITEM_CLASS\} disabled:cursor-not-allowed/)
  assert.match(header, /group-disabled:opacity-40/)
  assert.match(header, /<span className=\{DISABLED_FADE_CLASS\}>\{copyLastWeekLabel\}<\/span>/)
  assert.match(header, /text-\[11px\] normal-case text-faint/)
})
