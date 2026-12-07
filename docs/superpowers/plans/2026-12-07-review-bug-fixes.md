# Review Bug Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the bugs found in the 2026-12-07 app review: duplicated rollover tasks, the off-by-a-week habit scheduler, broken review numbers and buttons, a schema that cannot be replayed, rollbacks that erase unrelated edits, and several smaller UI bugs.

**Architecture:** Every fix puts its decision logic in a small pure module under `src/lib/` (or `src/rollover.ts`), tested behaviorally with Node's test runner. `src/store.ts` and the React components then become thin wiring around those modules. Database fixes ship as new migrations plus a corrected `supabase/schema.sql`, verified by replaying the schema on a throwaway local Postgres database.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Zustand 5, date-fns 4, Supabase (Postgres 17), Node 26 test runner (`node --test`, `mock.timers`).

**Spec:** There is no separate spec. The "Findings" table below is the spec; each row names the task that fixes it.

## Findings this plan fixes

| # | Bug | Evidence | Task |
|---|-----|----------|------|
| F1 | Rollover moves yesterday's undone recurring/habit task onto today, while generation has already created today's copy, so the item is duplicated and grows by one per ignored day | Reproduced with the real `getRecurringSeedsForWeek` + `findOverdueTasks`: two tasks today. The habit path has the same shape (read from code, not run) | 1 |
| F2 | Weekly habit scheduler fires at Monday 00:00 but generates the *following* week; `setInterval(7 days)` also drifts an hour across DST | Reproduced: firing on Mon 2026-12-07 generated week 2026-12-14 | 2 |
| F3 | `schema.sql` (and migration `20260709000000`) uses `ADD CONSTRAINT IF NOT EXISTS`, which Postgres rejects | Reproduced on Postgres 17: `syntax error at or near "not"` at `schema.sql:130`, the only error in a full replay | 3 |
| F4 | `habit_instances_set_updated_at` trigger fails every UPDATE because the table has no `updated_at` column | Reproduced: `record "new" has no field "updated_at"` | 3 |
| F5 | Review "Next wk" moves the task to the Monday of the week being reviewed | Read from `ReviewScreen.tsx:180`: uses `weekStartKey` | 4 |
| F6 | Review "Completed" counts reopened tasks and tasks outside the week (can show "5 of 3"); events are bucketed by UTC date, so early Monday activity lands in the previous week | Read from `ReviewScreen.tsx:45-58` | 4 |
| F7 | Review closes before its save finishes; a failed save is silent | Read from `ReviewScreen.tsx:84-86` | 4 |
| F8 | Review streak and 4-week trend count rows created only by setting a week intention | Read from `store.ts` `saveIntention` + `ReviewScreen.tsx:64` | 5 |
| F9 | A failed `updateTask` / `deleteTask` / `upsertDayCheckin` restores a whole-list snapshot, erasing other edits made while it was in flight | Read from `store.ts:331-339, 364-376` | 6 |
| F10 | `toggleDone`, `moveTask` and `rolloverTasks` log events (and spawn the next recurrence) even when the update failed | Read from `store.ts` | 6 |
| F11 | "Copy last week" copies everything again on a second click | Read from `store.ts:396-420` | 7 |
| F12 | "Show done (N)" counts done tasks from all of history, not the visible week + backlog | Read from `WeekHeader.tsx:175` | 7 |
| F13 | Clearing a task title deletes the task with no confirmation (Backspace asks; this path does not) | Read from `TaskRow.tsx:162-170` | 8 |
| F14 | Escape may still save a title/note edit, because the input's `onBlur` save can run after the cancel; Enter can save twice | Not reproduced — depends on browser blur-on-unmount ordering. Fix makes the cancel deterministic either way | 8 |

## Global Constraints

These apply to **every** task.

1. **Relative imports in any module reachable from a test MUST use an explicit `.ts` extension** (e.g. `from '../dates.ts'`). Node's ESM resolver rejects extensionless relative imports with `ERR_MODULE_NOT_FOUND`. `tsc -b` and `vite build` already accept `.ts` extensions in this repo. React components may keep their existing extensionless imports.
2. **Never import `src/store.ts`, `src/lib/supabase.ts`, or any `.tsx` component from a test.** `supabase.ts` throws at load without env vars, and Node cannot load JSX. Store and component changes are checked by `tsc`, `eslint`, and the manual browser checks in Task 9.
3. **Tests that depend on local time set `process.env.TZ = 'Europe/Budapest'` at the top of the file.** `node --test` runs each file in its own process, so this does not leak.
4. **Shell commands are prefixed with `rtk`** (project CLAUDE.md), e.g. `rtk git commit`, `rtk npm test`.
5. **Run one test file with** `node --test tests/<file>.test.mjs`. **Run everything with** `rtk npm run test:all` (eslint + `tsc -b` + all tests). Baseline before Task 1: lint clean, tsc clean, 90 tests, 89 pass, 1 skipped.
6. **Postgres integration tests are opt-in** with `WEEKLIE_PG_TEST=1` and need a running local server reachable by `createdb`/`psql` with no arguments. If none is running, start a throwaway one:
   ```bash
   export PGDATA=/tmp/weeklie-pg PGHOST=/tmp PGPORT=54329 PGUSER=postgres
   initdb -A trust -U postgres >/dev/null && pg_ctl -o "-k /tmp -c listen_addresses=''" -l /tmp/weeklie-pg.log start
   ```
   Stop it afterwards with `pg_ctl stop`.
7. **Commit after every task.** Do not batch tasks into one commit.
8. **Do not apply migrations to the hosted Supabase project** without the user's explicit go-ahead (Task 9). Migrations must be applied **before** the frontend from Task 5 is deployed.

---

### Task 1: Rollover skips recurring and habit tasks (F1)

An undone past occurrence of a recurring task or habit is a *missed occurrence*. It stays on its own date; the app already generates today's occurrence. Only one-off tasks roll forward.

**Files:**
- Modify: `src/rollover.ts` (whole file)
- Modify: `src/lib/recurrence.ts:1` (import extension only)
- Modify: `src/store.ts` — `rolloverTasks` action (around line 443)
- Test: `tests/rollover.test.mjs` (create)

**Interfaces:**
- Produces: `findOverdueTasks(tasks: Task[], options?: { today?: string; skipTaskIds?: ReadonlySet<string> }): Task[]` in `src/rollover.ts`. Task 6 edits the store loop that calls it.

- [ ] **Step 1: Write the failing test**

Create `tests/rollover.test.mjs`:

```js
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import { findOverdueTasks } from '../src/rollover.ts'
import { getRecurringSeedsForWeek } from '../src/lib/recurrence.ts'
import { getWeekStart } from '../src/dates.ts'

const TODAY = '2026-12-08'

const task = (overrides) => ({
  id: 't',
  title: 'Task',
  date: '2026-12-07',
  done: false,
  done_at: null,
  color: null,
  recurrence: null,
  note: null,
  due_time: null,
  order: 1,
  created_at: '2026-12-01T08:00:00.000Z',
  updated_at: '2026-12-01T08:00:00.000Z',
  deleted_at: null,
  planned_date: '2026-12-07',
  rolled_over_count: 0,
  last_rolled_over_at: null,
  ...overrides,
})

const ids = (tasks) => tasks.map((t) => t.id)

test('rolls undone one-off tasks from past days', () => {
  const tasks = [task({ id: 'a' }), task({ id: 'b', date: '2026-11-30' })]
  assert.deepEqual(ids(findOverdueTasks(tasks, { today: TODAY })), ['a', 'b'])
})

test('leaves done, backlog, today, and already-rolled tasks alone', () => {
  const tasks = [
    task({ id: 'done', done: true }),
    task({ id: 'backlog', date: null }),
    task({ id: 'today', date: TODAY }),
    task({ id: 'rolled', last_rolled_over_at: TODAY }),
  ]
  assert.deepEqual(findOverdueTasks(tasks, { today: TODAY }), [])
})

test('skips legacy recurring tasks', () => {
  const tasks = [task({ id: 'daily', recurrence: 'daily' }), task({ id: 'weekly', recurrence: 'weekly' })]
  assert.deepEqual(findOverdueTasks(tasks, { today: TODAY }), [])
})

test('skips habit occurrences and habit base tasks passed in skipTaskIds', () => {
  const tasks = [task({ id: 'habit' }), task({ id: 'plain' })]
  assert.deepEqual(ids(findOverdueTasks(tasks, { today: TODAY, skipTaskIds: new Set(['habit']) })), ['plain'])
})

test('regression: generating today\'s recurring copy then rolling over leaves one task today', () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 8, 9, 0, 0) })
  try {
    let tasks = [task({ id: 'yesterday', title: 'Stretch', recurrence: 'daily' })]
    const seeds = getRecurringSeedsForWeek(tasks, getWeekStart(new Date()))
    tasks = tasks.concat(seeds.map((seed, i) => task({ id: `seed${i}`, title: 'Stretch', recurrence: 'daily', date: seed.date })))
    for (const overdue of findOverdueTasks(tasks)) overdue.date = TODAY
    assert.deepEqual(ids(tasks.filter((t) => t.date === TODAY)), ['seed0'])
  } finally {
    mock.timers.reset()
  }
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/rollover.test.mjs`
Expected: FAIL. First with `ERR_MODULE_NOT_FOUND ... src/dates` (extensionless imports). Once Step 3's import fixes are in, the "skips legacy recurring tasks", "skipTaskIds" and "regression" tests fail.

- [ ] **Step 3: Implement**

In `src/lib/recurrence.ts` line 1, change `from '../dates'` to `from '../dates.ts'`.

Replace `src/rollover.ts` entirely:

```ts
import type { Task } from './types'
import { formatDate } from './dates.ts'

type FindOverdueOptions = {
  /** Local date key, defaults to today. */
  today?: string
  /** Habit occurrences and habit base tasks, which must not roll over. */
  skipTaskIds?: ReadonlySet<string>
}

/**
 * Tasks to move onto today.
 *
 * Recurring tasks (legacy `recurrence`) and habit tasks are skipped: the app
 * already generates today's occurrence for them, so rolling yesterday's
 * occurrence forward would duplicate it. A missed occurrence stays on its day.
 */
export function findOverdueTasks(tasks: Task[], options: FindOverdueOptions = {}): Task[] {
  const today = options.today ?? formatDate(new Date())
  const skip = options.skipTaskIds ?? new Set<string>()
  return tasks.filter(
    t => t.date !== null &&
         t.date < today &&
         !t.done &&
         t.last_rolled_over_at !== today &&
         !t.recurrence &&
         !skip.has(t.id),
  )
}
```

In `src/store.ts`, add the import next to the other local imports:

```ts
import { findOverdueTasks } from './rollover'
```

Replace the whole `rolloverTasks` action with:

```ts
  rolloverTasks: async () => {
    const today = formatDate(new Date())
    if (findOverdueTasks(get().tasks, { today }).length === 0) return 0

    // Look habit tasks up in the database rather than in state: habit
    // templates may still be loading, and instances are only loaded for the
    // visible week.
    let habitTaskIds: Set<string>
    try {
      const [instanceRows, templateRows] = await Promise.all([
        fetchAllPages<{ task_id: string }>((from, to) => supabase
          .from('habit_instances')
          .select('task_id')
          .order('id', { ascending: true })
          .range(from, to)),
        fetchAllPages<{ task_id: string }>((from, to) => supabase
          .from('habit_templates')
          .select('task_id')
          .order('id', { ascending: true })
          .range(from, to)),
      ])
      habitTaskIds = new Set([...instanceRows, ...templateRows].map(row => row.task_id))
    } catch (error) {
      console.error('rolloverTasks could not load habit tasks', error)
      return 0
    }

    const overdue = findOverdueTasks(get().tasks, { today, skipTaskIds: habitTaskIds })
    for (const task of overdue) {
      await get().updateTask(task.id, {
        date: today,
        rolled_over_count: task.rolled_over_count + 1,
        last_rolled_over_at: today,
        planned_date: task.planned_date ?? task.date,
      })
      await logEvent(task.id, 'rolled-over', task.date, today)
    }

    return overdue.length
  },
```

(Task 6 changes this loop to skip the event when the update fails.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/rollover.test.mjs`
Expected: PASS, 5 tests.

Run: `rtk npm run test:all`
Expected: lint clean, tsc clean, all tests pass.

- [ ] **Step 5: Commit**

```bash
rtk git add src/rollover.ts src/lib/recurrence.ts src/store.ts tests/rollover.test.mjs
rtk git commit -m "fix: stop rollover from duplicating recurring and habit tasks"
```

---

### Task 2: Weekly habit scheduler targets the week that just started (F2)

**Files:**
- Modify: `src/lib/scheduler.ts` (whole file)
- Test: `tests/habit-scheduler.test.mjs` (create)

**Interfaces:**
- Produces: `startWeeklyHabitScheduler(callback: (weekStart: Date) => void): () => void`. Same signature as today; `App.tsx` needs no change. `callback` now receives the Monday of the week that just started.

- [ ] **Step 1: Write the failing test**

Create `tests/habit-scheduler.test.mjs`:

```js
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import { startWeeklyHabitScheduler } from '../src/lib/scheduler.ts'
import { formatDate } from '../src/dates.ts'

const HOUR = 60 * 60 * 1000

function run(start, steps) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: start })
  const calls = []
  const stop = startWeeklyHabitScheduler((weekStart) => calls.push(formatDate(weekStart)))
  try {
    for (const ms of steps) mock.timers.tick(ms)
    return calls
  } finally {
    stop()
    mock.timers.reset()
  }
}

test('Monday midnight generates the week that just started', () => {
  // Sunday 2026-12-06 12:00 -> Monday 2026-12-07 00:00 is 12 hours away.
  assert.deepEqual(run(new Date(2026, 11, 6, 12, 0, 0), [12 * HOUR]), ['2026-12-07'])
})

test('keeps firing on following Mondays', () => {
  assert.deepEqual(
    run(new Date(2026, 11, 6, 12, 0, 0), [12 * HOUR, 168 * HOUR]),
    ['2026-12-07', '2026-12-14'],
  )
})

test('stays on Monday across the end of daylight saving time', () => {
  // DST ends Sun 2026-10-25 in Budapest: Mon 10-19 -> Mon 10-26 is 169 hours.
  // A fixed 168-hour interval would fire Sunday 23:00 and report week 10-19 again.
  assert.deepEqual(
    run(new Date(2026, 9, 18, 12, 0, 0), [12 * HOUR, 169 * HOUR]),
    ['2026-10-19', '2026-10-26'],
  )
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/habit-scheduler.test.mjs`
Expected: FAIL. First `ERR_MODULE_NOT_FOUND` for `./habits`; once that import is fixed, the first test reports `['2026-12-14']` instead of `['2026-12-07']`.

- [ ] **Step 3: Implement**

Replace `src/lib/scheduler.ts` entirely:

```ts
import { getWeekStart } from '../dates.ts'
import { getNextMondayMidnight } from './habits.ts'

/**
 * Calls `callback` with the new week's Monday each time a week starts.
 *
 * Each run re-arms a timeout to the next local Monday midnight instead of a
 * fixed 7-day interval, so daylight-saving changes cannot shift the run onto
 * Sunday 23:00 (which would regenerate the old week).
 */
export function startWeeklyHabitScheduler(
  callback: (weekStart: Date) => void,
): () => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  const scheduleNext = () => {
    const now = new Date()
    const delay = getNextMondayMidnight(now).getTime() - now.getTime()
    timeoutId = setTimeout(() => {
      callback(getWeekStart(new Date()))
      scheduleNext()
    }, delay)
  }

  scheduleNext()

  return () => {
    if (timeoutId) clearTimeout(timeoutId)
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/habit-scheduler.test.mjs`
Expected: PASS, 3 tests.

Run: `rtk npm run test:all`
Expected: all green.

- [ ] **Step 5: Commit**

```bash
rtk git add src/lib/scheduler.ts tests/habit-scheduler.test.mjs
rtk git commit -m "fix: generate habits for the week that just started"
```

---

### Task 3: Schema replays cleanly on an empty database (F3, F4)

The unique index `habit_instances_template_date_idx`, created just above the invalid statement, already enforces `(habit_template_id, for_date)` uniqueness, so the invalid `ADD CONSTRAINT` is deleted rather than rewritten. `20260709000000_add_habit_tables.sql` is edited in place: as written it cannot have run to completion, so the edit changes nothing already applied and only makes a replay work. The trigger drop ships as a new migration so the hosted database loses the trigger whichever way the old migration was applied.

**Files:**
- Modify: `supabase/schema.sql:128-130` (delete the `add constraint if not exists` statement) and `:172-175` (delete the `habit_instances_set_updated_at` trigger)
- Modify: `supabase/migrations/20260709000000_add_habit_tables.sql:37-39` and `:46-49` (same two deletions)
- Create: `supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql`
- Create: `tests/fixtures/supabase-auth-stub.sql`
- Test: `tests/schema-replay.integration.test.mjs` (create)

**Interfaces:**
- Produces: `tests/schema-replay.integration.test.mjs` with a `NEW_MIGRATIONS` array. Task 5 appends its migration to that array and adds assertions.

- [ ] **Step 1: Write the auth stub fixture**

Create `tests/fixtures/supabase-auth-stub.sql`. It provides the parts of Supabase that `schema.sql` references:

```sql
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end
$$;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $f$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$f$;
```

- [ ] **Step 2: Write the failing test**

Create `tests/schema-replay.integration.test.mjs`:

```js
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const AUTH_STUB = file('./fixtures/supabase-auth-stub.sql')
const SCHEMA = file('../supabase/schema.sql')
const NEW_MIGRATIONS = [
  file('../supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql'),
]
const USER = '00000000-0000-0000-0000-000000000001'

test('schema.sql replays twice on an empty database and habit instances accept updates', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_schema_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const runFile = (path) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', path], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const sql = (query) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', query], {
    encoding: 'utf8',
  }).trim()

  execFileSync('createdb', [db])
  try {
    runFile(AUTH_STUB)
    runFile(SCHEMA)
    runFile(SCHEMA) // the reference schema must be idempotent
    sql(`insert into auth.users (id) values ('${USER}')`)
    for (const migration of NEW_MIGRATIONS) runFile(migration)

    sql(`insert into public.tasks (id, user_id, title, date) values ('t1', '${USER}', 'Stretch', '2026-12-07')`)
    sql(`insert into public.habit_templates (id, user_id, task_id) values ('h1', '${USER}', 't1')`)
    sql(`insert into public.habit_instances (id, habit_template_id, user_id, task_id, for_date, period_start)
         values ('i1', 'h1', '${USER}', 't1', '2026-12-07', '2026-12-07')`)
    sql(`update public.habit_instances set period_start = '2026-12-07' where id = 'i1'`)
    assert.equal(sql('select count(*) from public.habit_instances'), '1')
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `WEEKLIE_PG_TEST=1 node --test tests/schema-replay.integration.test.mjs` (see Global Constraint 6 if no server is running)
Expected: FAIL with `syntax error at or near "not"` from `schema.sql:130`.

Also confirm the test is skipped by default: `node --test tests/schema-replay.integration.test.mjs` → 1 skipped.

- [ ] **Step 4: Fix the schema and migrations**

In `supabase/schema.sql`, delete these lines (currently 128-130):

```sql
alter table public.habit_instances
  add constraint if not exists habit_instances_template_date_unq
  unique (habit_template_id, for_date);
```

and these lines (currently 172-175):

```sql
drop trigger if exists habit_instances_set_updated_at on public.habit_instances;
create trigger habit_instances_set_updated_at
  before update on public.habit_instances
  for each row execute function public.set_updated_at();
```

Make the same two deletions in `supabase/migrations/20260709000000_add_habit_tables.sql` (currently lines 37-39 and 46-49).

Create `supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql`:

```sql
-- habit_instances has no updated_at column, so this trigger made every
-- UPDATE on the table fail with: record "new" has no field "updated_at".
drop trigger if exists habit_instances_set_updated_at on public.habit_instances;
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `WEEKLIE_PG_TEST=1 node --test tests/schema-replay.integration.test.mjs`
Expected: PASS, 1 test.

Run: `rtk npm run test:all`
Expected: all green (the new test is skipped there).

- [ ] **Step 6: Commit**

```bash
rtk git add supabase/schema.sql supabase/migrations/20260709000000_add_habit_tables.sql supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql tests/fixtures/supabase-auth-stub.sql tests/schema-replay.integration.test.mjs
rtk git commit -m "fix: make schema replayable and drop broken habit_instances trigger"
```

---

### Task 4: Weekly review shows correct numbers, moves tasks to the right week, and waits for its save (F5, F6, F7)

New rules:
- **Completed** = tasks dated in the reviewed week that are currently done. The numerator is then always a subset of the denominator, and reopened tasks drop out.
- **Slipped** = tasks with a `rolled-over` event whose **local** date falls in the week.
- **Next wk** = top of the Monday of the following week. **Backlog** = top of the backlog. Neither reuses `task.order`, which can collide with tasks already there.

**Files:**
- Create: `src/lib/week-review.ts`
- Modify: `src/components/ReviewScreen.tsx` (imports, top of component through `handleSave`, the Slipped buttons, the Done button)
- Modify: `src/store.ts` — `saveReview` action and its `Actions` type
- Test: `tests/week-review.test.mjs` (create)

**Interfaces:**
- Produces in `src/lib/week-review.ts`:
  - `type WeekReviewStats = { weekTasks: Task[]; completed: Task[]; rolledOver: Task[]; completedTaskIds: string[]; rolledOverTaskIds: string[] }`
  - `computeWeekReviewStats(tasks: Task[], events: TaskEvent[], weekStart: Date): WeekReviewStats`
  - `getNextWeekStartKey(weekStart: Date): string`
- Produces in the store: `saveReview: (review: WeekReview) => Promise<boolean>` (true once persisted). Task 5 edits the same `handleSave`.

- [ ] **Step 1: Write the failing test**

Create `tests/week-review.test.mjs`:

```js
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { computeWeekReviewStats, getNextWeekStartKey } from '../src/lib/week-review.ts'

const WEEK = new Date(2026, 11, 7) // Monday 2026-12-07

const task = (id, date, done) => ({
  id, title: id, date, done, done_at: null, color: null, recurrence: null, note: null,
  due_time: null, order: 1, created_at: '2026-12-01T08:00:00.000Z', updated_at: '2026-12-01T08:00:00.000Z',
  deleted_at: null, planned_date: date, rolled_over_count: 1, last_rolled_over_at: null,
})
const event = (task_id, type, created_at) => ({ id: `${task_id}-${type}-${created_at}`, task_id, type, from_date: null, to_date: null, created_at })
const ids = (tasks) => tasks.map((t) => t.id)

test('completed only counts done tasks dated in the week, so it never exceeds planned', () => {
  const tasks = [
    task('mon-done', '2026-12-07', true),
    task('tue-open', '2026-12-08', false),
    task('sun-done', '2026-12-13', true),
    task('backlog-done', null, true),
    task('last-week-done', '2026-12-06', true),
  ]
  const events = tasks.map((t) => event(t.id, 'completed', '2026-12-08T10:00:00.000Z'))
  const stats = computeWeekReviewStats(tasks, events, WEEK)
  assert.deepEqual(ids(stats.weekTasks), ['mon-done', 'tue-open', 'sun-done'])
  assert.deepEqual(ids(stats.completed), ['mon-done', 'sun-done'])
  assert.deepEqual(stats.completedTaskIds, ['mon-done', 'sun-done'])
})

test('a task completed then reopened is not completed', () => {
  const tasks = [task('reopened', '2026-12-08', false)]
  const events = [event('reopened', 'completed', '2026-12-08T10:00:00.000Z'), event('reopened', 'reopened', '2026-12-08T11:00:00.000Z')]
  assert.deepEqual(computeWeekReviewStats(tasks, events, WEEK).completed, [])
})

test('slipped tasks are bucketed by local date, not UTC date', () => {
  const tasks = [task('early-monday', '2026-12-07', false), task('late-sunday', '2026-12-06', false)]
  const events = [
    event('early-monday', 'rolled-over', '2026-12-06T23:30:00.000Z'), // Mon 00:30 in Budapest
    event('late-sunday', 'rolled-over', '2026-12-06T22:30:00.000Z'), // Sun 23:30 in Budapest
  ]
  const stats = computeWeekReviewStats(tasks, events, WEEK)
  assert.deepEqual(ids(stats.rolledOver), ['early-monday'])
  assert.deepEqual(stats.rolledOverTaskIds, ['early-monday'])
})

test('next week starts on the following Monday', () => {
  assert.equal(getNextWeekStartKey(WEEK), '2026-12-14')
  assert.equal(getNextWeekStartKey(new Date(2026, 11, 28)), '2027-01-04')
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/week-review.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/lib/week-review.ts`.

- [ ] **Step 3: Write `src/lib/week-review.ts`**

```ts
import { addWeeks } from 'date-fns'
import { formatDate, getWeekDays } from '../dates.ts'
import type { Task, TaskEvent } from '../types'

export type WeekReviewStats = {
  weekTasks: Task[]
  completed: Task[]
  rolledOver: Task[]
  completedTaskIds: string[]
  rolledOverTaskIds: string[]
}

/** Events store UTC timestamps; the review groups them by the user's local day. */
function localDateKey(timestamp: string): string {
  return formatDate(new Date(timestamp))
}

export function computeWeekReviewStats(
  tasks: Task[],
  events: TaskEvent[],
  weekStart: Date,
): WeekReviewStats {
  const weekDateKeys = new Set(getWeekDays(weekStart).map(formatDate))
  const weekTasks = tasks.filter(t => t.date !== null && weekDateKeys.has(t.date))
  const completed = weekTasks.filter(t => t.done)

  const rolledOverIds = new Set(
    events
      .filter(e => e.type === 'rolled-over' && weekDateKeys.has(localDateKey(e.created_at)))
      .map(e => e.task_id),
  )
  const rolledOver = tasks.filter(t => rolledOverIds.has(t.id))

  return {
    weekTasks,
    completed,
    rolledOver,
    completedTaskIds: completed.map(t => t.id),
    rolledOverTaskIds: rolledOver.map(t => t.id),
  }
}

export function getNextWeekStartKey(weekStart: Date): string {
  return formatDate(addWeeks(weekStart, 1))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/week-review.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Make `saveReview` report success**

In `src/store.ts`, change the `Actions` entry:

```ts
  saveReview: (review: WeekReview) => Promise<boolean>
```

and in the `saveReview` action, replace the tail

```ts
    if (!persisted) {
      set({ reviews: prev })
    }
  },
```

(the one directly after `createInsertPayload: now => ({ ...review, created_at: now, updated_at: now }),`) with

```ts
    if (!persisted) {
      set({ reviews: prev })
    }
    return persisted
  },
```

- [ ] **Step 6: Wire the review screen**

In `src/components/ReviewScreen.tsx`, replace the imports, the `getEventTaskIds` helper, and everything from `export default function ReviewScreen` down to the end of `handleSave` with:

```tsx
import { useState } from "react";
import { useStore } from "../store";
import { getWeekId } from "../dates";
import { summarizeDayCheckins } from "../lib/week-insights";
import { calculateReviewStreak } from "../lib/streak";
import { computeWeekReviewStats, getNextWeekStartKey } from "../lib/week-review";
import { getTopOrderForDate } from "../lib/quick-capture";
import RingChart from "./RingChart";
import WeekTrendBars from "./WeekTrendBars";
import type { WeekReview } from "../types";

type Props = {
  onClose: () => void;
};

export default function ReviewScreen({ onClose }: Props) {
  const tasks = useStore((s) => s.tasks);
  const events = useStore((s) => s.events);
  const reviews = useStore((s) => s.reviews);
  const weekStart = useStore((s) => s.currentWeekStart);
  const dayCheckins = useStore((s) => s.dayCheckins);
  const saveReview = useStore((s) => s.saveReview);
  const deleteTask = useStore((s) => s.deleteTask);
  const moveTask = useStore((s) => s.moveTask);

  const weekId = getWeekId(weekStart);
  const nextWeekStartKey = getNextWeekStartKey(weekStart);
  const existingReview = reviews.find((review) => review.week_id === weekId);
  const { weekTasks, completed, rolledOver, completedTaskIds, rolledOverTaskIds } =
    computeWeekReviewStats(tasks, events, weekStart);
  const dayCheckinSummary = summarizeDayCheckins(dayCheckins, weekTasks);

  const [reflection, setReflection] = useState(existingReview?.reflection ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">("idle");

  const streak = calculateReviewStreak(
    reviews.map((review) => review.week_id),
    weekStart,
  );

  const handleSave = async () => {
    const now = new Date().toISOString();
    const review: WeekReview = {
      week_id: weekId,
      completed_count: completed.length,
      planned_count: weekTasks.length,
      rolled_over_count: rolledOver.length,
      reflection,
      intention: existingReview?.intention ?? null,
      viewed_at: now,
      streak,
      completed_task_ids: completedTaskIds,
      rolled_over_task_ids: rolledOverTaskIds,
      created_at: existingReview?.created_at ?? now,
      updated_at: now,
    };
    setSaveState("saving");
    if (await saveReview(review)) {
      onClose();
    } else {
      setSaveState("error");
    }
  };
```

In the Slipped list, change the two move buttons' handlers:

```tsx
                    onClick={() =>
                      moveTask(task.id, nextWeekStartKey, getTopOrderForDate(tasks, nextWeekStartKey))
                    }
```

(replacing `moveTask(task.id, weekStartKey, task.order)`), and

```tsx
                    onClick={() => moveTask(task.id, null, getTopOrderForDate(tasks, null))}
```

(replacing `moveTask(task.id, null, task.order)`).

Replace the final Done `<button>` with:

```tsx
        {saveState === "error" && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            Couldn't save your review. Check your connection and try again.
          </p>
        )}
        <button
          onClick={handleSave}
          disabled={saveState === "saving"}
          className="w-full py-3.5 bg-ink text-bg rounded-md font-mono text-[14px] uppercase hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          {saveState === "saving" ? "Saving…" : "Done"}
        </button>
```

- [ ] **Step 7: Verify**

Run: `rtk npm run test:all`
Expected: lint clean (no unused `formatDate`, `getWeekDays`, `endOfISOWeek`, `TaskEvent`), tsc clean, all tests pass.

- [ ] **Step 8: Commit**

```bash
rtk git add src/lib/week-review.ts src/components/ReviewScreen.tsx src/store.ts tests/week-review.test.mjs
rtk git commit -m "fix: correct weekly review counts, next-week move, and save handling"
```

---

### Task 5: Review streak and trend ignore intention-only rows (F8)

`saveIntention` and `saveReview` write the same `week_reviews` row, so a row's existence doesn't mean the week was reviewed. Add an explicit `reviewed_at` marker, set only by the review's Done button, and backfill it for rows that look like real reviews (non-empty reflection or non-zero counts). A real review of an empty week with no reflection can't be told apart and won't be backfilled; that is accepted.

**Files:**
- Create: `supabase/migrations/20261207000000_review_completion_marker.sql`
- Modify: `supabase/schema.sql` (after the `add column if not exists intention text;` statement)
- Modify: `src/types.ts` — `WeekReview`
- Modify: `src/lib/streak.ts` (add `isCompletedReview`)
- Modify: `src/store.ts` — `saveIntention`'s new-row literal
- Modify: `src/components/ReviewScreen.tsx` — streak, trend bars, `handleSave`
- Test: `tests/review-streak.test.mjs` (append), `tests/schema-replay.integration.test.mjs` (extend)

**Interfaces:**
- Consumes: `handleSave` and `streak` from Task 4; `NEW_MIGRATIONS` and the `sql` helper from Task 3.
- Produces: `WeekReview.reviewed_at: string | null`; `isCompletedReview(review: Pick<WeekReview, 'reviewed_at'>): boolean` in `src/lib/streak.ts`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/review-streak.test.mjs` (add `isCompletedReview` to its existing import from `../src/lib/streak.ts`):

```js
test("only rows marked reviewed count as completed reviews", () => {
  assert.equal(isCompletedReview({ reviewed_at: "2026-12-06T18:00:00.000Z" }), true);
  assert.equal(isCompletedReview({ reviewed_at: null }), false);
  // Rows loaded before the migration lack the column; they must not inflate the streak.
  assert.equal(isCompletedReview({}), false);
});

test("an intention-only week breaks the streak", () => {
  const reviews = [
    { week_id: "2026-W32", reviewed_at: null },
    { week_id: "2026-W31", reviewed_at: "2026-08-02T18:00:00.000Z" },
  ];
  const reviewed = reviews.filter(isCompletedReview).map((r) => r.week_id);
  assert.equal(calculateReviewStreak(reviewed, augWeek), 1);
});
```

In `tests/schema-replay.integration.test.mjs`, add the migration as the **first** entry of `NEW_MIGRATIONS`:

```js
  file('../supabase/migrations/20261207000000_review_completion_marker.sql'),
```

and, directly after `sql(\`insert into auth.users (id) values ('${USER}')\`)` and **before** the `for (const migration of NEW_MIGRATIONS)` loop, insert:

```js
    sql(`update public.week_reviews set reviewed_at = null`)
    sql(`insert into public.week_reviews (week_id, user_id, intention) values ('2026-W49', '${USER}', 'Ship it')`)
    sql(`insert into public.week_reviews (week_id, user_id, planned_count, completed_count, viewed_at)
         values ('2026-W48', '${USER}', 5, 3, '2026-11-29T18:00:00Z')`)
```

and after the loop:

```js
    assert.equal(sql(`select reviewed_at is null from public.week_reviews where week_id = '2026-W49'`), 't')
    assert.equal(sql(`select reviewed_at = '2026-11-29T18:00:00Z' from public.week_reviews where week_id = '2026-W48'`), 't')
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/review-streak.test.mjs`
Expected: FAIL, `isCompletedReview` is not exported.

Run: `WEEKLIE_PG_TEST=1 node --test tests/schema-replay.integration.test.mjs`
Expected: FAIL, `column "reviewed_at" ... does not exist`.

- [ ] **Step 3: Database changes**

Create `supabase/migrations/20261207000000_review_completion_marker.sql`:

```sql
-- A week_reviews row is also created by setting a week intention, so a row's
-- existence does not mean the week was reviewed. reviewed_at marks the rows
-- written by the review's Done button.
alter table public.week_reviews
  add column if not exists reviewed_at timestamptz;

-- Backfill rows that carry review content. Intention-only rows keep null.
update public.week_reviews
  set reviewed_at = coalesce(viewed_at, updated_at)
  where reviewed_at is null
    and (reflection <> '' or planned_count > 0 or completed_count > 0);
```

In `supabase/schema.sql`, after

```sql
alter table public.week_reviews
  add column if not exists intention text;
```

add

```sql
alter table public.week_reviews
  add column if not exists reviewed_at timestamptz;
```

- [ ] **Step 4: App changes**

`src/types.ts`, in `WeekReview`, after `viewed_at: string;` add:

```ts
  reviewed_at: string | null; // set only when the weekly review is completed
```

`src/lib/streak.ts`, add:

```ts
/** True for rows saved from the weekly review, not rows that only hold an intention. */
export function isCompletedReview(review: { reviewed_at?: string | null }): boolean {
  return Boolean(review.reviewed_at)
}
```

`src/store.ts`, in `saveIntention`'s new-row literal, after `viewed_at: now,` add:

```ts
          reviewed_at: null,
```

`src/components/ReviewScreen.tsx`:
- import: `import { calculateReviewStreak, isCompletedReview } from "../lib/streak";`
- after the `dayCheckinSummary` line add `const completedReviews = reviews.filter(isCompletedReview);`
- streak: `calculateReviewStreak(completedReviews.map((review) => review.week_id), weekStart)`
- in `handleSave`'s `review` literal, after `viewed_at: now,` add `reviewed_at: now,`
- `<WeekTrendBars reviews={completedReviews} ... />` (was `reviews={reviews}`)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --test tests/review-streak.test.mjs` → PASS.
Run: `WEEKLIE_PG_TEST=1 node --test tests/schema-replay.integration.test.mjs` → PASS.
Run: `rtk npm run test:all` → all green.

- [ ] **Step 6: Commit**

```bash
rtk git add supabase/migrations/20261207000000_review_completion_marker.sql supabase/schema.sql src/types.ts src/lib/streak.ts src/store.ts src/components/ReviewScreen.tsx tests/review-streak.test.mjs tests/schema-replay.integration.test.mjs
rtk git commit -m "fix: count only completed reviews toward streak and trend"
```

---

### Task 6: A failed write rolls back only itself, and follow-ups wait for success (F9, F10)

Rule: when a write fails, restore each field it changed **only if that field still holds the value this write set**. A field that has since changed belongs to a newer write and is left alone. Other tasks are never touched.

**Files:**
- Create: `src/lib/optimistic.ts`
- Modify: `src/store.ts` — `updateTask`, `deleteTask`, `toggleDone`, `moveTask`, `rolloverTasks`, `upsertDayCheckin`, and the `updateTask` entry in `Actions`
- Test: `tests/optimistic.test.mjs` (create)

**Interfaces:**
- Consumes: `rolloverTasks` from Task 1.
- Produces in `src/lib/optimistic.ts`:
  - `revertFields<T extends object>(current: T, previous: T, applied: Partial<T>): T`
  - `revertTaskUpdate(tasks: Task[], previous: Task, applied: Partial<Task>): Task[]`
  - `restoreDeletedTask(tasks: Task[], previous: Task): Task[]`
  - `revertDayCheckin(checkins: DayCheckin[], date: string, previous: DayCheckin | undefined, applied: Partial<DayCheckin>): DayCheckin[]`
- Produces in the store: `updateTask: (id: string, updates: Partial<Task>) => Promise<boolean>`

- [ ] **Step 1: Write the failing test**

Create `tests/optimistic.test.mjs`:

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreDeletedTask, revertDayCheckin, revertFields, revertTaskUpdate } from '../src/lib/optimistic.ts'

const task = (id, overrides = {}) => ({ id, title: id, date: '2026-12-07', done: false, order: 1, ...overrides })

test('revertFields restores fields that still hold the failed value', () => {
  const previous = { title: 'Old', done: false }
  const current = { title: 'New', done: false }
  assert.deepEqual(revertFields(current, previous, { title: 'New' }), { title: 'Old', done: false })
})

test('revertFields keeps a field a newer write has changed since', () => {
  const previous = { title: 'Old' }
  const current = { title: 'Newest' } // a later edit landed after the failed 'New'
  assert.deepEqual(revertFields(current, previous, { title: 'New' }), { title: 'Newest' })
})

test('revertTaskUpdate leaves other tasks, including ones added meanwhile, untouched', () => {
  const previous = task('a', { title: 'Old' })
  const tasks = [task('a', { title: 'New' }), task('b', { done: true }), task('added-later')]
  const result = revertTaskUpdate(tasks, previous, { title: 'New' })
  assert.equal(result.find((t) => t.id === 'a').title, 'Old')
  assert.deepEqual(result.slice(1), tasks.slice(1))
})

test('restoreDeletedTask re-adds the task once', () => {
  const deleted = task('a')
  const tasks = [task('b')]
  const restored = restoreDeletedTask(tasks, deleted)
  assert.deepEqual(restored.map((t) => t.id), ['b', 'a'])
  assert.equal(restoreDeletedTask(restored, deleted).length, 2)
})

test('revertDayCheckin removes a still-pending new check-in', () => {
  const checkins = [{ id: 'pending-2026-12-07', date: '2026-12-07', energy: 3 }, { id: 'x', date: '2026-12-08', energy: 2 }]
  assert.deepEqual(revertDayCheckin(checkins, '2026-12-07', undefined, { energy: 3 }).map((c) => c.id), ['x'])
})

test('revertDayCheckin keeps a check-in a newer write already saved', () => {
  const checkins = [{ id: 'server-id', date: '2026-12-07', energy: 4 }]
  assert.deepEqual(revertDayCheckin(checkins, '2026-12-07', undefined, { energy: 3 }), checkins)
})

test('revertDayCheckin restores only the failed field on an existing check-in', () => {
  const previous = { id: 'c', date: '2026-12-07', energy: 2, mood: 'Calm' }
  const checkins = [{ id: 'c', date: '2026-12-07', energy: 5, mood: 'Focused' }]
  const [result] = revertDayCheckin(checkins, '2026-12-07', previous, { energy: 5 })
  assert.deepEqual(result, { id: 'c', date: '2026-12-07', energy: 2, mood: 'Focused' })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/optimistic.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/lib/optimistic.ts`.

- [ ] **Step 3: Write `src/lib/optimistic.ts`**

```ts
import type { DayCheckin, Task } from '../types'

/**
 * Undo one failed optimistic write without clobbering writes made after it.
 * A field is restored only if it still holds the value this write applied.
 */
export function revertFields<T extends object>(current: T, previous: T, applied: Partial<T>): T {
  const next = { ...current }
  for (const key of Object.keys(applied) as Array<keyof T>) {
    if (Object.is(current[key], applied[key])) next[key] = previous[key]
  }
  return next
}

export function revertTaskUpdate(tasks: Task[], previous: Task, applied: Partial<Task>): Task[] {
  return tasks.map(t => (t.id === previous.id ? revertFields(t, previous, applied) : t))
}

export function restoreDeletedTask(tasks: Task[], previous: Task): Task[] {
  return tasks.some(t => t.id === previous.id) ? tasks : [...tasks, previous]
}

export function revertDayCheckin(
  checkins: DayCheckin[],
  date: string,
  previous: DayCheckin | undefined,
  applied: Partial<DayCheckin>,
): DayCheckin[] {
  const current = checkins.find(c => c.date === date)
  if (!current) return previous ? [...checkins, previous] : checkins
  if (!previous) {
    // Only drop our own placeholder; a real row means a newer write succeeded.
    return current.id.startsWith('pending-') ? checkins.filter(c => c.date !== date) : checkins
  }
  return checkins.map(c => (c.date === date ? revertFields(c, previous, applied) : c))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/optimistic.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Wire it into the store**

In `src/store.ts`, add the import:

```ts
import { restoreDeletedTask, revertDayCheckin, revertTaskUpdate } from './lib/optimistic'
```

Change the `Actions` entry:

```ts
  updateTask: (id: string, updates: Partial<Task>) => Promise<boolean>
```

Replace the `updateTask` action:

```ts
  updateTask: async (id, updates) => {
    const previous = get().tasks.find(t => t.id === id)
    if (!previous) return false
    const applied: Partial<Task> = { ...updates, updated_at: new Date().toISOString() }
    set(state => ({ tasks: state.tasks.map(t => (t.id === id ? { ...t, ...applied } : t)) }))
    const { error } = await supabase.from('tasks').update(applied).eq('id', id)
    if (error) {
      console.error('updateTask failed', error)
      set(state => ({ tasks: revertTaskUpdate(state.tasks, previous, applied) }))
      return false
    }
    return true
  },
```

In `toggleDone`, replace

```ts
    await get().updateTask(id, { done, done_at: done ? now : null })
    if (done) playChime('complete')
```

with

```ts
    const saved = await get().updateTask(id, { done, done_at: done ? now : null })
    if (!saved) return
    if (done) playChime('complete')
```

In `deleteTask`, replace

```ts
    const prev = get().tasks
    // optimistic soft-delete: hide immediately
    set({ tasks: prev.filter(t => t.id !== id) })
```

with

```ts
    // optimistic soft-delete: hide immediately
    set(state => ({ tasks: state.tasks.filter(t => t.id !== id) }))
```

and in its error branch replace `set({ tasks: prev }) // revert` with

```ts
      set(state => ({ tasks: restoreDeletedTask(state.tasks, task) }))
```

In `moveTask`, replace

```ts
    await get().updateTask(id, { date: newDate, order: newOrder })
    await logEvent(id, 'moved', task.date, newDate)
```

with

```ts
    const saved = await get().updateTask(id, { date: newDate, order: newOrder })
    if (!saved) return
    await logEvent(id, 'moved', task.date, newDate)
```

In `rolloverTasks`, replace the loop and return from Task 1 with:

```ts
    let moved = 0
    for (const task of overdue) {
      const saved = await get().updateTask(task.id, {
        date: today,
        rolled_over_count: task.rolled_over_count + 1,
        last_rolled_over_at: today,
        planned_date: task.planned_date ?? task.date,
      })
      if (!saved) continue
      moved += 1
      await logEvent(task.id, 'rolled-over', task.date, today)
    }

    return moved
```

In `upsertDayCheckin`:
- replace `const prev = get().dayCheckins` with nothing (delete the line), and change `const existing = prev.find(...)` to `const existing = get().dayCheckins.find(checkin => checkin.date === date)`
- add, right after `const now = ...`: `const applied: Partial<DayCheckin> = { ...updates, updated_at: now }`
- in the `existing ?` branch of `optimistic`, use `{ ...existing, ...applied }`
- replace the optimistic `set({ dayCheckins: prev.filter(...).concat(optimistic as DayCheckin) })` with
  ```ts
  set(state => ({
    dayCheckins: state.dayCheckins.filter(checkin => checkin.date !== date).concat(optimistic as DayCheckin),
  }))
  ```
- in the error branch replace `set({ dayCheckins: prev })` with
  ```ts
  set(state => ({ dayCheckins: revertDayCheckin(state.dayCheckins, date, existing, applied) }))
  ```

- [ ] **Step 6: Verify**

Run: `rtk npm run test:all`
Expected: lint clean, tsc clean, all tests pass. `rtk grep "set({ tasks: prev" src/store.ts` returns nothing.

- [ ] **Step 7: Commit**

```bash
rtk git add src/lib/optimistic.ts src/store.ts tests/optimistic.test.mjs
rtk git commit -m "fix: roll back only the failed write and skip follow-ups on failure"
```

---

### Task 7: "Copy last week" is idempotent and "Show done" counts what's hidden (F11, F12)

A previous-week task is skipped when a non-deleted task with the same title already sits on its target day. "Show done (N)" counts done tasks the grid actually hides: those dated in the visible week, plus the backlog.

**Files:**
- Create: `src/lib/week-tasks.ts`
- Modify: `src/store.ts` — `copyLastWeekTasks`, and the `date-fns` import at line 2
- Modify: `src/components/WeekHeader.tsx:175-193` and `:266`
- Test: `tests/week-tasks.test.mjs` (create)

**Interfaces:**
- Produces in `src/lib/week-tasks.ts`:
  - `type CopyPlanItem = { source: Task; targetDate: string }`
  - `planCopyLastWeek(tasks: Task[], currentWeekStart: Date): CopyPlanItem[]`
  - `countHiddenDone(tasks: Task[], weekStart: Date): number`
- `copyLastWeekTasks` keeps returning `Promise<number>`, now the number actually created.

- [ ] **Step 1: Write the failing test**

Create `tests/week-tasks.test.mjs`:

```js
process.env.TZ = 'Europe/Budapest'

import assert from 'node:assert/strict'
import test from 'node:test'
import { countHiddenDone, planCopyLastWeek } from '../src/lib/week-tasks.ts'

const WEEK = new Date(2026, 11, 7) // Monday 2026-12-07; previous week starts 2026-11-30
const task = (id, date, overrides = {}) => ({
  id, title: id, date, done: false, order: 1, deleted_at: null, ...overrides,
})
const plan = (tasks) => planCopyLastWeek(tasks, WEEK).map(({ source, targetDate }) => [source.id, targetDate])

test('copies undone previous-week tasks onto the same weekday, in day then order', () => {
  const tasks = [
    task('wed', '2026-12-02'),
    task('mon-2', '2026-11-30', { order: 2 }),
    task('mon-1', '2026-11-30', { order: 1 }),
    task('done', '2026-12-01', { done: true }),
    task('backlog', null),
  ]
  assert.deepEqual(plan(tasks), [['mon-1', '2026-12-07'], ['mon-2', '2026-12-07'], ['wed', '2026-12-09']])
})

test('a second copy plans nothing', () => {
  const tasks = [task('a', '2026-11-30', { title: 'Email' }), task('copy', '2026-12-07', { title: 'Email' })]
  assert.deepEqual(plan(tasks), [])
})

test('a deleted copy does not block copying again', () => {
  const tasks = [
    task('a', '2026-11-30', { title: 'Email' }),
    task('copy', '2026-12-07', { title: 'Email', deleted_at: '2026-12-07T09:00:00Z' }),
  ]
  assert.deepEqual(plan(tasks), [['a', '2026-12-07']])
})

test('countHiddenDone counts done tasks in the visible week and the backlog only', () => {
  const tasks = [
    task('week-done', '2026-12-08', { done: true }),
    task('backlog-done', null, { done: true }),
    task('week-open', '2026-12-09'),
    task('old-done', '2026-11-30', { done: true }),
    task('next-done', '2026-12-14', { done: true }),
  ]
  assert.equal(countHiddenDone(tasks, WEEK), 2)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/week-tasks.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/lib/week-tasks.ts`.

- [ ] **Step 3: Write `src/lib/week-tasks.ts`**

```ts
import { subWeeks } from 'date-fns'
import { formatDate, getWeekDays } from '../dates.ts'
import type { Task } from '../types'

export type CopyPlanItem = { source: Task; targetDate: string }

function weekDateKeys(weekStart: Date): string[] {
  return getWeekDays(weekStart).map(formatDate)
}

const slotKey = (date: string, title: string) => `${date}\u0000${title}`

/** Undone tasks from last week mapped onto the same weekday, minus ones already copied. */
export function planCopyLastWeek(tasks: Task[], currentWeekStart: Date): CopyPlanItem[] {
  const previousDays = weekDateKeys(subWeeks(currentWeekStart, 1))
  const currentDays = weekDateKeys(currentWeekStart)
  const occupied = new Set(
    tasks
      .filter(t => t.date !== null && t.deleted_at === null)
      .map(t => slotKey(t.date as string, t.title)),
  )

  return tasks
    .filter(t => t.date !== null && previousDays.includes(t.date) && !t.done)
    .sort((a, b) => (a.date === b.date ? a.order - b.order : (a.date as string).localeCompare(b.date as string)))
    .map(source => ({ source, targetDate: currentDays[previousDays.indexOf(source.date as string)] }))
    .filter(item => !occupied.has(slotKey(item.targetDate, item.source.title)))
}

/** Done tasks that "Hide done" removes from view: the visible week plus the backlog. */
export function countHiddenDone(tasks: Task[], weekStart: Date): number {
  const keys = new Set(weekDateKeys(weekStart))
  return tasks.filter(t => t.done && (t.date === null || keys.has(t.date))).length
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/week-tasks.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Wire the store and header**

`src/store.ts`: delete line 2, `import { subWeeks } from 'date-fns'` (`copyLastWeekTasks` was its only user), add `import { planCopyLastWeek } from './lib/week-tasks'`, and replace the `copyLastWeekTasks` action with:

```ts
  copyLastWeekTasks: async () => {
    const plan = planCopyLastWeek(get().tasks, get().currentWeekStart)
    let created = 0
    for (const { source, targetDate } of plan) {
      const task = await get().addTask(source.title, targetDate, getTaskCarryoverOptions(source, {
        recurrence: null,
        due_time: null,
        silent: true,
      }))
      if (task) created += 1
    }
    return created
  },
```

`src/components/WeekHeader.tsx`:
- add `import { countHiddenDone, planCopyLastWeek } from "../lib/week-tasks";`
- delete `const doneCount = useStore((s) => s.tasks.filter((t) => t.done).length);`
- replace the block from `const previousWeekStart = prevWeek(currentWeekStart);` to the end of the `previousUndoneCount` statement with:
  ```tsx
  const doneCount = countHiddenDone(tasks, currentWeekStart);
  const copyableCount = planCopyLastWeek(tasks, currentWeekStart).length;
  const today = formatDate(new Date());
  const visibleWeekIncludesToday = getWeekDays(currentWeekStart)
    .map(formatDate)
    .includes(today);
  ```
- replace the two remaining `previousUndoneCount` references (`copyLastWeekDisabled` and `getCopyLastWeekTitle(...)` at line 266) with `copyableCount`.

- [ ] **Step 6: Verify**

Run: `rtk npm run test:all`
Expected: lint clean, tsc clean, all tests pass.

- [ ] **Step 7: Commit**

```bash
rtk git add src/lib/week-tasks.ts src/store.ts src/components/WeekHeader.tsx tests/week-tasks.test.mjs
rtk git commit -m "fix: make copy-last-week idempotent and scope the done count"
```

---

### Task 8: Title and note edits cancel reliably and never delete silently (F13, F14)

Each edit ends exactly once, whether by Enter, Escape, or the blur that follows (including blur from the input unmounting or the popover closing). Clearing a title now asks before deleting, matching the Backspace shortcut. An unchanged title no longer sends a write.

**Files:**
- Create: `src/lib/inline-edit.ts`
- Modify: `src/components/TaskRow.tsx` (imports; the `handleSave`, `handleKeyDown`, `handleNoteSave`, `handleNoteKeyDown` handlers; the title input; both note inputs)
- Test: `tests/inline-edit.test.mjs` (create)

**Interfaces:**
- Produces in `src/lib/inline-edit.ts`:
  - `type TitleCommit = { kind: 'noop' } | { kind: 'update'; title: string } | { kind: 'delete' }`
  - `resolveTitleCommit(original: string, draft: string): TitleCommit`
  - `createEditGate(): { open(): void; close(): boolean }`

- [ ] **Step 1: Write the failing test**

Create `tests/inline-edit.test.mjs`:

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { createEditGate, resolveTitleCommit } from '../src/lib/inline-edit.ts'

test('a cleared title asks for deletion', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', '   '), { kind: 'delete' })
})

test('an unchanged title (after trimming) sends no write', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', '  Buy milk '), { kind: 'noop' })
})

test('a changed title is trimmed and saved', () => {
  assert.deepEqual(resolveTitleCommit('Buy milk', ' Buy oat milk '), { kind: 'update', title: 'Buy oat milk' })
})

test('the gate lets an edit end exactly once', () => {
  const gate = createEditGate()
  assert.equal(gate.close(), false, 'nothing to end before the edit starts')
  gate.open()
  assert.equal(gate.close(), true, 'Enter or Escape ends the edit')
  assert.equal(gate.close(), false, 'the blur that follows is ignored')
  gate.open()
  gate.open()
  assert.equal(gate.close(), true)
  assert.equal(gate.close(), false)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/inline-edit.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/lib/inline-edit.ts`.

- [ ] **Step 3: Write `src/lib/inline-edit.ts`**

```ts
export type TitleCommit =
  | { kind: 'noop' }
  | { kind: 'update'; title: string }
  | { kind: 'delete' }

export function resolveTitleCommit(original: string, draft: string): TitleCommit {
  const title = draft.trim()
  if (!title) return { kind: 'delete' }
  if (title === original) return { kind: 'noop' }
  return { kind: 'update', title }
}

/**
 * Ends an inline edit exactly once. Enter and Escape close the gate; the blur
 * that follows (when the input unmounts or its popover closes) then finds it
 * closed and does nothing, so Escape can never be overridden by a blur-save.
 */
export function createEditGate() {
  let isOpen = false
  return {
    open() {
      isOpen = true
    },
    close(): boolean {
      if (!isOpen) return false
      isOpen = false
      return true
    },
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/inline-edit.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Wire `TaskRow.tsx`**

Add the import:

```tsx
import { createEditGate, resolveTitleCommit } from "../lib/inline-edit";
```

After the existing `useState` declarations at the top of `TaskRow`, add:

```tsx
  const [titleGate] = useState(createEditGate);
  const [noteGate] = useState(createEditGate);
```

Replace `handleSave` and `handleKeyDown`:

```tsx
  const handleSave = () => {
    if (!titleGate.close()) return;
    setIsEditing(false);
    const commit = resolveTitleCommit(task.title, editTitle);
    if (commit.kind === "update") updateTask(task.id, { title: commit.title });
    if (commit.kind === "delete") {
      if (window.confirm("Delete this task?")) deleteTask(task.id);
      else setEditTitle(task.title);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSave();
    if (e.key === "Escape") {
      titleGate.close();
      setEditTitle(task.title);
      setIsEditing(false);
    }
  };
```

In `handleNoteSave`, add as the first line of the function body:

```tsx
    if (!noteGate.close()) return;
```

(Keep the existing `if (trimmed === (task.note ?? ""))` check unchanged; `tests/taskrow-note-menu.test.mjs` asserts on it.)

In `handleNoteKeyDown`'s Escape branch, add `noteGate.close();` as its first statement.

On the title `<input ref={inputRef} ...>`, add:

```tsx
            onFocus={() => titleGate.open()}
```

On **both** note inputs (the inline one with `ref={noteInputRef}` and the popover one with `name="task-settings-note"`), add `onFocus` and open the gate in `onChange`:

```tsx
                  onFocus={() => noteGate.open()}
                  onChange={(e) => {
                    noteGate.open();
                    setEditNote(e.target.value);
                  }}
```

(The `onChange` reopen lets typing after Escape in the still-open popover save on the next blur.)

- [ ] **Step 6: Verify**

Run: `rtk npm run test:all`
Expected: lint clean, tsc clean, all tests pass, including the existing `taskrow-note-menu` and `taskrow-popover-menu` tests.

- [ ] **Step 7: Commit**

```bash
rtk git add src/lib/inline-edit.ts src/components/TaskRow.tsx tests/inline-edit.test.mjs
rtk git commit -m "fix: make edit cancel deterministic and confirm before clearing a title deletes"
```

---

### Task 9: Full verification, manual checks, and migration rollout

**Files:** none changed unless a check fails.

- [ ] **Step 1: Automated gates**

Run: `rtk npm run test:all`
Expected: lint clean, tsc clean, all tests pass (Postgres tests skipped).

Run: `WEEKLIE_PG_TEST=1 rtk npm test`
Expected: all pass, including `schema-replay` and the existing `habit-rpc` integration test.

Run: `rtk npm run build`
Expected: build succeeds.

- [ ] **Step 2: Manual browser checks** (`rtk npm run dev`, signed in to a **non-production** Supabase project, or production only with the user's OK)

1. **F1:** Create a one-off task dated yesterday and a daily habit whose occurrence yesterday is left undone. Reload. The one-off task moved to today with a "moved" toast; the habit shows exactly one occurrence today.
2. **F5/F6:** Open the weekly review. "N of M" never exceeds M. Reopen a completed task: the count drops. Click **Next wk** on a slipped task, then navigate forward one week: it's at the top of Monday. **Backlog** puts it at the top of the backlog.
3. **F7:** With DevTools → Network → Offline, click **Done** in the review: it stays open and shows "Couldn't save your review". Back online, Done closes it.
4. **F8:** Set an intention on a week you haven't reviewed. The next week's review streak is not extended by it.
5. **F9:** Offline, rename task A; online, rename task B before A's request fails. A reverts and B keeps its new name.
6. **F11/F12:** Click **Copy last week** twice: the second click copies nothing and the button disables. With **Hide done** on, the count matches the done tasks visible this week plus the backlog.
7. **F13/F14:** Edit a title, press Escape: unchanged, in Chrome and Safari. Clear a title and press Enter: a confirm appears; Cancel restores the title. In the task popover, edit the note and press Escape: the note is unchanged after the popover closes.

- [ ] **Step 3: Migration rollout — ask the user first**

Ask the user before applying anything to the hosted project. Apply, in order, through the same route as previous migrations (Supabase SQL editor or `supabase db push`):

1. `supabase/migrations/20261207000000_review_completion_marker.sql`
2. `supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql`

Both are safe to re-run. Then deploy the frontend.

Deploy order matters: if the frontend ships before the migration, every review save fails (unknown column `reviewed_at`) and shows the error banner.

Then re-run the backfill once the new build has rolled out (for example a day later). Installed PWA copies keep the old bundle until their service worker updates, and reviews saved from an old bundle after the migration get `reviewed_at = null`, so they would not count toward the streak. Run the backfill `update public.week_reviews ...` statement from `20261207000000_review_completion_marker.sql` once more. It is idempotent.

- [ ] **Step 4: Finish the branch**

Use superpowers:finishing-a-development-branch.

## Out of scope

- **Cleaning up duplicates that already exist.** Task 1 stops new ones. Existing duplicates of a recurring or habit task on the same day can be listed with:
  ```sql
  select date, title, count(*) from public.tasks
  where deleted_at is null and not done and date is not null
  group by date, title having count(*) > 1 order by date desc;
  ```
  Review that list before deleting anything.
- Review items that are improvements, not bugs: windowed loading of tasks and events, lazy task popovers, refreshing on focus and after midnight, batched rollover RPC, `(select auth.uid())` in older RLS policies, user-visible error toasts, a stronger unlock code, and push reminders.
