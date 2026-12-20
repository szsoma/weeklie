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

**Starting the week**
- **Plan**: one line on what matters most (shown at the top of the week), how full each day is, and backlog tasks given a day. `P`, the **Plan** button, or **Save and plan next week** in Wrap up.
- **Your calendar**: paste a calendar's .ics link under **Show your calendar**. Events show read-only above each day's tasks. The link stays in this browser; `api/ics.ts` fetches the feed for signed-in users, because calendar providers don't allow browsers to fetch it directly (no CORS).

**Ending the week**
- **Wrap up**: what got done, where the rest goes, a short note, then the next week.
- **Past weeks**: every planned or wrapped-up week, with its aim, totals and note.

**Installing**
- **Install app**: the browser's install prompt where there is one, and Home Screen steps on iPhone and iPad, where reminders need it. Reminders are scheduled in the open page, so they only fire while Weekly is open or still running in the background.

**Keyboard**: `N` or `Cmd/Ctrl + K` adds a task, `B` opens the backlog, `/` searches it, `T` goes to today, `?` lists the rest.

Signed-out visitors get a demo at `/`: 3 tasks per day, no printing, no calendar, and data that stays in their browser.

`/tweek-alternative` is a comparison page, written in `docs/pages/tweek-alternative.md` and built like the legal pages. Its Tweek facts were checked on 18 December 2026; check them again before changing the page.

## Stack

- **React 19** + **Vite** + **TypeScript**
- **Tailwind CSS v4** (color tokens in `src/index.css`, light and dark), with the project's own UI kit in `src/ui`
- **Zustand** for state
- **@dnd-kit** for drag-and-drop reordering
- **Supabase** for accounts (Google sign-in) and planner data
- **vite-plugin-pwa** (`injectManifest`) for installable PWA support and a custom service worker that bridges notification taps
- Web Audio API for subtle interaction chimes; Notifications API for due-time reminders

## Getting started

```bash
cp .env.example .env
npm install
npm run dev
```

Set the Supabase URL and publishable key in `.env`. Without them the demo still works, but sign-in does not. The calendar function `api/ics.ts` reads the same two variables (or `SUPABASE_URL` and `SUPABASE_ANON_KEY`) to check the caller's session; `npm run dev` serves it too.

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
├── ui/              # UI kit: Button, Field, Dialog, Popover, … (see src/ui/README.md;
│                    #     gallery at /ui in dev)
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

**Also required before deploying accounts:** apply `supabase/migrations/20261217000000_delete_my_account.sql`. It adds the function behind **Delete account**; without it, deleting an account fails.

**Also required for the privacy policy:** apply `supabase/migrations/20261217010000_purge_deleted_tasks.sql`. It erases deleted tasks within 30 days, through a daily `pg_cron` job.

## Privacy and terms

`/privacy` and `/terms` are plain HTML pages built from `docs/legal/*.md` (see `legal-pages.ts`). Update the text there when Weekly stores something new or uses another provider. A leftover `[BLANK]` stops the build.

## Launching accounts

1. Compare the live database's policies with `supabase/schema.sql`.
2. In Google Cloud Console, create a web OAuth client with the redirect URI
   `https://<project-ref>.supabase.co/auth/v1/callback`, and publish the consent
   screen so it is not limited to test users.
3. In Supabase, turn on Google with that client ID and secret, and allow
   `/login` as a redirect URL. Keep new sign-ups off.
4. Apply the migrations above.
5. An existing email account keeps its planner if its email is changed to the
   owner's Google address before their first Google sign-in: Supabase links the
   two. Do this together with the deploy.
6. Deploy, sign in with Google and check the planner is intact. Then turn off
   email sign-in in Supabase.
7. Turn on new sign-ups and test with a second Google account.

Moving to Supabase Pro is recommended before real users rely on Weekly, because
Free has no automatic backups.

## Notes

- Row-level security gives each account access to its own rows only.
- Recurring instances are generated on app load and when navigating into a week whose next occurrence is missing.
- Reminders fire reliably while the app (or installed PWA) is open; background delivery depends on the platform keeping the service worker active.
- The input bar understands English day and time words only.
