# Planning and Stats (Batch 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the feature review from 2026-12-20: tags (`#acme`), repeats typed in the bar (`every weekday`), a Plan mode that clears the backlog and leftovers in a couple of minutes, and a calm Stats screen for long-term use, built on weekly snapshots so history stays true.

**Architecture:** Same as batch 1 (`2026-12-20-faster-planning.md`): pure modules under `src/lib/` with behavioral tests, thin components with source-assertion tests, store changes tested against the demo database, browser checks in the demo. Two migrations (Tasks 1 and 5); each must be applied before the frontend that needs it is deployed.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, date-fns, Supabase (Postgres, `pg_cron`), Node test runner.

**Spec:** The feature review given in conversation on 2026-12-20 ("Long-term use: stats" and the out-of-scope list of batch 1). The table below is the spec.

## What this batch ships

| # | Feature | Why | Task |
|---|---|---|---|
| G1 | **Tags**: `#acme` anywhere in the bar; shown on the task; click one to show only its tasks; edit in task details | Group by client or area; enables stats per tag | 1 |
| G2 | **Repeats in the bar**: `standup every weekday 9:30`, `every mon wed`, `every 2 weeks`, `every month` | Setting a repeat takes 4 clicks in the details panel today | 2 |
| G3 | **Plan mode**: one task at a time from leftovers and the backlog; `1`–`7` sends it to a day, `B` keeps it in the backlog, `X` lets it go | The fastest way to start a week; wrap-up already ends with "Save and plan next week" | 3 |
| G4 | **Load less history at start**: only the events the app shows | `loadEvents` downloads every event ever on every start; that grows forever | 4 |
| G5 | **Weekly snapshots**: a `week_stats` row per user and week, frozen the day after the week ends | Weeks change after they end (unfinished tasks move on), so stats rebuilt later would undercount what was planned | 5 |
| G6 | **Stats screen**: 12-week trend, tasks that keep slipping (with actions), best days, a year of done tasks, per tag, and an archive of focuses and notes | Long-term use: patterns, not a score | 6 |
| G7 | **Hints and docs** for all of the above | Users find features through the app itself | 7 |

**Out of scope:** consistency of repeating tasks over time (needs habit instances for more than the visible week), "planned ahead vs. added during the week" (needs the user's time zone on the server), export to CSV, `@` suggestion list.

## Prerequisites

- Batch 1 Tasks 1–3 are merged (week focus, keys, `@day`/`!`/`//`). Done on branch `claude/brave-einstein-o6dw9e`.
- Batch 1 Task 4 (slash commands) adds `/plan`, `/stats` and `/tag` here; if it hasn't shipped yet, skip those steps and add them when it does.
- Batch 1 Task 6 and this plan's Task 7 both edit `FeaturesScreen.tsx`; do them in order.

## Decisions taken in this plan

- **Tags are a `text[]` column on `tasks`**, not a separate table. Weekly has one user per row and no tag settings (colors, renames), so a join table would add writes without a use. Stored lower case, without the `#`.
- **A tag starts with a letter**: `#acme`, `#q1-launch`, `#home_office`. `#1` and `#42` stay in the title ("issue #42").
- **`every …` counts only at the end of the text**, like plain day words, so "read every chapter" keeps its words. It needs a day: on a backlog task it uses today and says so in the chip.
- **Plan mode deletes without a confirm dialog**, because `X` there is the deliberate choice "let it go", and the existing delete toast offers Undo. Backspace on a row keeps its confirm (decision `7c7aed7`).
- **Snapshots hold counts only, never titles or notes.** The privacy policy promises deleted tasks are erased within 30 days; a counts-only row keeps that promise.
- **Stats are drawn as plain SVG**, no chart library (no new dependencies). Follow the `dataviz` skill when building them (read it before writing chart code).
- **The stats screen is calm**: no scores, no red, no "you failed" wording. Low weeks are shown as they are, next to the note written that week.

## Global constraints

- `rtk` prefix as in earlier plans; no new npm dependencies.
- Explicit `.ts` import specifiers in modules tests import directly.
- Demo limits apply to every new path that adds tasks.
- Every migration: idempotent (`if not exists`), added to `supabase/schema.sql`, covered by `tests/schema-replay.integration.test.mjs`, and listed under "required before deploying" in the README.
- Every task ends with the full gate green: `rtk lint`, `rtk tsc -b`, `rtk npm test`.

---

### Task 1: Tags (G1)

**Files:**
- Create: `supabase/migrations/20261221000000_task_tags.sql`, `src/lib/tags.ts`, `src/components/TagChips.tsx`
- Modify: `supabase/schema.sql`, `src/types.ts` (`Task.tags: string[]`), `src/store.ts` (`addTask` option `tags`, state `tagFilter: string | null`, `setTagFilter`), `src/lib/demo-client.ts` (`tags: []` default), `src/lib/capture-parse.ts` (`tags` in `CaptureParse`), `src/components/CaptureBar.tsx`, `src/components/TaskRow.tsx`, `src/components/TaskDetails.tsx`, `src/components/PrintWeek.tsx`, `src/hooks/useWeekSections.ts` (or the board/list components: dim tasks without the tag), `README.md`
- Test: `tests/tags.test.mjs` (create), `tests/capture-parse.test.mjs` (extend)

**Migration:**

```sql
alter table public.tasks
  add column if not exists tags text[] not null default '{}';
create index if not exists tasks_user_tags_idx on public.tasks using gin (tags);
```

**Interfaces (`tags.ts`):**
- `TAG = /(^|\s)#([a-z][\w-]{0,31})(?=\s|$)/gi`
- `normalizeTag(text: string): string | null` — lower case, strips one leading `#`, `null` unless it matches the tag rule.
- `parseTagList(text: string): string[]` — for the details field: `"#Acme, home  #acme"` → `['acme', 'home']` (unique, in order).
- `formatTags(tags: string[]): string` — `'#acme #home'`.

- [x] **Step 1: Failing tests.** Parser: `'homepage hero #Acme fri'` → title `homepage hero`, date Friday, `tags: ['acme']`; two tags; repeated tag once; `'issue #42'` keeps `#42`; `'a#b'` keeps it; tags are matches (highlighted, the × keeps them); a tag after ` // ` belongs to the note. Helpers: the three functions above, including 33-character tags refused.
- [x] **Step 2: Migration + schema + types + demo default.** Add the README line: "**Required before deploying tags:** apply `20261221000000_task_tags.sql`. Without it every new task fails to save (PostgREST rejects the unknown `tags` column)." Deploy order matters more than for earlier migrations, because `addTask` sends the column on every insert.
- [x] **Step 3: Parser and bar.** In `parseCapture`, read tags from the body the same way as `!` (blank them, add matches). `CaptureBar` passes `tags` to `addTask`; the chip shows the first tag (`#acme`, `+1` for more).
- [x] **Step 4: Show and edit.** `TagChips` renders small muted `#acme` pills after the title in `TaskRow` (one line, truncated) and in the printed week. In `TaskDetails`, a "Tags" field (`formatTags` / `parseTagList`), saved on blur like the note.
- [x] **Step 5: Filter.** Clicking a tag chip sets `tagFilter`. While set: tasks without the tag are dimmed (`opacity-40`), not hidden, so days keep their shape and drag targets stay put; a pill above the board/list says `Showing #acme ×`; `Esc` clears it (add to `useGlobalShortcuts`'s Escape chain, after open task and backlog).
- [x] **Step 6: Gate, browser check** (add `site copy #acme fri !`, click `#acme`, other tasks dim, Esc clears; edit tags in details; print preview shows them), **commit** `feat: tag tasks with #words`.

**As built (differences from the steps above):** tags on a row are plain text, not buttons, because the row's title is already a button and buttons can't nest. The filter is set from the tag buttons in task details ("Show only #acme"), with `/tag acme`, and cleared by the header pill or `Esc`. `addTask` sends `tags` only when there are some, so plain tasks keep saving on a database without the column.

---

### Task 2: Repeats in the bar (G2)

**Files:**
- Create: `src/lib/repeat-words.ts`
- Modify: `src/lib/capture-parse.ts` (`repeat: RecurrencePreset | RecurrenceRule | null` in `CaptureParse`), `src/components/CaptureBar.tsx`
- Test: `tests/repeat-words.test.mjs` (create), `tests/capture-parse.test.mjs` (extend)

**Interfaces (`repeat-words.ts`):**

```ts
/** "every weekday" → 'weekdays'; "every mon wed" → a weekly rule; null if the words are not a repeat. */
export function readRepeat(words: string, baseDate: Date): RecurrenceRule | null
export const REPEAT_AT_END: RegExp // "every …" at the end of the text
```

| Words | Rule (via `presetToRule` where one exists) |
|---|---|
| `every day`, `daily` | daily |
| `every weekday`, `weekdays` | weekdays |
| `every weekend` | weekends |
| `every week`, `weekly` | weekly on the task's weekday |
| `every other week`, `every 2 weeks` | biweekly |
| `every month`, `monthly` | monthly on the task's day of month |
| `every year`, `yearly` | yearly |
| `every mon`, `every mon wed fri`, `every tue and thu` | weekly, `byWeekdays` from the names |

- [x] **Step 1: Failing tests** for every row, plus: `read every chapter` → no repeat, title unchanged; `standup every weekday 9:30` → time 09:30 and weekdays (the existing end loop reads the time first, then the repeat); `every mon` with no other day sets the date to the next Monday (or today if Monday) so the first copy lands on a matching day; a repeat on `@backlog` falls back to today and the chip says `Today · repeats`.
- [x] **Step 2: Parser.** Add the repeat to the end-of-text loop in `parseCapture` (one more `take` alternative, run once, like the day).
- [x] **Step 3: Bar.** Show `RepeatIcon` in the chip when a repeat is read. On submit: `addTask(...)`, then `upsertHabitTemplate(task.id, rule)`. If that fails, keep the task and toast "Added, but couldn't set the repeat. Set it in the task's details." The toast for success: `Added to Monday · repeats every weekday` (use `formatRecurrenceShort`).
- [x] **Step 4: Gate, browser check in the demo** (the demo client implements the habit RPCs: `create_habit_occurrence`, `remove_habit_template_for_task`), **commit** `feat: set repeats from the input bar`.

**As built:** only `every …` phrases count; the plain words `daily`, `weekly`, `monthly` stay in the title ("team weekly" is a meeting name). `every weekday`, `every weekend` and weekday names also start on the next matching day. Pasted lines get their repeats too.

---

### Task 3: Plan mode (G3)

**Files:**
- Create: `src/lib/plan-queue.ts`, `src/components/PlanMode.tsx`
- Modify: `src/store.ts` (`planOpen`, `setPlanOpen`), `src/App.tsx` (render `PlanMode`), `src/components/WeekHeader.tsx` (a "Plan" button beside Wrap up on the board; menu item on phones), `src/components/WrapUp.tsx` ("Save and plan next week" opens Plan mode after switching weeks), `src/hooks/useGlobalShortcuts.ts` (`P`), `src/lib/shortcuts.ts`
- Test: `tests/plan-queue.test.mjs` (create), `tests/plan-mode.test.mjs` (create; source assertions)

**Interfaces (`plan-queue.ts`):**

```ts
export type PlanItem = { task: Task; source: 'earlier' | 'backlog' }

/** Leftovers first (oldest first), then the backlog in its own order. Repeating tasks are left out. */
export function buildPlanQueue(tasks: Task[], opts: { todayKey: string; habitTaskIds: ReadonlySet<string> | null }): PlanItem[]

/** Tasks per day of the week on screen, for the load row. */
export function countByDay(tasks: Task[], weekDays: string[]): Record<string, number>
```

Use `getOpenEarlier` for leftovers so Plan mode and "Still open from earlier" never disagree.

- [x] **Step 1: Failing tests** for `buildPlanQueue` (order; done and deleted tasks left out; habit tasks left out; empty when nothing to plan) and `countByDay`.
- [x] **Step 2: Dialog.** A focus-trapped dialog (reuse `useFocusTrap`), built like `WrapUp`:
  - header: `Plan Week 52` and `3 of 12`;
  - the card: title, note, tags, and "Moved 3 times" when `rolled_over_count > 1`;
  - a row of seven day buttons (`Mon 21` … `Sun 27`) with the count from `countByDay` under each; days that `canMoveTo` refuses are disabled;
  - buttons: **Backlog** (keeps it there; for a leftover, moves it there), **Skip**, **Let go** (delete, the store's Undo toast).
  - Keys: `1`–`7` day, `B` backlog, `S` or `→` skip, `X` let go, `Esc` close. Shown as hints on the buttons.
  - The queue is built once when the dialog opens (like the wrap-up totals), so items don't jump while you work.
  - End screen: "Planned 9, kept 2 in the backlog, let go of 1" and a **Done** button.
- [x] **Step 3: Entry points.** Header button "Plan" (board), menu item "Plan the week" (both), `P` key, wrap-up's "Save and plan next week", and `/plan` if slash commands exist.
- [x] **Step 4: Gate, browser check** (open with `P`, send three tasks with `2`, `5`, `B`, undo a let-go from the toast, finish; phone size: day buttons wrap into two rows and stay 44 px tall), **commit** `feat: plan the week one task at a time`.

---

### Task 4: Load less history at start (G4)

**Files:**
- Modify: `src/store.ts` (`loadEvents`), `src/lib/demo-client.ts` (support `gte` on `created_at` if missing; it has `gte`)
- Test: `tests/store-planning.test.mjs` (extend)

- [x] **Step 1: Find every reader of `events`.** Today: `computeWeekReviewStats` (wrap-up's rolled-over list, the current week only) and the optimistic event append. Confirm with `grep -rn "events" src --include=*.ts*` before changing anything.
- [x] **Step 2: Failing test:** after `loadEvents`, events older than 8 weeks are not in state.
- [x] **Step 3: Change** `loadEvents` to `.gte('created_at', <8 weeks ago ISO>)`. Stats do not read events (Task 6 uses snapshots and tasks).
- [x] **Step 4: Gate, commit** `perf: load only recent task history at start`.

**As built:** wrapping up a week more than 8 weeks old now counts only the moves the app still has loaded for it. Wrap-up is meant for the week just ended, so this was accepted.

---

### Task 5: Weekly snapshots (G5)

**Files:**
- Create: `supabase/migrations/20261221010000_week_stats.sql`
- Modify: `supabase/schema.sql`, `src/types.ts` (`WeekStats`), `src/store.ts` (`weekStats`, `loadWeekStats`), `src/lib/demo-client.ts` (table + a client-side rollup so the demo has data), `README.md`, `docs/legal/privacy-policy.md` (mention weekly counts)
- Test: `tests/week-stats.integration.test.mjs` (create, same harness as `tests/purge-deleted-tasks.integration.test.mjs`)

**Migration (outline):**

```sql
create table if not exists public.week_stats (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_id text not null,               -- 'IYYY-"W"IW', same as getWeekId
  planned integer not null,            -- tasks dated in the week, not deleted
  done integer not null,
  carried integer not null,            -- 'rolled-over' events out of the week
  done_by_weekday integer[] not null,  -- Mon..Sun, by the task's date
  created_at timestamptz not null default now(),
  primary key (user_id, week_id)
);
alter table public.week_stats enable row level security;
create policy "own week stats" on public.week_stats
  for select using (user_id = auth.uid());

create or replace function public.rollup_week_stats() returns void
language plpgsql security definer set search_path = '' as $$ ... $$;
-- For every user and every ended week (Sunday < current_date - 1, so every
-- time zone has finished it) without a row: count from public.tasks and
-- public.task_events and insert. First run backfills all weeks that have tasks.
revoke all on function public.rollup_week_stats() from public, anon, authenticated;
-- schedule daily, like purge-deleted-tasks, before it: '7 3 * * *'
```

Week boundaries come from `tasks.date` (a local date string), so no time zone is needed. `carried` comes from events, which exist as long as their task: a snapshot taken the day after the week ends still sees them; the purge only removes tasks deleted 29+ days ago.

- [x] **Step 1: Failing integration test:** seed tasks across two past weeks and the current one; run `rollup_week_stats()`; two rows with the right counts, none for the current week; running it again changes nothing; a user cannot read another user's rows; deleting the account removes the rows.
- [x] **Step 2: Migration**, schema, README "required before deploying stats" line, privacy policy sentence ("Weekly keeps weekly counts of planned and finished tasks, without titles, to show your stats"). Check the legal build (a leftover `[BLANK]` stops it).
- [x] **Step 3: Store.** `loadWeekStats()` reads the last 53 rows; called when the Stats screen opens, not at start.
- [x] **Step 4: Demo.** The demo client computes the same counts from its own tasks when `week_stats` is read, so the Stats screen works signed out.
- [x] **Step 5: Gate (including the integration test with the local database), commit** `feat: keep weekly counts for stats`.

**As built:** "planned" counts tasks dated in the week plus tasks that left it for another week or the backlog (`rolled-over` or `moved` events), because wrap-up moves leftovers on Sunday, before the snapshot runs. `src/lib/week-stats.ts` repeats the SQL for the demo; `tests/week-stats.test.mjs` and `tests/week-stats.integration.test.mjs` check both with the same tasks.

---

### Task 6: Stats screen (G6)

**Files:**
- Create: `src/lib/stats.ts` (pure), `src/components/StatsScreen.tsx`, `src/components/charts/` (`TrendBars.tsx`, `WeekdayBars.tsx`, `YearGrid.tsx`)
- Modify: `src/components/AppMenu.tsx` (menu item "Stats"), `src/App.tsx`, slash command `/stats` if available
- Test: `tests/stats.test.mjs` (create)

**Before writing chart code:** load the `dataviz` skill and follow its palette, mark and accessibility rules. Every chart has a text equivalent (a visually hidden table or a sentence).

**Interfaces (`stats.ts`):**

```ts
export function trend(weekStats: WeekStats[], reviews: WeekReview[], weeks: number, todayKey: string):
  { weekId: string; planned: number; done: number; source: 'snapshot' | 'review' | 'none' }[]
// Snapshot first; for weeks without one, the wrap-up's counts; else 'none' (drawn as a gap, not a zero).

export function slipping(tasks: Task[], limit: number): Task[]
// Open, not deleted, rolled_over_count >= 2, most moved first.

export function doneByWeekday(tasks: Task[], fromKey: string, toKey: string): number[] // Mon..Sun
export function doneByDay(tasks: Task[], year: number): Map<string, number>
export function doneByTag(tasks: Task[], fromKey: string, toKey: string): { tag: string; done: number }[]
export function notesArchive(reviews: WeekReview[]): { weekId: string; focus: string | null; reflection: string; done: number; planned: number }[]
```

`doneByWeekday`, `doneByDay` and `doneByTag` read the tasks already in the store (`loadTasks` loads every task that isn't deleted), so they need no new queries.

**Layout (top to bottom):**
1. **Last 12 weeks**: bars of done over planned; one sentence above: "You finished 74% of what you planned over 12 weeks." Gaps for weeks with no data.
2. **Keeps slipping**: up to 5 tasks with "Moved 4 times" and three buttons: **Plan it** (opens Plan mode with only this task), **Backlog**, **Let go**. Empty state: "Nothing keeps slipping. Nice."
3. **Best days**: seven small bars, the top day named in a sentence.
4. **This year**: a GitHub-style grid of done tasks per day, quiet single-hue scale.
5. **Per tag** (only when tags exist): done in the last 4 weeks per tag.
6. **Focus and notes**: newest first, each week's focus, `done of planned`, and the wrap-up note. Collapsed after 6 weeks with "Show all".

- [x] **Step 1: Failing tests** for every function: gaps vs. zeros in `trend`, review fallback, `slipping` order and filters, weekday mapping (Sunday is index 6), year boundaries, tags counted once per task, archive order.
- [x] **Step 2: Screen** as a full-height sheet like Features (`max-h-[85dvh] overflow-y-auto`), opened from the menu. Loads `weekStats` on open with a quiet loading state.
- [x] **Step 3: Gate, browser check** at 1280×800 and 390×844 in light and dark (use the demo's seeded history; add a few weeks of sample data to the demo seed if the screen looks empty), **commit** `feat: a calm stats screen`.

**As built:**
- `stats.ts` also has `finishedShare`, `yearGrid` (levels 0–4), `weekStartOfId` and `niceMax`. `notesArchive` takes the current week id so a focus set for next week stays out of the archive; done/planned are only shown for weeks whose wrap-up was finished.
- The trend covers the 12 weeks before this one. "Planned" is a pale column of the accent, "done" sits inside it from the same baseline; a week with no record is a short gray dash, not a zero bar.
- "Plan it" shows only for tasks Plan mode can ask about (backlog or still open from earlier); it closes Stats first. "Backlog" shows only for tasks with a day.
- With fewer than 3 weeks on record only Keeps slipping and Focus and notes show, with a short note.
- The demo now seeds ten finished weeks (done tasks only, ids `sample-history-…`), three carries of "Renew passport", and three finished wrap-ups.
- Opened from the menu ("Stats") and `/stats` (alias `/history`); store state `statsOpen`.

---

### Task 7: Hints and docs (G7)

**Files:** `src/components/FeaturesScreen.tsx`, `src/components/AboutScreen.tsx`, `src/lib/shortcuts.ts`, `src/lib/demo-client.ts`, `README.md`, `tests/planner-ui.test.mjs`

- [x] **Step 1: Features.**
  - Adding tasks → **Tags**: "Add #words to group tasks: “homepage hero #acme”. Click a tag to see only its tasks."
  - Adding tasks → **Repeats as you type**: "End a task with “every weekday”, “every mon wed” or “every month” to repeat it."
  - Planning the week → **Plan mode**: "Go through leftovers and the backlog one task at a time. Press 1 to 7 for a day, B for the backlog, X to let it go. Open it with P, or from wrap-up."
  - New group **Looking back** → **Stats**: "Your last 12 weeks, the tasks that keep slipping, your best days, a year of finished tasks, and every focus and note you wrote. Counts only, kept per week."
- [x] **Step 2: About**: add "…and look back on how your weeks went." to the first paragraph.
- [x] **Step 3: Shortcuts**: `['Plan the week', 'P']`.
- [x] **Step 4: Hints in the app:** tooltip on the Plan button (`Plan the week (P)`); one demo sample task tagged `#demo` with a note about tags; the demo's "Plan the weekend" sample becomes "Plan the weekend every sat" so the repeat shows; an empty-state line in Stats for new users ("Stats fill in as your weeks end. Wrap up on Sunday to add your notes.").
- [x] **Step 5: README**: features, the two migrations, and the deploy order.
- [x] **Step 6: Gate, browser check, commit** `docs: describe tags, repeats, plan mode and stats`.

**As built:** the demo's "Plan the weekend" keeps its title and gets a note with the “every sat” example instead, because a title that says "every sat" without repeating would mislead. "Team lunch" carries the `#demo` tag and a note about tags. Steps 3 and the Plan tooltip were already done in Task 3. The README gives the deploy order: tags migration, stats migration, then the frontend.

---

## Risks to watch

- **Deploy order for tags (Task 1).** Deploying the frontend before the migration breaks adding tasks for everyone. Apply the migration first; it is harmless to the current frontend.
- **Snapshot cron on Supabase Free (Task 5).** I recall `pg_cron` being available on Free, but confirm it in the dashboard. The purge migration already handles a missing extension; do the same and fall back to computing on read if the job never ran.
- **Stats on a new account (Task 6).** With fewer than 3 weeks of data, trends are noise. Show the screen with only the archive and "Keeps slipping" until 3 weeks exist.
- **Plan mode and repeating tasks (Task 3).** Leaving repeats out of the queue matches "Missed repeating tasks stay on their own day". If users ask for them, add them as a separate, skippable section, not mixed in.
- **Tag filter vs. drag (Task 1).** Dimmed tasks are still draggable on purpose; check that a dimmed task dropped elsewhere does not lose the filter.
