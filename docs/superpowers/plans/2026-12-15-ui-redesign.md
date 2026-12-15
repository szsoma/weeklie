# UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the week grid, dialogs and modes with a week board on desktop, a week list on phone, and one input bar on both.

**Architecture:** Decisions live in small pure modules under `src/lib/`, tested directly with Node's test runner. Two layouts (`WeekBoard`, `WeekFlow`) render the same section data through shared pieces (`DayTasks`, `TaskRow`, `TaskDetails`). UI state that several components share (open task, backlog, input destination) lives in the Zustand store.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Tailwind 4, Zustand 5, dnd-kit, date-fns 4. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-15-ui-redesign-design.md`. Visual reference: `docs/design/ui-concepts/chosen.html`.

**Execution:** inline, in one session, by the plan's author. Function contracts and test cases are given here; component code is written straight into the source rather than duplicated in this file. Nothing is committed until the owner asks.

## Global Constraints

- No database change and no new npm dependency.
- The board shows at 1024 px and wider; below that the list shows, at most 680 px wide. Only one layout is mounted at a time.
- `color === 'red'` means important. Other stored colors are never rewritten or shown.
- Repeating tasks never appear in the unfinished group or in wrap-up.
- A task is visible in exactly one place on the screen.
- Text contrast is at least 4.5:1. Phone touch targets are at least 44 px.
- Modules imported by tests use explicit `.ts` specifiers.
- Gate after every task: `npm run lint && npx tsc -b && npm test`.

## Findings that shape the work

| Finding | Consequence |
|---|---|
| Drop detection uses full row rectangles, including rows scrolled out of view | A drop must first hit a visible day, and only then a row inside that day. Otherwise hidden Saturday rows catch drops on Sunday |
| `logEvent` writes to the database but not to state | Wrap-up would miss tasks moved in the same session; events are also added to state |
| "Today" is read once at render | The unfinished group would be wrong in an app left open overnight; a `useToday` hook updates it |
| The pointer sensor also reacts to touch | Mouse and touch get separate sensors, so scrolling on a phone never starts a drag |
| Repeat settings only resolve for the first task of a series | Later occurrences show "Never". Rows and details look the series up through its instances |

---

### Task 1: Planning logic

**Files:** Create `src/lib/capture-parse.ts`, `open-earlier.ts`, `week-sections.ts`, `wrap-up.ts`, `day-label.ts`, `important.ts` and one test file for each. Modify `src/lib/reorder.ts`.

**Produces:**

```ts
parseCapture(input: string, ctx: { todayKey: string; weekStart: Date; fallback: string | null; ignored?: ReadonlySet<string> }):
  { title: string; date: string | null; dueTime: string | null; matches: { start: number; end: number }[] }
getOpenEarlier(tasks: Task[], opts: { todayKey: string; habitTaskIds: ReadonlySet<string> | null }): Task[]
buildWeekSections(opts: { tasks; weekStart; todayKey; habitTaskIds; foldingIds }): DaySection[]
splitBacklog(tasks: Task[], foldingIds: ReadonlySet<string>): { open: Task[]; done: Task[] }
getWrapUpOpen(tasks: Task[], opts: { weekStart; todayKey; habitTaskIds }): Task[]
getNextWeekDate(taskDateKey: string, weekStart: Date, todayKey: string): string
dayLabel(dateKey: string | null, todayKey: string): string
isImportant(task): boolean
getEndOrderForDate(tasks, date): number
```

- [x] Write failing tests for these cases:
  - Input: "gym fri 7am", "tomorrow pay rent 17:00", "Lunch @12:30 with Bob", "standup at 9", "next fri", and a future week on screen.
  - Input left alone: "review PR 8", "buy sat nav", "Sunscreen", "pay 12.50", "fri 3pm" alone.
  - Ignored words stay in the title while other words still match.
  - Today on Saturday and Sunday, and weeks crossing into 2027.
  - Sections: a missed repeating task stays on its day; unknown repeating tasks leave every task on its day; a past week shows its own unfinished tasks; just-finished tasks stay in place.
  - Wrap-up: future days excluded; weekday kept; a date already passed becomes today.
- [x] Run them and see them fail on missing modules.
- [x] Implement, then run the gate.

### Task 2: Store

**Files:** Modify `src/store.ts`, `src/types.ts`, `src/lib/demo-client.ts`. Create `src/hooks/useToday.ts`. Test `tests/store-planning.test.mjs`.

**Produces:** state `habitTaskIds`, `foldingIds`, `openTaskId`, `backlogOpen`, `backlogFaded`, `captureDest`, `captureTarget`, `wrapUpOpen`; actions `loadHabitTaskIds()`, `carryTasks(ids, targetDate)`, `deleteTask(id, { silent })`, and setters.

- [x] Remove `rolloverTasks`, `copyLastWeekTasks`, `hideDone`, `todayFocusActive` and quick capture.
- [x] `carryTasks` adds one to the moved count, keeps `planned_date`, appends to the target day and records `rolled-over`.
- [x] Give the demo an unfinished task from yesterday and a new storage key.

### Task 3: Look

**Files:** Modify `src/index.css`, `index.html`, `vite.config.ts`, `AuthScreen.tsx`. Tests: font and theme.

- [x] Geist, the spec's color tokens in all four theme blocks, no grain.

### Task 4: Tasks and details

**Files:** Rewrite `TaskRow.tsx`. Create `TaskDetails.tsx`, `TaskPanel.tsx`, `DayTasks.tsx`, `OpenEarlier.tsx`. Restyle `HabitRepeatPopover.tsx`.

### Task 5: Input bar and backlog

**Files:** Create `CaptureBar.tsx`, `BacklogPopover.tsx`, `BacklogList.tsx`. Turn `TimeTokenInput.tsx` into `HighlightInput.tsx`.

### Task 6: Layouts, header, shortcuts, drag

**Files:** Create `WeekBoard.tsx`, `WeekFlow.tsx`, `src/hooks/useWeekSections.ts`, `useIsBoard.ts`, `src/lib/drop-target.ts` with a test. Rewrite `WeekHeader.tsx`, `App.tsx`, `AppMenu.tsx`, `useGlobalShortcuts.ts`.

- [x] Test `pickDropTarget` with a hidden Saturday row over Sunday, the faded backlog, a past day, and empty space.

### Task 7: Wrap up

**Files:** Create `WrapUp.tsx`. Reuses `computeWeekReviewStats` and `calculateReviewStreak`. Totals are fixed when it opens.

### Task 8: Clean up and verify

- [x] Delete replaced components, hooks, helpers and their tests.
- [x] Update Features, shortcuts help and README.
- [x] Run the gate and `npm run build`.
- [x] Drive `/demo` in a real browser at 390, 820, 1024, 1280 and 1600 px, light and dark: add, undo, drag between days, drag to and from the backlog, unfinished group, details, repeat, wrap-up, keyboard only.

## Spec coverage

Layout: 4, 5, 6. Input bar: 1, 5. Unfinished tasks: 1, 2, 4. Tasks and important: 1, 4. Backlog: 5, 6. Drag: 6. Wrap up: 1, 7. Keyboard: 6. Look: 3. Removals: 2, 8. Testing: all, 8.
