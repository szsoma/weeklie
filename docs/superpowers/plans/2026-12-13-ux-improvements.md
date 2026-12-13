# UX Improvements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the eight "how Weekly could be better" items from the 2026-12-13 UI/UX review: readable task titles, a desktop layout that stops covering today, clearer week navigation, a simpler task settings menu, visible and controllable rollover, a shorter mobile week, a review that leads into planning, and consistent, discoverable chrome.

**Architecture:** Decision logic goes into small pure modules under `src/lib/` (and `src/dates.ts`), tested behaviorally with Node's test runner. Components stay thin wiring. UI-only changes follow the repo's existing convention of source-assertion tests (`readFileSync` + `assert.match`), then get a browser check in `/demo`. One shared toast slot in the Zustand store (built in the bug-fix branch) gains a generic action so rollover and delete can both offer one.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Tailwind CSS v4, Zustand 5, date-fns 4, @dnd-kit, Node 26 test runner (`node --test`).

**Spec:** No separate spec. The "Improvements" table below is the spec; it comes from the review delivered in conversation on 2026-12-13. Each row names the task that implements it.

## Improvements this plan implements

| # | Improvement | Evidence from the review | Task |
|---|---|---|---|
| I1 | Task titles truncate to ~15 characters at 1280 px ("Drag a task to…") | Seen in `/demo` at 1280×800 | 2 |
| I2 | On desktop the floating pill covers the backlog and the + button covers today's (Sunday's) column | Seen in `/demo`; pill box 449–831 × 719–783, + at 1208–1264 | 7 |
| I3 | No year or week number; "Today" means "focus", not "go to today" | Read from `WeekHeader.tsx` | 4 |
| I4 | Task menu shows "Repeat" twice and "Never" three times; Repeat needs its own Save while everything else autosaves; "Target per period" is jargon | Seen in `/demo` | 5 |
| I5 | Rollover moves tasks silently; how often a task slipped shows only in Review | Read from `useRollover.ts`, `TaskRow.tsx` | 1, 3 |
| I6 | On mobile, every empty past day still takes ~112 px | Seen in `/demo` at 390×844 | 8 |
| I7 | Review ends at "Done"; reflection is a one-line input | Read from `ReviewScreen.tsx` | 9 |
| I8 | Keyboard shortcuts dialog is unreachable from the UI; close buttons are drawn three ways; mobile "Copy last week" is disabled with no reason | Read from code | 6, 7 |

## Global Constraints

- **Prerequisite:** start from branch `fix/ui-review-bugs` after its changes are committed (Task 0). Several tasks build on the store toast (`showToast`, `toast`), `useIsDesktop()` and `tests/ui-review-fixes.test.mjs` from that branch.
- Prefix shell commands with `rtk` (project convention, see `/Users/soma/CLAUDE.md`), e.g. `rtk npm test`, `rtk tsc -b`, `rtk lint`.
- No new npm dependencies.
- Modules that tests import directly must use explicit `.ts` import specifiers (`'../dates.ts'`), because Node runs them without a bundler.
- Keep the existing deliberate decision from commit `7c7aed7`: Backspace and clearing a title still ask `window.confirm` before deleting.
- Visual language stays as is: `font-mono` uppercase 11–14 px labels, `rounded-md` header buttons, `bg-ink text-bg` for active/primary, tokens from `src/index.css` only (no new hex colors except where the task gives one).
- Breakpoints: `md` = 768 px (phone vs. desktop layout, `useIsDesktop()`); `lg` = 1024 px (where full text header actions fit; Task 7).
- Every task ends with the full gate green: `rtk lint`, `rtk tsc -b`, `rtk npm test`.

---

### Task 0: Commit the bug-fix branch

**Files:** none changed.

- [ ] **Step 1: Confirm the gate is green on `fix/ui-review-bugs`**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: ESLint no issues, TypeScript no errors, `pass 128`, `fail 0`.

- [ ] **Step 2: Commit**

```bash
rtk git add README.md src tests/ui-review-fixes.test.mjs
rtk git commit -m "fix: resolve UI review bugs (duplicate task tree, toasts, nav, review, a11y, demo seed)"
```

(Leave `docs/blog/` untracked; it is unrelated work.)

---

### Task 1: Toasts take a labelled action, not only Undo

Rollover (Task 3) needs a toast action labelled "Send to backlog". Today the toast only knows `undo`.

**Files:**
- Modify: `src/store.ts` (types `ToastState`, `State`, `Actions`; `showToast`; `deleteTask`)
- Modify: `src/components/Toast.tsx`
- Modify: `src/App.tsx` (the `<Toast>` element)
- Modify: `tests/ui-review-fixes.test.mjs` (two assertions)
- Test: `tests/ux-improvements.test.mjs` (create)

**Interfaces:**
- Produces: `export type ToastAction = { label: string; run: () => void }` (in `src/store.ts`); `showToast: (message: string, action?: ToastAction) => void`; `ToastState = { id: number; message: string; action?: ToastAction }`. `Toast` prop `action?: ToastAction` replaces `onUndo`.

- [ ] **Step 1: Create the test file with a failing test**

Create `tests/ux-improvements.test.mjs`:

```js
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests/ux-improvements.test.mjs`
Expected: FAIL on the first `assert.match` (no `ToastAction` type).

- [ ] **Step 3: Implement in `src/store.ts`**

Replace the `ToastState` block:

```ts
export type ToastState = {
  id: number
  message: string
  undo?: () => void
}
```

with:

```ts
export type ToastAction = { label: string; run: () => void }

export type ToastState = {
  id: number
  message: string
  action?: ToastAction
}
```

In `type Actions`, replace `showToast: (message: string, undo?: () => void) => void` with:

```ts
  showToast: (message: string, action?: ToastAction) => void
```

Replace the implementation line `showToast: (message, undo) => set({ toast: { id: nextToastId++, message, undo } }),` with:

```ts
  showToast: (message, action) => set({ toast: { id: nextToastId++, message, action } }),
```

In `deleteTask`, replace `get().showToast('Task deleted', () => { void get().restoreTask(task) })` with:

```ts
    get().showToast('Task deleted', { label: 'Undo', run: () => { void get().restoreTask(task) } })
```

- [ ] **Step 4: Implement in `src/components/Toast.tsx`**

Add the import at the top: `import type { ToastAction } from '../store'`

Change the props type:

```ts
type Props = {
  message: string
  action?: ToastAction
  onDismiss: () => void
  duration?: number
}
```

Change the signature to `export default function Toast({ message, action, onDismiss, duration = 5000 }: Props) {`

Replace the `{onUndo && ( … )}` block with:

```tsx
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run()
            onDismissRef.current()
          }}
          className="rounded-full px-2 py-1 font-mono text-[12px] uppercase underline underline-offset-2 whitespace-nowrap hover:bg-bg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg/20"
        >
          {action.label}
        </button>
      )}
```

- [ ] **Step 5: Update `src/App.tsx`**

In the `<Toast … />` element replace `onUndo={toast.undo}` with `action={toast.action}`.

- [ ] **Step 6: Update the old assertions in `tests/ui-review-fixes.test.mjs`**

Replace:

```js
  assert.match(store, /showToast\('Task deleted', \(\) => \{ void get\(\)\.restoreTask\(task\) \}\)/)
```

with:

```js
  assert.match(store, /showToast\('Task deleted', \{ label: 'Undo', run: \(\) => \{ void get\(\)\.restoreTask\(task\) \} \}\)/)
```

and replace `assert.match(app, /onUndo=\{toast\.undo\}/)` with `assert.match(app, /action=\{toast\.action\}/)`.

- [ ] **Step 7: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green; the new test passes.

- [ ] **Step 8: Commit**

```bash
rtk git add src/store.ts src/components/Toast.tsx src/App.tsx tests/ux-improvements.test.mjs tests/ui-review-fixes.test.mjs
rtk git commit -m "refactor: let toasts carry a labelled action"
```

---

### Task 2: Readable task titles (I1)

Titles wrap to two lines instead of truncating to one. Rows keep their pill shape: `rounded-[20px]` equals `rounded-full` at the 40 px single-line height and stays pill-like at two lines.

**Files:**
- Modify: `src/components/TaskRow.tsx` (`TASK_ROW_BASE_CLASS`, `TASK_TITLE_BASE_CLASS`, color overlay `div`, title `span`)
- Test: `tests/ux-improvements.test.mjs`

- [ ] **Step 1: Add the failing test**

Append to `tests/ux-improvements.test.mjs`:

```js
test('task titles wrap to two lines and expose the full title', () => {
  const row = read('components/TaskRow.tsx')
  assert.match(row, /const TASK_TITLE_BASE_CLASS = "block cursor-text line-clamp-2 break-words"/)
  assert.doesNotMatch(row, /TASK_TITLE_BASE_CLASS = "[^"]*truncate/)
  assert.match(row, /rounded-\[20px\] transition-colors/)
  assert.match(row, /title=\{task\.title\}/)
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests/ux-improvements.test.mjs`
Expected: FAIL in "task titles wrap to two lines".

- [ ] **Step 3: Implement**

In `src/components/TaskRow.tsx`:

```ts
const TASK_ROW_BASE_CLASS =
  "group relative grid grid-cols-[1rem_minmax(0,1fr)_auto_auto_auto] items-center m-1 gap-x-2 px-2 min-h-10 text-sm leading-snug rounded-[20px] transition-colors";
```

```ts
const TASK_TITLE_BASE_CLASS = "block cursor-text line-clamp-2 break-words";
```

Change the color overlay from `className="absolute inset-0 rounded-full pointer-events-none"` to `className="absolute inset-0 rounded-[20px] pointer-events-none"`.

On the non-editing title `<span onClick=… className={getTaskTitleClassName(task.done)}>`, add `title={task.title}`.

- [ ] **Step 4: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 5: Verify `line-clamp-2` is generated**

`line-clamp-*` is built into Tailwind v4 core (recalled from the Tailwind docs; confirm here rather than trust it).
Run: `rtk npm run build && grep -c "line-clamp-2" dist/assets/*.css`
Expected: a count ≥ 1.

- [ ] **Step 6: Browser check**

Run `npx vite --port 5191` and open `http://localhost:5191/demo` at 1280×800.
Expected: "Click a title to edit it; ⋮ for notes and colours" shows on two lines, ending in "…" only past line two. Single-line rows look unchanged (pill). Dragging a two-line row still works.

- [ ] **Step 7: Commit**

```bash
rtk git add src/components/TaskRow.tsx tests/ux-improvements.test.mjs
rtk git commit -m "feat: wrap task titles to two lines"
```

---

### Task 3: Visible, controllable rollover (I5)

Two parts: a `↻N` badge on rows that have slipped, and a "Send to backlog" action on the rollover toast. (There is no "undo rollover": rolling back would only roll the same tasks forward again on the next load.)

**Files:**
- Create: `src/lib/task-badges.ts`
- Modify: `src/store.ts` (`rolloverTasks` return type and body; new `moveTasksToBacklog`)
- Modify: `src/hooks/useRollover.ts`
- Modify: `src/components/TaskRow.tsx` (render the badge)
- Test: `tests/task-badges.test.mjs` (create), `tests/ux-improvements.test.mjs`

**Interfaces:**
- Consumes: `ToastAction`, `showToast(message, action?)` from Task 1.
- Produces: `getRolloverBadge(task: Pick<Task, 'done' | 'rolled_over_count'>): RolloverBadge | null` where `type RolloverBadge = { label: string; title: string; chronic: boolean }`; store `rolloverTasks: () => Promise<string[]>` (ids moved); store `moveTasksToBacklog: (ids: string[]) => Promise<void>`.

- [ ] **Step 1: Write the failing behavior test**

Create `tests/task-badges.test.mjs`:

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { getRolloverBadge } from '../src/lib/task-badges.ts'

test('no badge for tasks that never slipped', () => {
  assert.equal(getRolloverBadge({ done: false, rolled_over_count: 0 }), null)
})

test('no badge once a task is done', () => {
  assert.equal(getRolloverBadge({ done: true, rolled_over_count: 4 }), null)
})

test('a task moved once gets a singular title', () => {
  assert.deepEqual(getRolloverBadge({ done: false, rolled_over_count: 1 }), {
    label: '↻1', title: 'Moved forward 1 time', chronic: false,
  })
})

test('three or more moves is chronic, matching the review nudge', () => {
  assert.deepEqual(getRolloverBadge({ done: false, rolled_over_count: 3 }), {
    label: '↻3', title: 'Moved forward 3 times', chronic: true,
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests/task-badges.test.mjs`
Expected: FAIL with "Cannot find module … task-badges.ts".

- [ ] **Step 3: Implement `src/lib/task-badges.ts`**

```ts
import type { Task } from '../types.ts'

export type RolloverBadge = { label: string; title: string; chronic: boolean }

/** Same threshold as the review's "Still relevant?" nudge. */
const CHRONIC_ROLLOVERS = 3

/** Badge for an open task that rollover has moved forward at least once. */
export function getRolloverBadge(
  task: Pick<Task, 'done' | 'rolled_over_count'>,
): RolloverBadge | null {
  const count = task.rolled_over_count
  if (task.done || count <= 0) return null
  return {
    label: `↻${count}`,
    title: `Moved forward ${count} time${count === 1 ? '' : 's'}`,
    chronic: count >= CHRONIC_ROLLOVERS,
  }
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `node --test tests/task-badges.test.mjs`
Expected: 4 passing.

- [ ] **Step 5: Add the failing wiring test**

Append to `tests/ux-improvements.test.mjs`:

```js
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
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in the new test.

- [ ] **Step 6: Change `rolloverTasks` in `src/store.ts`**

In `type Actions`: replace `rolloverTasks: () => Promise<number>` with `rolloverTasks: () => Promise<string[]>`, and add below `restoreTask`:

```ts
  moveTasksToBacklog: (ids: string[]) => Promise<void>
```

Replace the whole `rolloverTasks: async () => { … },` implementation with:

```ts
  rolloverTasks: async () => {
    const today = formatDate(new Date())
    if (findOverdueTasks(get().tasks, { today }).length === 0) return []

    // Look habit tasks up in the database rather than in state: habit
    // templates may still be loading, and instances are only loaded for the
    // visible week.
    let habitTaskIds: Set<string>
    try {
      habitTaskIds = await loadHabitTaskIds()
    } catch (error) {
      console.error('rolloverTasks could not load habit tasks', error)
      return []
    }

    const overdue = findOverdueTasks(get().tasks, { today, skipTaskIds: habitTaskIds })
    const movedIds: string[] = []
    for (const task of overdue) {
      const saved = await get().updateTask(task.id, {
        date: today,
        rolled_over_count: task.rolled_over_count + 1,
        last_rolled_over_at: today,
        planned_date: task.planned_date ?? task.date,
      })
      if (!saved) continue
      movedIds.push(task.id)
      await logEvent(task.id, 'rolled-over', task.date, today)
    }

    return movedIds
  },

  moveTasksToBacklog: async (ids) => {
    for (const id of ids) {
      await get().moveTask(id, null, getTopOrderForDate(get().tasks, null))
    }
  },
```

(`getTopOrderForDate` is already imported in `store.ts`.)

- [ ] **Step 7: Rewrite `src/hooks/useRollover.ts`**

```ts
import { useEffect } from 'react'
import { useStore } from '../store'

export function useRollover() {
  const isLoading = useStore((s) => s.isLoading)

  useEffect(() => {
    if (isLoading) return // wait until the first load completes
    const run = async () => {
      const ids = await useStore.getState().rolloverTasks()
      if (ids.length === 0) return
      useStore.getState().showToast(
        `${ids.length} unfinished task${ids.length > 1 ? 's' : ''} moved to today`,
        {
          label: 'Send to backlog',
          run: () => { void useStore.getState().moveTasksToBacklog(ids) },
        },
      )
    }
    run()
  }, [isLoading])
}
```

- [ ] **Step 8: Render the badge in `src/components/TaskRow.tsx`**

Add the import: `import { getRolloverBadge } from "../lib/task-badges";`

After `const taskColor = getTaskColorHex(task.color);` add:

```ts
  const rolloverBadge = getRolloverBadge(task);
```

Immediately before the `{task.due_time && (` block, add:

```tsx
      {rolloverBadge && (
        <span
          className={`z-[1] flex-shrink-0 font-mono text-[11px] tabular-nums ${
            rolloverBadge.chronic ? "text-red-600" : "text-faint"
          }`}
          title={rolloverBadge.title}
          aria-label={rolloverBadge.title}
        >
          {rolloverBadge.label}
        </span>
      )}
```

The grid already has three `auto` columns (badge, due time, options button), so no template change is needed.

- [ ] **Step 9: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 10: Browser check**

Open `/demo` at 1280×800. In devtools, set a past `date` on an undone task in `localStorage['weeklie.demo.v2']` and reload.
Expected: toast "1 unfinished task moved to today · SEND TO BACKLOG"; the row shows `↻1`. Clicking "Send to backlog" moves it to the top of the backlog, still showing `↻1`.

- [ ] **Step 11: Commit**

```bash
rtk git add src/lib/task-badges.ts src/store.ts src/hooks/useRollover.ts src/components/TaskRow.tsx tests/task-badges.test.mjs tests/ux-improvements.test.mjs
rtk git commit -m "feat: show rollover count on tasks and offer send-to-backlog"
```

---

### Task 4: Week number, year, and "Focus" (I3)

The small "WEEK" label becomes "Week 50 · 2026". The focus toggle is renamed "Focus" so "Today" no longer reads as navigation (navigation is the "This week" button from the bug-fix branch).

**Files:**
- Modify: `src/dates.ts` (add `formatWeekMeta`)
- Modify: `src/components/WeekHeader.tsx` (label; focus button text and aria-label; mobile menu item)
- Modify: `src/components/KeyboardShortcutsDialog.tsx`, `src/components/FeaturesScreen.tsx` (shortcut label)
- Modify: `tests/keyboard-navigation.test.mjs:51`
- Test: `tests/week-meta.test.mjs` (create), `tests/ux-improvements.test.mjs`

**Interfaces:**
- Produces: `formatWeekMeta(weekStart: Date): string` → `"Week 50 · 2026"` (ISO week and ISO week-year).

- [ ] **Step 1: Write the failing behavior test**

Create `tests/week-meta.test.mjs` (values verified with date-fns on 2026-12-13: Dec 7 2026 → W50/2026, Dec 28 2026 → W53/2026, Jan 4 2027 → W1/2027):

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { formatWeekMeta } from '../src/dates.ts'

test('labels a mid-year week', () => {
  assert.equal(formatWeekMeta(new Date(2026, 11, 7)), 'Week 50 · 2026')
})

test('uses the ISO week-year across New Year (53-week year)', () => {
  assert.equal(formatWeekMeta(new Date(2026, 11, 28)), 'Week 53 · 2026')
})

test('first ISO week of the next year', () => {
  assert.equal(formatWeekMeta(new Date(2027, 0, 4)), 'Week 1 · 2027')
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests/week-meta.test.mjs`
Expected: FAIL, `formatWeekMeta` is not exported.

- [ ] **Step 3: Implement in `src/dates.ts`**

`getISOWeek` and `getISOWeekYear` are already imported. Add after `formatWeekLabel`:

```ts
/** "Week 50 · 2026": ISO week number and ISO week-year of the given week. */
export function formatWeekMeta(weekStart: Date): string {
  return `Week ${getISOWeek(weekStart)} · ${getISOWeekYear(weekStart)}`
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `node --test tests/week-meta.test.mjs` — Expected: 3 passing.

- [ ] **Step 5: Add the failing UI test**

Append to `tests/ux-improvements.test.mjs`:

```js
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
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in the new test.

- [ ] **Step 6: Update `src/components/WeekHeader.tsx`**

Add `formatWeekMeta` to the `../dates` import list.

Replace the label span content:

```tsx
          <span className="font-mono text-[11px] uppercase text-muted tracking-[0.08em] leading-none mb-1">
            {formatWeekMeta(currentWeekStart)}
          </span>
```

On the desktop focus button change `aria-label="Toggle today focus"` to `aria-label="Focus on today"` and its inner text `<span className="hidden md:inline px-4">Today</span>` to `<span className="hidden md:inline px-4">Focus</span>`.

In the mobile "More actions" menu, change the first item's `<span>Today</span>` to `<span>Focus on today</span>`.

- [ ] **Step 7: Update the shortcut label in both lists**

In `src/components/KeyboardShortcutsDialog.tsx` and `src/components/FeaturesScreen.tsx`, change `["Toggle today", "T"],` to `["Focus on today", "T"],`.

- [ ] **Step 8: Update `tests/keyboard-navigation.test.mjs:51`**

Change `assert.match(help, /Toggle today/);` to `assert.match(help, /Focus on today/);`.

- [ ] **Step 9: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 10: Commit**

```bash
rtk git add src/dates.ts src/components/WeekHeader.tsx src/components/KeyboardShortcutsDialog.tsx src/components/FeaturesScreen.tsx tests/week-meta.test.mjs tests/keyboard-navigation.test.mjs tests/ux-improvements.test.mjs
rtk git commit -m "feat: show week number and year; rename today focus to Focus"
```

---

### Task 5: Simpler task settings menu (I4)

- One "Repeat" heading and one summary line (drop the duplicates).
- Preset buttons (Never, Daily, …, Yearly) save immediately, like every other setting.
- "Target per period" and the Save button appear only for "Custom…", where several fields are edited together.

**Files:**
- Modify: `src/components/HabitRepeatPopover.tsx`
- Modify: `src/components/TaskRow.tsx` (Repeat section; remove now-unused `habitTemplates`/`template`/`formatRecurrenceSummary`)
- Test: `tests/ux-improvements.test.mjs`

- [ ] **Step 1: Add the failing test**

Append to `tests/ux-improvements.test.mjs`:

```js
test('repeat presets autosave; target and Save only for custom', () => {
  const popover = read('components/HabitRepeatPopover.tsx')
  assert.doesNotMatch(popover, />Repeat</)
  assert.match(popover, /void save\(nextRule\)/)
  assert.match(popover, /const save = async \(nextRule: RecurrenceRule \| null = rule\)/)
  assert.match(popover, /\{preset === "custom" && \(\s*<>\s*<section className=\{SETTINGS_SECTION_CLASS\}>\s*<div className=\{SETTINGS_LABEL_CLASS\}>Target per period/)
  const row = read('components/TaskRow.tsx')
  assert.doesNotMatch(row, /formatRecurrenceSummary/)
})
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in the new test.

- [ ] **Step 2: Update `save` and `handlePreset` in `src/components/HabitRepeatPopover.tsx`**

Replace `handlePreset` with:

```ts
  const handlePreset = (value: RecurrencePreset) => {
    setPreset(value);
    if (value === "custom") {
      // Custom rules span several fields; they save with the Save button.
      setRule(
        rule ?? { freq: "weekly", interval: 1, byWeekdays: [baseDate.getDay()] },
      );
      return;
    }
    const nextRule = value === "never" ? null : presetToRule(value, baseDate);
    setRule(nextRule);
    void save(nextRule);
  };
```

Replace `save` with (it must be declared **before** `handlePreset`, so move it above):

```ts
  const save = async (nextRule: RecurrenceRule | null = rule) => {
    setSaveState("saving");
    try {
      await upsertHabitTemplate(taskId, nextRule, Math.max(1, target));
      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 1500);
    } catch {
      setSaveState("error");
    }
  };
```

Update the custom Save button's handler from `save();` to `void save();`.

- [ ] **Step 3: Restructure the popover JSX**

Remove the `<div className={SETTINGS_LABEL_CLASS}>Repeat</div>` line from the first `<section>` (the preset grid stays).

Replace everything from the `{/* Target per period */}`-equivalent section (the `<section>` whose label is "Target per period") through the closing `</button>` of the Save button with:

```tsx
      <div className="rounded-xl bg-ink/[0.035] px-3 py-2 text-xs text-muted" role="status">
        {summary}
        {progress ? ` — ${progress.completed}/${progress.total} done this week` : null}
        {saveState === "saving" ? " · Saving…" : null}
        {saveState === "saved" ? " · Saved" : null}
        {saveState === "error" ? " · Couldn't save" : null}
      </div>

      {preset === "custom" && (
        <>
          <section className={SETTINGS_SECTION_CLASS}>
            <div className={SETTINGS_LABEL_CLASS}>Target per period</div>
            <input
              type="number"
              min={1}
              value={target}
              onChange={(e) => setTarget(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full rounded-xl border border-rule bg-bg/40 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ink/15"
            />
          </section>

          <button
            type="button"
            disabled={saveState === "saving"}
            onClick={(e) => {
              e.stopPropagation();
              void save();
            }}
            className="w-full rounded-md bg-ink px-4 py-2 font-mono text-[13px] uppercase text-bg disabled:opacity-60"
          >
            {saveState === "saving" ? "Saving…" : "Save custom repeat"}
          </button>
        </>
      )}
```

- [ ] **Step 4: Simplify the Repeat section in `src/components/TaskRow.tsx`**

Replace:

```tsx
            <SettingsSection label="Repeat">
              <div className="rounded-xl border border-rule bg-bg/40 p-3">
                <div className="mb-3 text-sm text-muted">
                  {template
                    ? formatRecurrenceSummary(template.recurrence)
                    : "Never"}
                </div>
                <HabitRepeatPopover
```

with:

```tsx
            <SettingsSection label="Repeat">
              <div className="rounded-xl border border-rule bg-bg/40 p-3">
                <HabitRepeatPopover
```

Then delete the now-unused lines `import { formatRecurrenceSummary } from "../lib/habits";`, `const habitTemplates = useStore((s) => s.habitTemplates);` and `const template = habitTemplates.find((t) => t.task_id === task.id && t.active);`. Run `rtk tsc -b` to confirm nothing else used them.

- [ ] **Step 5: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 6: Browser check**

In `/demo`, open ⋮ on a task. Expected:
- One "REPEAT" label.
- Clicking "Daily" shows "Daily · Saving…" then "Daily · Saved", and occurrences appear on later days.
- "Custom…" reveals frequency, interval, target and "Save custom repeat".
- "Never" stops the repeat.

- [ ] **Step 7: Commit**

```bash
rtk git add src/components/HabitRepeatPopover.tsx src/components/TaskRow.tsx tests/ux-improvements.test.mjs
rtk git commit -m "feat: autosave repeat presets and declutter the task menu"
```

---

### Task 6: One close icon everywhere; say why "Copy last week" is off (I8, part 1)

**Files:**
- Create: `src/components/icons.tsx`
- Modify: `src/components/QuickCaptureDialog.tsx`, `KeyboardShortcutsDialog.tsx`, `BacklogPanel.tsx`, `ReviewScreen.tsx`, `AboutScreen.tsx`, `FeaturesScreen.tsx`, `Toast.tsx`, `TaskRow.tsx` (close glyphs)
- Modify: `src/components/WeekHeader.tsx` (mobile copy item)
- Test: `tests/ux-improvements.test.mjs`

**Interfaces:**
- Produces: `CloseIcon({ className }: { className?: string })` and `MenuIcon({ className }: { className?: string })` exported from `src/components/icons.tsx`; default `className` is `"h-4 w-4"`. Task 7 uses `MenuIcon`.

- [ ] **Step 1: Add the failing test**

Append to `tests/ux-improvements.test.mjs`:

```js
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
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in both new tests.

- [ ] **Step 2: Create `src/components/icons.tsx`**

```tsx
type IconProps = { className?: string };

export function CloseIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

export function MenuIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}
```

- [ ] **Step 3: Replace each glyph**

Add `import { CloseIcon } from "./icons";` to each file below, then:

| File | Replace | With |
|---|---|---|
| `QuickCaptureDialog.tsx` | the text `x` inside the "Close quick capture" button | `<CloseIcon />` |
| `KeyboardShortcutsDialog.tsx` | the text `x` inside the "Close keyboard shortcuts" button | `<CloseIcon />` |
| `BacklogPanel.tsx` | the text `x` inside the "Clear backlog filter" button | `<CloseIcon className="h-3.5 w-3.5" />` |
| `ReviewScreen.tsx` | the text `✕` inside the "Close" button | `<CloseIcon className="h-5 w-5" />` |
| `AboutScreen.tsx` | the whole `<svg …>…<path d="M6 6l12 12M6 18L18 6" /></svg>` in "Close about" | `<CloseIcon className="w-5 h-5" />` |
| `FeaturesScreen.tsx` | the whole `<svg …>…<path d="M6 6l12 12M6 18L18 6" /></svg>` in "Close features" | `<CloseIcon className="w-5 h-5" />` |
| `Toast.tsx` | the whole `<svg …>…</svg>` in the "Dismiss" button | `<CloseIcon />` |
| `TaskRow.tsx` | the whole `<svg …>…<path d="M18 6L6 18M6 6l12 12" /></svg>` in "Close task settings" | `<CloseIcon />` |

For `Toast.tsx` the relative import is `import { CloseIcon } from './icons'`.

- [ ] **Step 4: Explain the disabled mobile "Copy last week"**

In `src/components/WeekHeader.tsx`, inside the mobile menu's copy button, replace `<span>{copyLastWeekLabel}</span>` with:

```tsx
                  <span className="flex flex-col items-start text-left">
                    <span>{copyLastWeekLabel}</span>
                    {copyableCount === 0 && !isCopyingLastWeek && (
                      <span className="text-[11px] normal-case text-faint">
                        Nothing to copy from last week
                      </span>
                    )}
                  </span>
```

- [ ] **Step 5: Run the gate and grep for stragglers**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Then: `grep -rn -e "M18 6L6 18" -e "M6 6l12 12" -e "✕" src/components`
Expected: all green; the grep matches only `src/components/icons.tsx` and the hamburger "open" state in `FloatingNav.tsx` (`M6 6l12 12` there is part of its own X and is removed in Task 7).

- [ ] **Step 6: Commit**

```bash
rtk git add src/components tests/ux-improvements.test.mjs
rtk git commit -m "refactor: share one close icon; explain disabled copy on mobile"
```

---

### Task 7: Desktop chrome moves into the header (I2, I8 part 2)

On desktop (≥ 768 px) the floating pill and the + button stop rendering, so nothing covers the backlog or Sunday. Their functions move into the header: a "+" button (quick capture) and a ☰ menu (About, Theme, Features, **Keyboard shortcuts**, Forget device). On phones the pill stays, and its menu gains "Keyboard shortcuts" too.

**Theme risk (verified):** the saved theme is applied today only because `FloatingNav` calls `useTheme()` on mount (`src/components/FloatingNav.tsx:56`; nothing in `index.html` or `main.tsx` applies it). If the pill stops rendering on desktop, a saved Light/Dark choice would silently stop applying there. So `useTheme()` moves into `App`, which is always mounted, and the menus receive `theme`/`onThemeChange` as props.

**Header width (inferred, verify in Step 9):** with "This week", Focus, Hide done, Copy last week, Review, +, ☰ and the chevrons, the header needs ≈ 860 px. So the text actions switch to the `lg` breakpoint (1024 px). Between 768 and 1023 px the existing "More actions" ⋮ menu carries them.

**Files:**
- Create: `src/components/AppMenu.tsx`
- Modify: `src/components/FloatingNav.tsx` (use `AppMenu`; render nothing on desktop; drop local `useTheme`, `THEME_OPTIONS`, `Hamburger`)
- Modify: `src/components/WeekHeader.tsx` (props; "+" and ☰ menu; `md:`→`lg:` for text actions)
- Modify: `src/App.tsx` (call `useTheme()`; pass props)
- Modify: `tests/theme-switcher.test.mjs`, `tests/auth-nav-login-background.test.mjs` (theme and forget assertions now live in `AppMenu.tsx`)
- Test: `tests/ux-improvements.test.mjs`

**Interfaces:**
- Consumes: `MenuIcon`, `CloseIcon` (Task 6); `useIsDesktop()`; store `openKeyboardHelp`, `openQuickCapture`.
- Produces: `AppMenu` default export with props `{ theme: ThemeMode; onThemeChange: (mode: ThemeMode) => void; onShowAbout?: () => void; onShowFeatures?: () => void; onShowShortcuts?: () => void; onForgetDevice?: () => void; onDone: () => void }`. `WeekHeader` props become `{ onShowReview?; onShowAbout?; onShowFeatures?; onForgetDevice?; theme: ThemeMode; onThemeChange: (mode: ThemeMode) => void }`. `FloatingNav` gains the same `theme`/`onThemeChange` props.

- [ ] **Step 1: Add the failing test**

Append to `tests/ux-improvements.test.mjs`:

```js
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
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL (no `AppMenu.tsx`).

- [ ] **Step 2: Create `src/components/AppMenu.tsx`**

```tsx
import type { ThemeMode } from "../hooks/useTheme";
import { isDemoMode } from "../lib/supabase";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const ITEM_CLASS =
  "block w-full text-left font-mono text-[13px] uppercase opacity-70 hover:opacity-100 py-3 transition focus-visible:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ink/10 focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

type Props = {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onShowAbout?: () => void;
  onShowFeatures?: () => void;
  onShowShortcuts?: () => void;
  onForgetDevice?: () => void;
  /** Called after any item that should close the surrounding menu. */
  onDone: () => void;
};

/** App-level menu items, shared by the mobile pill and the desktop header. */
export default function AppMenu({
  theme,
  onThemeChange,
  onShowAbout,
  onShowFeatures,
  onShowShortcuts,
  onForgetDevice,
  onDone,
}: Props) {
  const run = (action?: () => void) => () => {
    action?.();
    onDone();
  };

  return (
    <div className="flex flex-col">
      <button type="button" onClick={run(onShowAbout)} className={ITEM_CLASS}>
        About
      </button>
      <div className="flex items-center justify-between gap-3 py-3">
        <span className="font-mono text-[13px] uppercase opacity-70">Theme</span>
        <div className="grid grid-cols-3 rounded-full bg-ink/[0.055] p-1" aria-label="Theme mode">
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onThemeChange(option.value)}
                aria-pressed={active}
                aria-label={`Set theme to ${option.label}`}
                className={`rounded-full px-2.5 py-1.5 font-mono text-[11px] uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 ${
                  active
                    ? "bg-ink text-bg shadow-sm"
                    : "text-muted hover:bg-ink/[0.06] hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={run(onShowFeatures)} className={ITEM_CLASS}>
        Features
      </button>
      <button type="button" onClick={run(onShowShortcuts)} className={ITEM_CLASS}>
        Keyboard shortcuts
      </button>
      <div className="h-px bg-rule my-1" />
      <button type="button" onClick={run(onForgetDevice)} className={ITEM_CLASS}>
        {isDemoMode ? <>Reset demo data</> : <>Forget this device</>}
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Rewrite `src/components/FloatingNav.tsx`**

```tsx
import { useState } from "react";
import { useHideOnScroll } from "../hooks/useHideOnScroll";
import { useIsDesktop } from "../hooks/useIsDesktop";
import type { ThemeMode } from "../hooks/useTheme";
import { useStore } from "../store";
import AppMenu from "./AppMenu";
import { CloseIcon, MenuIcon } from "./icons";

type Props = {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onForgetDevice?: () => void;
  onShowAbout?: () => void;
  onShowFeatures?: () => void;
  onOpenQuickCapture?: () => void;
};

/** Phone-only chrome: the bottom pill (wordmark + menu) and the + button. */
export default function FloatingNav({
  theme,
  onThemeChange,
  onForgetDevice,
  onShowAbout,
  onShowFeatures,
  onOpenQuickCapture,
}: Props) {
  const [open, setOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const hidden = useHideOnScroll(".weekgrid", !isDesktop);
  const openKeyboardHelp = useStore((s) => s.openKeyboardHelp);

  // Desktop has these controls in the header (WeekHeader).
  if (isDesktop) return null;

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[4px] transition-opacity duration-200 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setOpen(false)}
        aria-hidden
      />

      <nav
        className={`fixed z-50 bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] left-1/2 -translate-x-1/2 w-[min(22rem,calc(100vw-2rem))] bg-surface border border-rule-strong rounded-2xl shadow-lg overflow-hidden transition-all duration-250 ease-out origin-bottom ${
          open
            ? "opacity-100 scale-100 translate-y-0"
            : "opacity-0 scale-95 translate-y-2 pointer-events-none"
        }`}
        // inert, not just aria-hidden: a closed menu must also leave the
        // tab order, or keyboard users tab into invisible buttons.
        inert={!open}
      >
        <div className="px-6 py-2">
          <AppMenu
            theme={theme}
            onThemeChange={onThemeChange}
            onShowAbout={onShowAbout}
            onShowFeatures={onShowFeatures}
            onShowShortcuts={openKeyboardHelp}
            onForgetDevice={() => onForgetDevice?.()}
            onDone={() => setOpen(false)}
          />
        </div>
      </nav>

      <div
        className={`fixed z-50 bottom-[calc(env(safe-area-inset-bottom,0px)+16px)] left-4 w-[calc(100%-6rem)] sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(24rem,calc(100%-7rem))] bg-ink text-bg rounded-full shadow-xl border border-ink/5 transition-all duration-300 ${
          hidden ? "translate-y-[150%] opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <span className="inline-flex items-center shrink-0">
            <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-light-theme h-[20px] w-auto" />
            <img src="/weekly-logo-dark.svg" alt="" aria-hidden className="logo-on-dark-theme h-[20px] w-auto" />
          </span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            className="grid place-items-center w-10 h-10 -mr-1 rounded-full text-bg hover:bg-bg/10 active:scale-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg/20 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            {open ? <CloseIcon className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenQuickCapture}
        aria-label="Open quick capture"
        className={`fixed z-[60] right-[calc(env(safe-area-inset-right,0px)+16px)] bottom-[calc(env(safe-area-inset-bottom,0px)+16px)] grid h-14 w-14 place-items-center rounded-full bg-ink text-bg shadow-xl border border-ink/5 transition-all duration-300 hover:bg-ink/90 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
          hidden ? "translate-y-[150%] opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <span className="text-[30px] leading-none">+</span>
      </button>
    </>
  );
}
```

All hooks run before the early `return null`, so hook order is stable.

- [ ] **Step 4: Update `src/components/WeekHeader.tsx`**

Imports: add

```ts
import { useEffect } from "react";   // merge into the existing "react" import
import type { ThemeMode } from "../hooks/useTheme";
import AppMenu from "./AppMenu";
import { MenuIcon } from "./icons";
```

Props:

```ts
type Props = {
  onShowReview?: () => void;
  onShowAbout?: () => void;
  onShowFeatures?: () => void;
  onForgetDevice?: () => void;
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
};

export default function WeekHeader({
  onShowReview,
  onShowAbout,
  onShowFeatures,
  onForgetDevice,
  theme,
  onThemeChange,
}: Props) {
```

Inside the component, next to `menuOpen`, add:

```ts
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const openQuickCapture = useStore((s) => s.openQuickCapture);
  const openKeyboardHelp = useStore((s) => s.openKeyboardHelp);

  useEffect(() => {
    if (!appMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAppMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [appMenuOpen]);
```

Breakpoint switch for text actions (`md` → `lg`):
- Title block: `md:w-[280px]` → `lg:w-[280px]`.
- Desktop actions group: `<div className="hidden md:flex items-center gap-2">` → `<div className="hidden lg:flex items-center gap-2">`.
- "More actions" wrapper: `<div className="relative md:hidden">` → `<div className="relative lg:hidden">`.
- "This week" button: change its `md:` classes to `lg:` (`lg:w-auto lg:px-3 lg:border lg:border-rule-strong lg:rounded-md`), the icon span `md:hidden` → `lg:hidden`, the text span `hidden md:inline` → `hidden lg:inline`.

At the end of the right-hand button row (after the "More actions" wrapper `</div>`), add the desktop "+" and ☰ menu:

```tsx
          {/* Wrapper owns visibility: putting hidden/md:grid on the button
              itself would fight the `grid` it needs for centering. */}
          <div className="hidden md:block">
            <button
              type="button"
              onClick={openQuickCapture}
              aria-label="Open quick capture"
              title="Quick capture (Cmd/Ctrl + K)"
              className="grid place-items-center w-10 h-8 rounded-lg bg-ink text-bg text-[20px] leading-none hover:opacity-85 active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
            >
              +
            </button>
          </div>

          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setAppMenuOpen((v) => !v)}
              aria-expanded={appMenuOpen}
              aria-label={appMenuOpen ? "Close menu" : "Open menu"}
              className={NAV_BUTTON_CLASS}
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            {appMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAppMenuOpen(false)} aria-hidden />
                <div className="absolute right-0 top-full mt-1 z-[45] w-80 bg-surface border border-rule-strong rounded-xl shadow-lg overflow-hidden px-5 py-1">
                  <AppMenu
                    theme={theme}
                    onThemeChange={onThemeChange}
                    onShowAbout={onShowAbout}
                    onShowFeatures={onShowFeatures}
                    onShowShortcuts={openKeyboardHelp}
                    onForgetDevice={onForgetDevice}
                    onDone={() => setAppMenuOpen(false)}
                  />
                </div>
              </>
            )}
          </div>
```

- [ ] **Step 5: Update `src/App.tsx`**

Add `import { useTheme } from './hooks/useTheme'`. Near the other hooks at the top of `App` (before any early return), add:

```ts
  // Applies the saved theme on load. Lives here, not in a menu, because the
  // menus are not always mounted (the pill is phone-only).
  const { theme, setTheme } = useTheme()
```

Change the `<WeekHeader … />` element to:

```tsx
            <WeekHeader
              onShowReview={() => setShowReview(true)}
              onShowAbout={() => setShowAbout(true)}
              onShowFeatures={() => setShowFeatures(true)}
              onForgetDevice={handleForgetDevice}
              theme={theme}
              onThemeChange={setTheme}
            />
```

Add `theme={theme}` and `onThemeChange={setTheme}` to `<FloatingNav … />` (keep its existing props, including `onForgetDevice={handleForgetDevice}`, which `tests/auth-nav-login-background.test.mjs` asserts).

- [ ] **Step 6: Point the moved assertions at `AppMenu.tsx`**

`tests/theme-switcher.test.mjs`: change the `floatingNavSource` read to `src/components/AppMenu.tsx` (rename the variable to `appMenuSource` and update the test title to "AppMenu exposes System, Light, and Dark theme options"). The asserted strings (`Theme`, `System`, `Light`, `Dark`, `` aria-label={`Set theme to ${option.label}`} ``) are unchanged.

`tests/auth-nav-login-background.test.mjs`: keep the `onForgetDevice?: () => void` and `onForgetDevice?.()` assertions on `FloatingNav.tsx` (both still match). Move the `>\s*Forget this device\s*<` and the `doesNotMatch(… href="#login" …)` assertions to a new `appMenuSource` read from `src/components/AppMenu.tsx`.

- [ ] **Step 7: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 8: Theme regression check (browser)**

In `/demo` at 1280 px: open ☰, choose Dark, reload.
Expected: still dark after the reload. On the old code this worked only because the pill was mounted, so this checks that the theme now applies from `App`.

- [ ] **Step 9: Layout check at three widths (browser)**

Check `/demo` at 1280, 1024 and 800 px, on the current week and on a past week (so "This week" shows).
Expected:
- No header overflow (`document.querySelector('header').scrollWidth <= clientWidth`).
- No pill or floating + on any of them.
- At 800 px the week actions are in ⋮ "More actions" and app items are in ☰.
- At 390 px (phone) the pill, the floating + and its menu still work, and its menu shows "Keyboard shortcuts".

- [ ] **Step 10: Commit**

```bash
rtk git add src/components/AppMenu.tsx src/components/FloatingNav.tsx src/components/WeekHeader.tsx src/App.tsx tests/theme-switcher.test.mjs tests/auth-nav-login-background.test.mjs tests/ux-improvements.test.mjs
rtk git commit -m "feat: move desktop menu and quick capture into the header"
```

---

### Task 8: Collapse empty past days on mobile (I6)

On phones, a past day with no visible tasks shrinks to its 44 px header ("Nothing planned"); tapping it expands it. Desktop is unchanged.

**Files:**
- Create: `src/lib/week-layout.ts`
- Modify: `src/components/DayColumn.tsx` (prop `collapsible`, collapsed render)
- Modify: `src/components/WeekGrid.tsx` (pass `collapsible` on mobile)
- Test: `tests/week-layout.test.mjs` (create), `tests/ux-improvements.test.mjs`

**Interfaces:**
- Produces: `shouldCollapseDay(dateKey: string, todayKey: string, visibleTaskCount: number): boolean`; `DayColumn` prop `collapsible?: boolean` (default `false`).

- [ ] **Step 1: Write the failing behavior test**

Create `tests/week-layout.test.mjs`:

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldCollapseDay } from '../src/lib/week-layout.ts'

test('an empty past day collapses', () => {
  assert.equal(shouldCollapseDay('2026-12-07', '2026-12-13', 0), true)
})

test('today never collapses, even when empty', () => {
  assert.equal(shouldCollapseDay('2026-12-13', '2026-12-13', 0), false)
})

test('future days never collapse', () => {
  assert.equal(shouldCollapseDay('2026-12-14', '2026-12-13', 0), false)
})

test('a past day with tasks stays open', () => {
  assert.equal(shouldCollapseDay('2026-12-07', '2026-12-13', 2), false)
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests/week-layout.test.mjs`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `src/lib/week-layout.ts`**

```ts
/**
 * Mobile only: an empty day already behind us takes space without telling the
 * user anything. Date keys are yyyy-MM-dd, so string order is date order.
 */
export function shouldCollapseDay(
  dateKey: string,
  todayKey: string,
  visibleTaskCount: number,
): boolean {
  return dateKey < todayKey && visibleTaskCount === 0
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `node --test tests/week-layout.test.mjs` — Expected: 4 passing.

- [ ] **Step 5: Add the failing wiring test**

Append to `tests/ux-improvements.test.mjs`:

```js
test('mobile grid collapses empty past days', () => {
  const column = read('components/DayColumn.tsx')
  assert.match(column, /collapsible\?: boolean/)
  assert.match(column, /shouldCollapseDay\(dateKey, formatDate\(new Date\(\)\), tasks\.length\)/)
  assert.match(column, /Nothing planned/)
  assert.match(read('components/WeekGrid.tsx'), /<DayColumn date=\{day\} collapsible \/>/)
})
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in the new test.

- [ ] **Step 6: Implement in `src/components/DayColumn.tsx`**

Imports: add `import { useState } from "react";` and `import { shouldCollapseDay } from "../lib/week-layout";`.

Props:

```ts
type Props = {
  date: Date;
  /** Phone layout: let an empty past day shrink to its header. */
  collapsible?: boolean;
};

export default function DayColumn({ date, collapsible = false }: Props) {
```

After `const today = isToday(date);` add:

```ts
  const [expanded, setExpanded] = useState(false);
  const collapsed =
    collapsible && !expanded && shouldCollapseDay(dateKey, formatDate(new Date()), tasks.length);

  if (collapsed) {
    return (
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`${dayName} ${dayNum} ${monthName}: nothing planned. Show day`}
        className="weeklie-focus-ring w-full px-2 min-h-[44px] flex items-center justify-between gap-2 bg-bg text-left"
      >
        <span className="flex items-baseline gap-1.5 opacity-60">
          <span className="font-mono font-semibold text-[18px] leading-none tabular-nums text-ink">
            {String(dayNum).padStart(2, "0")}
          </span>
          <span className="font-mono font-semibold text-[18px] uppercase text-ink leading-none">
            {monthName}
          </span>
        </span>
        <span className="font-mono text-[12px] text-faint">Nothing planned · {dayName}</span>
      </button>
    );
  }
```

This early return comes after every hook in the component (`useStore`, `useDroppable`, `useState`), so hook order is stable. Keeping `ref={setNodeRef}` means a task can still be dropped onto a collapsed day.

- [ ] **Step 7: Pass the prop on mobile in `src/components/WeekGrid.tsx`**

In the mobile branch only, change `<DayColumn date={day} />` to `<DayColumn date={day} collapsible />`.

- [ ] **Step 8: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 9: Browser check**

Open `/demo` at 390×844 on a day later than Monday.
Expected:
- Earlier empty days show as single 44 px rows reading "Nothing planned · Mon" and so on.
- Tapping one expands it with its "Add task…" line.
- Today and future days look unchanged.
- At 1280 px nothing collapses.

- [ ] **Step 10: Commit**

```bash
rtk git add src/lib/week-layout.ts src/components/DayColumn.tsx src/components/WeekGrid.tsx tests/week-layout.test.mjs tests/ux-improvements.test.mjs
rtk git commit -m "feat: collapse empty past days on mobile"
```

---

### Task 9: Review leads into planning (I7)

The reflection becomes a multi-line textarea. A second button, "Save & plan next week", saves the review, closes it, and opens next week. It doesn't copy tasks: slipped tasks already have per-task "Next wk" buttons, and copying undone tasks while rollover will also move them would duplicate them.

**Files:**
- Modify: `src/components/ReviewScreen.tsx`
- Test: `tests/ux-improvements.test.mjs`

- [ ] **Step 1: Add the failing test**

Append to `tests/ux-improvements.test.mjs`:

```js
test('review reflection is multi-line and can lead into next week', () => {
  const review = read('components/ReviewScreen.tsx')
  assert.match(review, /<textarea[\s\S]*?aria-label="Weekly reflection"/)
  assert.match(review, /const handleSave = async \(planNextWeek: boolean\)/)
  assert.match(review, /if \(planNextWeek\) void setCurrentWeekStart\(nextWeek\(weekStart\)\)/)
  assert.match(review, /Save & plan next week/)
})
```

Run: `node --test tests/ux-improvements.test.mjs` — Expected: FAIL in the new test.

- [ ] **Step 2: Implement in `src/components/ReviewScreen.tsx`**

Imports: change `import { getWeekId } from "../dates";` to `import { getWeekId, nextWeek } from "../dates";`. Add `const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart);` next to the other store selectors.

Change the save handler's signature and success branch:

```ts
  const handleSave = async (planNextWeek: boolean) => {
```

…and replace

```ts
    if (await saveReview(review)) {
      onClose();
    } else {
```

with:

```ts
    if (await saveReview(review)) {
      onClose();
      if (planNextWeek) void setCurrentWeekStart(nextWeek(weekStart));
    } else {
```

Replace the reflection `<input … />` with:

```tsx
          <textarea
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="How was your week? What would you change next week?"
            name="reflection"
            aria-label="Weekly reflection"
            rows={3}
            className="w-full resize-y rounded-xl border border-rule-strong bg-transparent p-3 text-[16px] leading-relaxed outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/15 transition-colors"
          />
```

Replace the single bottom "Done" button with two:

```tsx
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            onClick={() => handleSave(false)}
            disabled={saveState === "saving"}
            className="w-full py-3.5 rounded-md border border-rule-strong font-mono text-[14px] uppercase text-ink hover:bg-ink/[0.06] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            {saveState === "saving" ? "Saving…" : "Done"}
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={saveState === "saving"}
            className="w-full py-3.5 bg-ink text-bg rounded-md font-mono text-[14px] uppercase hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Save & plan next week
          </button>
        </div>
```

- [ ] **Step 3: Run the gate**

Run: `rtk lint && rtk tsc -b && rtk npm test`
Expected: all green.

- [ ] **Step 4: Browser check**

In `/demo`, open Review, type two lines of reflection, click "Save & plan next week".
Expected:
- The review closes and the header shows next week ("This week" button visible).
- Going back to this week and reopening Review shows the saved reflection with line breaks.
- The streak line now appears ("1-week review streak").

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/ReviewScreen.tsx tests/ux-improvements.test.mjs
rtk git commit -m "feat: multi-line reflection and save-and-plan-next-week in review"
```

---

### Task 10: Docs and final verification

**Files:**
- Modify: `README.md` (Features section)
- Modify: `src/components/FeaturesScreen.tsx` (feature descriptions)

- [ ] **Step 1: Update `src/components/FeaturesScreen.tsx` descriptions**

| Item `name` | New `desc` |
|---|---|
| `Repeating tasks` | `Set a task to repeat daily, on weekdays, on weekends, weekly, every two weeks, monthly, yearly, or on a custom schedule. Presets save as soon as you pick them; custom schedules have their own Save. Each week gets its own copies.` |
| `Today focus` | `Collapse the grid to just today with the Focus button or T. Only available while you're looking at the current week.` |
| `Automatic rollover` | `Unfinished tasks from past days move to today, and the notice lets you send them to the backlog instead. A ↻ count on a task shows how many times it has moved. Repeating tasks stay where they were.` |

Add to the "Weekly review" group:

```ts
      {
        name: "Plan next week",
        desc: "Finish a review with \"Save & plan next week\" to jump straight into the coming week.",
      },
```

- [ ] **Step 2: Update `README.md`**

In "Planning the week", replace the Today-focus bullet under "Day-to-day execution" with:

```md
- **Today focus** — the **Focus** button (or `T`) collapses the grid to just today; it is available only on the current week. **This week** jumps back to the current week from any other.
```

Add under "Day-to-day execution":

```md
- **Visible rollover** — unfinished tasks from past days move to today; the notice offers **Send to backlog**, and a `↻N` badge shows how often a task has slipped.
```

Add under "Weekly review":

```md
- **Plan next week** — **Save & plan next week** saves the review and opens the coming week.
```

- [ ] **Step 3: Full gate and build**

Run: `rtk lint && rtk tsc -b && rtk npm test && rtk npm run build`
Expected: no lint or type errors, all tests pass (128 from before, plus the new ones), build succeeds. The "chunks larger than 500 kB" warning was already there before this plan.

- [ ] **Step 4: End-to-end browser pass**

Using `/demo`, at 1280×800 and 390×844, in both Light and Dark (set via ☰ / pill menu):
- Two-line titles.
- Header: "Week N · YYYY"; Focus; This week on other weeks; + and ☰ on desktop.
- No pill or floating + on desktop.
- Task menu: one Repeat heading; presets autosave.
- Rollover toast offers Send to backlog; `↻N` badges show.
- Mobile: empty past days collapsed.
- Review: textarea; Save & plan next week.
- Keyboard shortcuts reachable from the menu.
- Every close button uses the same icon.

Clear `localStorage['weeklie.demo.v2']` afterwards.

- [ ] **Step 5: Commit**

```bash
rtk git add README.md src/components/FeaturesScreen.tsx
rtk git commit -m "docs: describe the UX improvements"
```

---

## Self-review notes

- **Coverage:** I1→T2, I2→T7, I3→T4, I4→T5, I5→T1+T3, I6→T8, I7→T9, I8→T6+T7. The toast-action groundwork (T1) exists only to serve I5.
- **Out of scope on purpose:**
  - Redesigning the desktop grid shape. Sunday stays the bottom-right cell; T7 removes what covered it.
  - A mobile day-tab strip; collapsing past days (T8) addresses the scrolling first.
  - Auto-copying tasks in "plan next week" (duplication risk with rollover; see T9).
- **Names used across tasks:** `ToastAction`, `showToast(message, action?)`, `getRolloverBadge`, `rolloverTasks(): Promise<string[]>`, `moveTasksToBacklog(ids)`, `formatWeekMeta`, `CloseIcon`, `MenuIcon`, `AppMenu`, `shouldCollapseDay`, `DayColumn collapsible`.
