# Faster Planning (Batch 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make planning a week and adding tasks faster, without new database columns: a focus for each week, keys for weeks and days, richer words in the input bar (`@fri`, `!`, `//`), slash commands in the bar, and pasting a list as many tasks. Then tell users about it in Features, About and the README.

**Architecture:** As before: decisions live in small pure modules under `src/lib/`, tested behaviorally with Node's test runner; components stay thin wiring and get source-assertion tests (`readFileSync` + `assert.match`) plus a browser check in the demo. Store changes are tested against the demo database, like `tests/store-planning.test.mjs`.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, date-fns, Node test runner (`node --test`).

**Spec:** No separate spec. The table below is the spec; it comes from the feature review given in conversation on 2026-12-20.

## What this batch ships

| # | Feature | Why | Task |
|---|---|---|---|
| F1 | **Week focus**: one line, "what matters most this week", asked at the end of wrap-up for next week, shown in the header, editable there | `week_reviews.intention` exists in the schema and the types, but nothing writes it since `saveIntention` was removed in `c480fb2` | 1 |
| F2 | **Week and day keys**: `,` / `.` previous/next week, `1`–`7` move the focused task to Mon–Sun (or jump to that day), `I` important, `W` wrap up, `Cmd/Ctrl+Z` undo | There is no key to change weeks today; moving a task three days takes three `Shift+→` | 2 |
| F3 | **More words in the bar**: `@fri` / `@tomorrow` / `@backlog` anywhere, a lone `!` for important, ` // ` starts the note | Plain day words only count at the ends of the text; important and note need the details panel | 3 |
| F4 | **Slash commands**: `/` at the start of the bar opens a command list (`/next week`, `/backlog`, `/wrap up`, `/print`, `/focus …`, …) | One place for everything; the bar is already where the hands are | 4 |
| F5 | **Paste a list**: several lines pasted into an empty bar become one task each, every line read like typed text | Planning from notes, emails or a Notion list | 5 |
| F6 | **Tell users**: Features, About, shortcuts list, README | The screens are the only manual | 6 |

**Out of scope (later batches):** `#tags` and `every …` repeats (need a column and the habit RPCs), Plan mode, Stats, `@` suggestion list (Task 4's menu can be reused for it), passing text to `/find`.

## Decisions taken in this plan

- **`,` and `.` for weeks, not `[` and `]`.** On German, Hungarian and other layouts `[` needs AltGr, which arrives as `Ctrl+Alt` (Windows) or `Alt` (Mac). `useGlobalShortcuts` returns early on those modifiers, so `[` would never work there. `,` and `.` are unmodified on all common Latin layouts. Do not use `Shift+,` (`<`): on a Hungarian layout `Shift+,` is `?`, which opens the shortcuts help.
- **`!` counts only as a word of its own** (`invoice client !`, `! invoice client`). `Ship it!` keeps its `!`. The × button can keep it as text like any other match.
- **` // ` needs a space before it.** `https://example.com` stays a title.
- **A leading `/` is always a command.** To add a task that starts with `/`, type a space first. Enter with no matching command does nothing and shows "No command called …" under the bar, so a typo never becomes a task.
- **A pasted list is only split when the bar is empty.** Pasting into existing text behaves as the browser does (the input drops line breaks).
- **Nothing advertised before it ships.** Feature copy is added in Task 6, after Tasks 1–5 pass. The current-state copy update (2026-12-20, before this plan) is already in `FeaturesScreen.tsx` and `AboutScreen.tsx`.

## Global constraints

- Prefix shell commands with `rtk` as in the earlier plans (`rtk npm test`, `rtk tsc -b`, `rtk lint`); drop the prefix where `rtk` is not installed.
- No new npm dependencies. No database migrations.
- Modules that tests import directly use explicit `.ts` import specifiers (`'../dates.ts'`).
- English words only in the parser, as today (README: "The input bar understands English day and time words only").
- Keep the decision from `7c7aed7`: Backspace still asks `window.confirm` before deleting.
- Demo limits apply to every new path that adds tasks (paste included): call `demoLimitMessage` before each add.
- Visual language and tokens from `src/index.css` only; floating panels reuse the `floating` class like the day picker in `CaptureBar.tsx`.
- Every task ends with the full gate green: `rtk lint`, `rtk tsc -b`, `rtk npm test`.

---

### Task 0: Baseline

**Files:** none.

- [x] **Step 1:** On branch `claude/brave-einstein-o6dw9e`, run `npm ci`, then `rtk lint && rtk tsc -b && rtk npm test`. Record the pass count; every later task must keep `fail 0`.

---

### Task 1: Week focus (F1)

**Files:**
- Modify: `src/store.ts` (`Actions`, new `saveIntention`)
- Modify: `src/components/WeekHeader.tsx` (show and edit the focus)
- Modify: `src/components/WrapUp.tsx` (ask for next week's focus)
- Modify: `src/components/PrintWeek.tsx` (print the focus under the week label, if any)
- Test: `tests/week-focus.test.mjs` (create; store part runs against the demo database like `tests/store-planning.test.mjs`)

**Interfaces:**
- Produces: `saveIntention: (weekStart: Date, intention: string) => Promise<boolean>` in the store. Trims; an empty string saves `null`.
- Produces: `getWeekFocus(reviews: WeekReview[], weekStart: Date): string | null` in `src/lib/week-focus.ts`.
- Uses: `persistReviewChange` (already in `store.ts`), `getWeekId`, `nextWeek`.

- [x] **Step 1: Write failing tests**

`tests/week-focus.test.mjs`, store part (copy the Vite/`localStorage` setup from `tests/store-planning.test.mjs`):

```js
test('saving a focus creates a row that does not count as reviewed', async () => {
  const week = getWeekStart(new Date())
  assert.equal(await state().saveIntention(week, '  Ship the homepage  '), true)
  const row = state().reviews.find((r) => r.week_id === getWeekId(week))
  assert.equal(row.intention, 'Ship the homepage')
  assert.equal(row.reviewed_at, null)
})

test('saving a focus keeps an existing review intact', async () => {
  const week = getWeekStart(new Date())
  await state().saveReview({ ...reviewFor(week), reflection: 'Good week', reviewed_at: new Date().toISOString() })
  await state().saveIntention(week, 'Rest')
  const row = state().reviews.find((r) => r.week_id === getWeekId(week))
  assert.equal(row.reflection, 'Good week')
  assert.ok(row.reviewed_at)
  assert.equal(row.intention, 'Rest')
})

test('an empty focus clears it', async () => {
  const week = getWeekStart(new Date())
  await state().saveIntention(week, 'Something')
  await state().saveIntention(week, '   ')
  assert.equal(state().reviews.find((r) => r.week_id === getWeekId(week)).intention, null)
})
```

`reviewFor(week)` builds a full `WeekReview` with zero counts (see the shape in `src/types.ts`).

Pure part: `getWeekFocus` returns the row's trimmed `intention` for that week and `null` when there is no row or the text is blank.

UI part (source assertions): `WeekHeader.tsx` calls `getWeekFocus` and `saveIntention`; `WrapUp.tsx` calls `saveIntention(nextWeek(weekStart)`.

- [x] **Step 2: Run, see them fail.** `rtk node --test tests/week-focus.test.mjs`

- [x] **Step 3: Store.** Recover the old action as a starting point: `git show c480fb2^:src/store.ts | grep -n "saveIntention" -A45`. Adapt it to the current types: on an existing row, update only `intention` and `updated_at`; otherwise insert a zero-count row with `reviewed_at: null`. Optimistic update of `reviews`, revert on failure, return `true`/`false`. The streak is safe: `isCompletedReview` already ignores rows without `reviewed_at` (see `20261207000000_review_completion_marker.sql`).

- [x] **Step 4: Header.** Under the week title (both board and phone), one muted 14 px line:
  - with a focus: the text as a button; clicking turns it into an input (Enter saves, Esc cancels, blur saves). Failed save → `showToast("Couldn't save the focus. Try again.")` and keep the input open.
  - without a focus, for this week or a later one: an "Add a focus" text button that opens the same input.
  - without a focus, for a past week: nothing.
  - Keep the header height stable on phones: the line truncates to one line (`truncate`), full text in `title`.

- [x] **Step 5: Wrap-up.** Add, above "Anything to remember?", a single-line field labelled **"What matters most next week?"**, prefilled with next week's focus. On either Save button: save the review first (unchanged), then, only if the text changed, `saveIntention(nextWeek(weekStart), text)`. Any failure shows the existing error line and keeps the dialog open.

- [x] **Step 6: Print.** In `PrintWeek.tsx`, print the focus after the week label when there is one.

- [x] **Step 7: Gate, browser check in the demo** (set a focus in wrap-up → "Save and plan next week" → header of next week shows it; edit it in the header; reload, it stays), **commit** `feat: add a focus for each week`.

---

### Task 2: Week and day keys (F2)

**Files:**
- Create: `src/lib/week-keys.ts`
- Modify: `src/hooks/useGlobalShortcuts.ts`, `src/components/TaskRow.tsx`, `src/store.ts` (`moveFocusedTaskTo`), `src/lib/shortcuts.ts`
- Test: `tests/week-keys.test.mjs` (create), `tests/keyboard-navigation.test.mjs` (extend the key list)

**Interfaces:**
- Produces in `week-keys.ts`:
  - `weekdayForDigit(key: string): number | null` — `'1'`→0 (Monday) … `'7'`→6, anything else `null`.
  - `dateForDigit(key: string, weekStart: Date): string | null` — the date key of that day in the shown week.
  - `canMoveTo(targetDate: string, weekDays: string[], todayKey: string): boolean` — the same rule `moveFocusedTask` uses today (no past day of the current week). Extract it from `moveFocusedTask` and use it in both places.
- Produces in the store: `moveFocusedTaskTo: (date: string) => Promise<void>`, same body as `moveFocusedTask` but with a target date. Make `moveFocusedTask` call it.

- [x] **Step 1: Failing pure tests** for the three helpers, including: `'0'`, `'8'`, `'a'` → `null`; a digit maps into a future week shown on screen; moving to yesterday in the current week is refused, moving to yesterday's weekday in next week is allowed.

- [x] **Step 2: Global keys** in `useGlobalShortcuts` (after the editable-target check, so typing is never affected):

  | Key | Action |
  |---|---|
  | `,` | `setCurrentWeekStart(prevWeek(currentWeekStart))` |
  | `.` | `setCurrentWeekStart(nextWeek(currentWeekStart))` |
  | `1`–`7` | `focusColumn(dateForDigit(key, currentWeekStart))` |
  | `w` | `setWrapUpOpen(true)` |

  `Cmd/Ctrl+Z` goes **before** the "leave browser shortcuts alone" return and **after** the editable-target check (native undo inside inputs must keep working): if `toast?.action?.label === 'Undo'`, run it, `dismissToast()`, `preventDefault()`. Otherwise do nothing.

- [x] **Step 3: Row keys** in `TaskRow.handleKeyDown` (the row stops propagation, so the global `1`–`7` only runs when no row has focus):
  - `1`–`7`: if `canMoveTo`, `moveFocusedTaskTo(date)` then `focusTaskRow(task.id)`; otherwise `showToast('Pick today or a later day')`.
  - `i`: `updateTask(task.id, { color: isImportant(task) ? null : IMPORTANT_COLOR })`.
  - Ignore all of these when `metaKey`, `ctrlKey` or `altKey` is held.

- [x] **Step 4: Shortcuts list.** Add to `SHORTCUTS` (the dialog and Features read it):

  ```ts
  ['Previous or next week', ', or .'],
  ['Go to a day', '1 to 7'],
  ['Move a task to a day', '1 to 7 on a task'],
  ['Mark important', 'I'],
  ['Wrap up the week', 'W'],
  ['Undo', 'Cmd/Ctrl + Z'],
  ```

  Extend the key list in `tests/keyboard-navigation.test.mjs` ("every shortcut in the help exists in the hook") with `','`, `'.'`, `'w'`.

- [x] **Step 5: Hints.** Buttons with a key say so in their tooltip (Previous/Next week, This week, Wrap up, Important), and the demo's "Drag a task to another day" sample gets a note about `1`–`7` and `?`.

- [x] **Step 6: Gate, browser check** (US layout in Playwright: `.` twice moves two weeks; focus a task, press `5`, it lands on Friday and keeps focus; `Cmd+Z` right after adding a task removes it), **commit** `feat: keys for weeks, days and important`.

---

### Task 3: More words in the bar (F3)

**Files:**
- Modify: `src/lib/capture-parse.ts`, `src/lib/due-time-token.ts`, `src/components/CaptureBar.tsx`
- Test: `tests/capture-parse.test.mjs`, `tests/due-time-token.test.mjs` (extend)

**Interfaces:**
- `CaptureParse` gains `important: boolean` and `note: string | null`. `matches` also covers the `!`, the `@day` tokens and the ` // …` part, so they are highlighted and the × button can keep them.
- `due-time-token.ts` exports `AT_DAY_WORDS` (`today`, `tomorrow`, `tmrw`, `tmr`, the weekday names and short forms, `next-week`, `backlog`, `later`, `someday`), and `findPendingDueTimeToken` also accepts prefixes of those words (`@fr` is highlighted while typing).

- [x] **Step 1: Failing tests** in `tests/capture-parse.test.mjs` (same `TODAY = '2026-12-15'` setup):

```js
test('@ days work anywhere', () => {
  assert.deepEqual(read('call @fri Anna'), ['call Anna', '2026-12-18', null])
  assert.deepEqual(read('budget @next-week'), ['budget', '2026-12-21', null])
  assert.deepEqual(read('renew passport @later'), ['renew passport', null, null])
  assert.deepEqual(read('Lunch @tomorrow @12:30'), ['Lunch', '2026-12-16', '12:30'])
})

test('an @ day beats a plain day word', () => {
  assert.deepEqual(read('gym @sat fri'), ['gym fri', '2026-12-19', null])
})

test('a lone ! marks important; an attached ! stays', () => {
  assert.equal(parse('invoice client !').important, true)
  assert.equal(parse('! invoice client fri').important, true)
  assert.equal(parse('invoice client !').title, 'invoice client')
  assert.equal(parse('Ship it!').important, false)
  assert.equal(parse('Ship it!').title, 'Ship it!')
})

test('" // " starts the note; days before it still count', () => {
  const p = parse('call Anna fri // ask about the invoice')
  assert.deepEqual([p.title, p.date, p.note], ['call Anna', '2026-12-18', 'ask about the invoice'])
  assert.equal(parse('read https://example.com').note, null)
  assert.equal(parse('call Anna //').note, null)
})

test('kept words stay in the title', () => {
  assert.equal(parse('call @fri', { ignored: new Set(['@fri']) }).title, 'call @fri')
  assert.equal(parse('wow !', { ignored: new Set(['!']) }).important, false)
})

test('nothing but tokens is still a title', () => {
  assert.equal(parse('@fri !').title, '@fri !')
})
```

- [x] **Step 2: Parser.** Order inside `parseCapture`:
  1. Split off the note: the first ` // ` (or ` //` at the end) ends the task text; the rest, trimmed, is `note` (`null` if empty). Add its range (from the space before `//` to the end) to `matches`. Parse only the part before it from here on.
  2. Find `@day` tokens with the same "starts a word, ends at a space or the end" rule as `findDueTimeTokens`. The last one sets `date` through `readDay` (turn `next-week` into `next week` first) and sets `dayFound = true`, so plain day words at the ends are no longer read. Blank them out like the `@` times.
  3. Find lone `!` words (`(^|\s)!(?=\s|$)`), set `important`, blank them out.
  4. Then the existing loop for plain words at the ends.
  Keep the "only tokens → plain title" fallback.

- [x] **Step 3: Bar.** `CaptureBar.submit` passes `{ due_time, color: parsed.important ? IMPORTANT_COLOR : null, note: parsed.note }` to `addTask` (`AddTaskOptions` already has `color` and `note`). The day chip gets a small `!` before the day when `important`, and a note icon when `note` is set, so the user sees what will be saved. Update the confirmation toast: `Added to Friday, 15:00 · important`.

- [x] **Step 4: Gate, browser check, commit** `feat: read @days, ! and notes in the input bar`.

---

### Task 4: Slash commands (F4)

**Files:**
- Create: `src/lib/slash-commands.ts` (pure), `src/lib/run-slash-command.ts` (side effects), `src/lib/print.ts` (move `printWeek` out of `AppMenu.tsx` so both can use it), `src/components/SlashMenu.tsx`
- Modify: `src/components/CaptureBar.tsx`, `src/components/AppMenu.tsx`
- Test: `tests/slash-commands.test.mjs` (create)

**Interfaces (`slash-commands.ts`):**

```ts
export type SlashCommandId =
  | 'this-week' | 'next-week' | 'last-week' | 'backlog'
  | 'wrap-up' | 'print' | 'focus' | 'shortcuts'

export type SlashCommand = {
  id: SlashCommandId
  name: string        // what is shown and completed: "next week"
  aliases: string[]   // "next", "nw"
  hint: string        // one short line shown in the menu
  takesText?: boolean // "focus": the words after the name are its text
}

export const SLASH_COMMANDS: SlashCommand[]

/** null unless the text starts with "/". "/focus Ship it" → { query: 'focus ship it', raw: 'focus Ship it' }. */
export function readSlash(input: string): { query: string; raw: string } | null

/** Commands whose name or an alias starts with the query, best first. For a
 * takesText command, also matches when the query starts with its name + space;
 * then `text` holds the rest with its original case. */
export function matchSlash(input: string): { command: SlashCommand; text: string }[]
```

Commands and what they run (`run-slash-command.ts` takes `{ board }` for layout):

| Command | Aliases | Runs |
|---|---|---|
| `/this week` | `today` | `goToToday()` |
| `/next week` | `next` | `setCurrentWeekStart(nextWeek(...))` |
| `/last week` | `prev`, `previous` | `setCurrentWeekStart(prevWeek(...))` |
| `/backlog` | `later` | board: `setBacklogOpen(true)` + `focusColumn('backlog')`; phone: `focusColumn('backlog')` |
| `/wrap up` | `wrap`, `review` | `setWrapUpOpen(true)` |
| `/print` | | `printWeek()` (keeps the demo refusal) |
| `/focus <text>` | | `saveIntention(currentWeekStart, text)`, toast "Focus saved" |
| `/shortcuts` | `keys`, `help` | `openKeyboardHelp()` |

- [x] **Step 1: Failing pure tests:** `readSlash('call Bob')` is `null`; `readSlash(' /x')` is `null` (leading space escapes); `matchSlash('/')` lists all in table order; `matchSlash('/ne')[0].command.id === 'next-week'`; `matchSlash('/prev')[0].command.id === 'last-week'`; `matchSlash('/focus Ship the site')[0]` has `text === 'Ship the site'`; `matchSlash('/zzz')` is empty; case is ignored (`/NEXT`).

- [x] **Step 2: Menu component.** `SlashMenu` renders above the bar in the same `floating` panel as the day picker: a `role="listbox"` with one `role="option"` per match (name in bold, hint muted). Props: `matches`, `activeIndex`, `onPick(index)`. With no matches it shows one muted line: `No command called “/zzz”. Start with a space to add it as a task.`

- [x] **Step 3: Wire the bar.** When `readSlash(text)` is not null:
  - skip `parseCapture` highlighting; color the whole command text with `text-accent`;
  - hide the day chip;
  - the input gets `role="combobox"`, `aria-expanded`, `aria-controls` (listbox id) and `aria-activedescendant`;
  - `↑`/`↓` move `activeIndex`; `Tab` completes the active command's name (adds a trailing space for `focus`); `Enter` runs the active command and clears the bar; `Esc` clears the text (a second `Esc` blurs, as now);
  - a `/focus` with no text completes instead of running.

- [x] **Step 4: Gate, browser check** (`/n` Enter → next week; `/focus Ship it` → header shows it; `/zzz` Enter adds nothing; ` /etc` adds a task "/etc"), **commit** `feat: slash commands in the input bar`.

---

### Task 5: Paste a list (F5)

**Files:**
- Create: `src/lib/paste-lines.ts`
- Modify: `src/components/CaptureBar.tsx`
- Test: `tests/paste-lines.test.mjs` (create), plus a store-level check in `tests/store-planning.test.mjs` style if `addTasks` is added

**Interfaces:**

```ts
export const MAX_PASTED_TASKS = 50

/** The task lines in pasted text, or null when it is not a list (fewer than two lines). */
export function readPastedLines(text: string): string[] | null
```

Strips per line: leading `- `, `* `, `• `, `– `, `1. ` / `1) `, checkbox markers `[ ] `, `[x] `, `- [ ] `, `☐ `; trims; drops empty lines. Returns at most `MAX_PASTED_TASKS` lines.

- [ ] **Step 1: Failing tests:** one line → `null`; `"a\n\nb"` → `['a','b']`; Windows line endings; each marker above stripped; `"- [ ] gym fri"` → `['gym fri']`; 60 lines → 50; a line that is only `-` is dropped.

- [ ] **Step 2: Wire `onPaste`** on the bar's input: only when `text.trim() === ''` and `readPastedLines(clipboardData.getData('text'))` returns lines:
  - `preventDefault()`;
  - for each line, in order: `parseCapture(line, sameContext)`; date is `picked` when the user chose a day, else the line's date; in the demo, stop at the first `demoLimitMessage` refusal and show it with the Sign in action;
  - `await addTask(title, date, { due_time, color, note, silent: true })` one after another (keeps the order); play `playChime('add')` once at the end;
  - toast: `Added 6 tasks` (or `Added 4 of 6 tasks` when the demo stopped it), action **Undo** deletes all added ids with `{ silent: true }`;
  - if more lines were pasted than `MAX_PASTED_TASKS`, say so: `Added the first 50 tasks`.

- [ ] **Step 3: Gate, browser check** (paste three lines `gym fri 7am`, `- pay rent tomorrow`, `[ ] call Anna !` → three tasks on the right days, one important; Undo removes all three), **commit** `feat: paste a list to add many tasks`.

---

### Task 6: Tell users (F6)

**Files:**
- Modify: `src/components/FeaturesScreen.tsx`, `src/components/AboutScreen.tsx`, `README.md`
- Test: `tests/planner-ui.test.mjs` (add one assertion per new copy block, e.g. `assert.match(features, /Slash commands/)`)

Only after Tasks 1–5 are merged on the branch.

- [ ] **Step 1: Features, "Adding tasks" group.** Replace the first item's description and add three items:

  - **Type it as you would say it** — "The bar at the bottom reads days and times as you type: “gym fri 7am”, “tomorrow pay rent”, “renew passport later”. Plain words count at the start or end; @fri, @tomorrow and @12:30 work anywhere."
  - **Important and notes** — "A lone ! marks a task important: “invoice client !”. Anything after // becomes its note: “call Anna fri // ask about the invoice”."
  - **Paste a list** — "Paste several lines into the empty bar to add one task per line. Bullets and checkboxes are removed, and each line is read for its own day and time."
  - **Slash commands** — "Type / at the start of the bar for commands: /next week, /backlog, /wrap up, /print, /focus and more. Start with a space to add a task that begins with /."

- [ ] **Step 2: Features, "Planning the week" group.** Add:

  - **A focus for the week** — "One line for what matters most. Wrap up asks for next week's; change it any time under the week's title."

- [ ] **Step 3: Features, "Ending the week".** Wrap up description: "See how much you finished, send what is left to next week or the backlog, write a short note and choose next week's focus. Then plan the next week. Wrap up every week to keep your streak going."

- [ ] **Step 4: About.** Change the first paragraph to: "Weekly is a calm planner for one week at a time. Type a task in plain words, give the week one focus, drag tasks to the days that suit, decide what happens to anything unfinished, and wrap up the week when it ends." Keep the second paragraph.

- [ ] **Step 5: README.** Under **Adding tasks**, document `@day`, `!`, `//`, slash commands and paste, matching the wording above. Under **Ending the week**, mention the focus. Replace the **Keyboard** line with the full list from `SHORTCUTS`.

- [ ] **Step 6: Gate, browser check** (open Menu → Features and Menu → Keyboard shortcuts on 1280×800 and 390×844; nothing cut off; the new shortcuts appear in both), **commit** `docs: describe faster planning in Features, About and README`.

---

## Risks to watch

- **Header height on phones (Task 1).** One more line under "This week" pushes the list down ~20 px. If it feels crowded, show the focus only on the board and as the first line of the phone list instead.
- **`!` false positives (Task 3).** "Wow ! that was fast" loses its `!`. Rare, highlighted before saving, and undone by ×. Accepted.
- **Keyboard layouts (Task 2).** Checked by reasoning about layouts, not on real hardware. Before merging, try `,` `.` `1`–`7` on a Hungarian or German layout if one is available.
- **Paste on iOS (Task 5).** Safari can deliver pasted rich text as one line. If `clipboardData.getData('text')` has no line breaks there, the paste falls back to normal behavior. Nothing breaks, but the feature won't work on iPhone. Check it on a device.
