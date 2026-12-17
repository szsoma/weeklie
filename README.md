# Weekly

A calm planner for one week at a time. Type a task in plain words, drag it to the day that suits, decide what happens to anything unfinished, and wrap up the week when it ends.

## Features

**Layout**
- **Week board** (1024 px and wider): all seven days on one screen, with Saturday above Sunday and a Backlog button beside the input bar.
- **Week list** (phone and tablet): one scrolling list that starts with today.

**Adding tasks**
- **Input bar**: one bar at the bottom of every screen. Days and times at the start or end of the text are read as you type, as in `gym fri 7am`, `tomorrow pay rent` or `renew passport later`. Times like `@12:30` work anywhere. The bar shows where the task will go; **×** keeps the words in the title.

**Day to day**
- **Still open from earlier**: unfinished tasks wait at the top of today until you choose **Today**, **Backlog** or **×**. Nothing moves by itself. Missed repeating tasks stay on their own day.
- **Task details**: note, day, time, repeat, important and delete, beside the task on the board and in place on the phone.
- **Important**: one mark instead of colors. It is stored as `color = 'red'`; other colors from older versions are kept in the database but not shown.
- **Repeating tasks**: daily, weekdays, weekends, weekly, every two weeks, monthly, yearly or custom; each week gets its own copies.
- **Reminders**: a task with a time sends a browser notification on its day, with a **Mark done** action. A task still waiting from an earlier day does not remind until you move it to today.
- **Print week**: prints the week you are viewing from the menu, as an A4 landscape table with a checkbox for every task.

**Ending the week**
- **Wrap up**: what got done, where the rest goes, a short note, then the next week.

**Keyboard**: `N` or `Cmd/Ctrl + K` adds a task, `B` opens the backlog, `/` searches it, `T` goes to today, `?` lists the rest.

Try it without an account at `/demo`. Demo data stays in your browser.

## Stack

- **React 19** + **Vite** + **TypeScript**
- **Tailwind CSS v4** (color tokens in `src/index.css`, light and dark)
- **Zustand** for state
- **@dnd-kit** for drag-and-drop reordering
- **Supabase** for the existing owner account and planner data
- **vite-plugin-pwa** (`injectManifest`) for installable PWA support and a custom service worker that bridges notification taps
- Web Audio API for subtle interaction chimes; Notifications API for due-time reminders

## Getting started

```bash
cp .env.example .env
npm install
npm run dev
```

Set the Supabase URL, publishable key, and `VITE_OWNER_EMAIL` in `.env` before starting the app. Use the email of the existing Supabase account that owns the planner data. Open the printed local URL and enter that account's PIN code to unlock the device — the PIN is the account's password, a memorable 6+ digit numeric code. The email is included in the frontend build; keep the PIN out of `.env` and enter it only in the unlock screen. Each device remembers its own Supabase session. Use **Forget this device** to clear only that device's session.

## Scripts

| Command           | Description                          |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Start the Vite dev server with HMR   |
| `npm run build`   | Type-check (`tsc -b`) and build      |
| `npm run preview` | Preview the production build locally |
| `npm run lint`    | Run ESLint                           |

Component tests live under `tests/` and run on Node's built-in test runner: `npm test` for all of them, `npm run test:all` to include lint and type checks.

## Project structure

```
src/
├── components/      # UI: WeekBoard (desktop) and WeekFlow (phone), TaskRow,
│                    #     TaskDetails, OpenEarlier, CaptureBar, BacklogPopover,
│                    #     WrapUp, WeekHeader, dialogs
├── hooks/           # React hooks (useWeekSections, useTaskDrag, useToday,
│                    #              useIsBoard, useGlobalShortcuts, …)
├── lib/             # Pure helpers (capture-parse, open-earlier, week-sections,
│                    #     wrap-up, drop-target, reorder, reminders, habits, …)
├── store.ts         # Zustand store: tasks, events, reviews, actions
├── dates.ts         # Date/week helpers
├── sw.ts            # Service worker — precaching + notification-click bridge
├── types.ts         # Shared TypeScript types
└── index.css        # Theme tokens + base styles
```

`supabase/schema.sql` is the reference schema. Weekly 2.0 adds nullable `recurrence`, `note`, and `due_time` columns on `tasks` and an `intention` column on `week_reviews`; apply the same `alter table … add column if not exists` statements to your Supabase project before deploying.

**Required before deploying this frontend:** apply `supabase/migrations/20261208000000_remove_sharing_and_legacy_recurrence.sql`. It drops week sharing and converts any old Daily/Weekly repeating tasks into habits; without it those tasks stop repeating.

**Also required:** apply `supabase/migrations/20260816000000_widen_task_order.sql` (`alter table public.tasks alter column "order" type double precision`) to your Supabase project. Drag-to-reorder now persists fractional order values (e.g. `1.5`) between existing rows. If the column is still `integer` when the new frontend ships, PostgREST rejects those writes with a 400 on any mid-column drop and the optimistic reorder silently reverts.

**Also required before deploying the habit integrity changes:** apply `supabase/migrations/20261005000000_habit_integrity.sql` to the same Supabase project. It adds authenticated database functions that atomically create generated tasks and habit instances, and remove a habit with its future generated tasks. The frontend calls these functions; habit generation and removal will fail until the migration is applied. The migration preserves existing rows.

Apply `supabase/migrations/20261005010000_harden_habit_rpc_execute.sql` immediately afterward to remove Supabase's default anonymous execute grants on those functions.

## Notes

- Planner data loads only for the configured existing Supabase account. Public read-only week links remain available without unlocking.
- Recurring instances are generated on app load and when navigating into a week whose next occurrence is missing.
- Reminders fire reliably while the app (or installed PWA) is open; background delivery depends on the platform keeping the service worker active.
- The input bar understands English day and time words only.
