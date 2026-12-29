# Weekly

A calm planner for one week at a time. Type a task in plain words, give the week one focus, drag tasks to the days that suit, decide what happens to anything unfinished, and wrap up the week when it ends.

## Features

**Layout**
- **Week board** (1024 px and wider): all seven days on one screen, with Saturday above Sunday and a Backlog button beside the input bar.
- **Week list** (phone and tablet): one scrolling list that starts with today.

**Adding tasks**
- **Input bar**: one bar at the bottom of every screen. Days and times at the start or end of the text are read as you type, as in `gym fri 7am`, `tomorrow pay rent` or `renew passport later`. `@fri`, `@tomorrow`, `@next-week`, `@later` and times like `@12:30` work anywhere. The bar shows where the task will go; **×** keeps the words in the title.
- **Important and notes**: a lone `!` marks the task important; text after ` // ` becomes its note, as in `call Anna fri ! // ask about the invoice`.
- **Paste a list**: several lines pasted into the empty bar become one task each (up to 50). Bullets, numbers and checkboxes are removed; one Undo removes them all.
- **Tags**: `#acme` anywhere in the text tags the task (stored lower case in `tasks.tags`). Tags show in the task row, can be edited in Task details, and **Show only** or `/tag acme` dims every other task until `Esc` or the header pill clears it.
- **Length**: `=0.5h`, `=45m`, `=1h30` or `=1:30` anywhere in the text sets how long a task should take (up to 24h); a bare number is minutes. Task details has a **Length** section to change it. The row shows it faintly at the right of the title. Stored in `tasks.estimate_minutes`.
- **Repeats as you type**: a task ending in `every day`, `every weekday`, `every weekend`, `every week`, `every other week`, `every 2 weeks`, `every month`, `every year` or a weekday list (`every mon wed`) is saved as a repeating task.
- **Slash commands**: `/` at the start of the bar lists commands: `/this week`, `/next week`, `/last week`, `/backlog`, `/plan`, `/wrap up`, `/stats`, `/print`, `/focus <text>`, `/tag <name>`, `/shortcuts`. Arrows choose, Tab completes, Enter runs. A leading space adds the text as a task instead.

**Day to day**
- **Unfinished tasks stay put**: a task you don't tick stays on its day, and you can tick it later. Nothing moves by itself. On a phone, **Earlier this week** unfolds while something in it is unfinished.
- **Task details**: note, day, time, repeat, important, duplicate and delete, beside the task on the board and in place on the phone.
- **Important**: one mark instead of colors. It is stored as `color = 'red'`; other colors from older versions are kept in the database but not shown.
- **Repeating tasks**: daily, weekdays, weekends, weekly, every two weeks, monthly, yearly or custom; each week gets its own copies.
- **Reminders**: a task with a time sends a browser notification on its day, with a **Mark done** action. A task left on an earlier day does not remind until you move it to today.
- **Print week**: prints the week you are viewing from the menu, as one A4 landscape page with a checkbox for every task. Busy weeks print in smaller text.

**Starting the week**
- **Week focus**: one line under the week's title for what matters most, stored in `week_reviews.intention`. Click it to change it, or use `/focus`.

- **Plan mode**: goes through the tasks left unfinished on earlier days, then the backlog, one at a time: `1`–`7` sends it to a day, `B` keeps it in the backlog, `S` skips, `X` lets it go (with Undo). Opens with `P`, the **Plan** button, `/plan`, or **Save and plan next week** in wrap-up.

- **Your calendar**: paste a calendar's .ics link under **Show your calendar**. Events show read-only above each day's tasks. The link stays in this browser; `api/ics.ts` fetches the feed for signed-in users, because calendar providers don't allow browsers to fetch it directly (no CORS).

**Ending the week**
- **Wrap up**: what got done, where the rest goes, a short note, next week's focus, then the next week.
- **Past weeks**: every planned or wrapped-up week, with its focus, totals and note.

**Installing**
- **Install app**: the browser's install prompt where there is one, and Home Screen steps on iPhone and iPad, where reminders need it. Reminders are scheduled in the open page, so they only fire while Weekly is open or still running in the background.

**Looking back**
- **Stats** (menu or `/stats`): done over planned for the last 12 weeks, open tasks moved twice or more (with **Plan it**, **Backlog**, **Let go**), done per weekday, a year grid, done per tag, and every week's focus and wrap-up note. Ended weeks come from `week_stats`, then from finished wrap-ups; with fewer than three weeks on record only the list and the notes show. The demo seeds ten past weeks so the screen has something to show.

**Keyboard** (the full list is in `src/lib/shortcuts.ts` and behind `?`):

| Keys | Action |
| --- | --- |
| `N` or `Cmd/Ctrl + K` | Add a task |
| `B` / `/` | Open the backlog / find in it |
| `T` | Go to today |
| `,` / `.` (or `[` / `]`) | Previous / next week (`,` and `.` need no AltGr on German, Hungarian or French layouts) |
| `1`–`7` | Go to Monday–Sunday; on a selected task, move it there |
| `I` | Mark the selected task important |
| `E` or `F2` | Rename the selected task |
| `D` | Duplicate the selected task (the copy goes right below it) |
| `W` | Wrap up the week |
| `P` | Plan the week one task at a time |
| `Cmd/Ctrl + Z` | Undo the last change that offered Undo |
| Arrows, `Enter`, `Space`, `Shift + ←/→`, `Backspace` or `Delete`, `Esc` | Move, open, mark done, move a day, delete, close |

Buttons with a key show it in their tooltip.

Shortcuts follow the character a key types, so they work on QWERTZ, AZERTY and other Latin layouts (Shift is allowed: AZERTY types digits and `.` with it). On non-Latin layouts such as Russian or Greek, letter shortcuts use the key's position instead (`src/lib/shortcut-key.ts`).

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

Component tests live under `tests/` and run on Node's built-in test runner: `npm test` for all of them, `npm run test:all` to include lint and type checks. The database tests are skipped unless `WEEKLIE_PG_TEST=1` is set and `psql` reaches a local Postgres 17 as a superuser (`PGHOST`, `PGUSER`); each one makes and removes a database of its own.

GitHub runs lint, every test and the build for each pull request (`.github/workflows/check.yml`). A push to `main` runs the same checks and then updates `master`, the production branch.

## Project structure

```
src/
├── components/      # UI: WeekBoard (desktop) and WeekFlow (phone), TaskRow,
│                    #     TaskDetails, DecisionList, CaptureBar, BacklogPopover,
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

**Deploy order for this release.** Apply these in the Supabase SQL editor, in this order, then deploy the frontend:

1. `supabase/migrations/20261208000000_remove_sharing_and_legacy_recurrence.sql`, if it is not applied yet (see above).
2. `supabase/migrations/20261221000000_task_tags.sql` adds `tasks.tags`. The app sends the column only for tasks that have tags, so without it plain tasks still save, but adding or editing tags fails.
3. `supabase/migrations/20261221010000_week_stats.sql` adds `week_stats` (weekly counts, no titles), the `rollup_week_stats()` function and a daily `pg_cron` job at 03:07 UTC that freezes each ended week. The first run fills in every past week. If `pg_cron` is not available, the job is skipped: run `select public.rollup_week_stats()` yourself, or Stats falls back to wrap-up totals.
4. `supabase/migrations/20261221020000_beta_fixes.sql` keeps the tags on copies of a repeating task, stops one impossible date from ending everyone's weekly counts, erases the tags of deleted tasks, and tightens access.
5. `supabase/migrations/20261221030000_limits.sql` limits what an account can store: real dates, and texts and lists of a sensible size. If it stops with "is violated by some row", the message names the rule that an existing row breaks. Fix that row and run it again.
6. `supabase/migrations/20261227000000_task_estimate.sql` adds `tasks.estimate_minutes` and keeps the estimate on copies of a repeating task. Without it tasks still save, but setting a length fails.

**Also required for the privacy policy:** apply `supabase/migrations/20261217010000_purge_deleted_tasks.sql`. It erases deleted tasks within 30 days, through a daily `pg_cron` job.

## Privacy and terms

`/privacy` and `/terms` are plain HTML pages built from `docs/legal/*.md` (see `legal-pages.ts`). Update the text there when Weekly stores something new or uses another provider. A leftover `[BLANK]` stops the build.

## Launching accounts

1. Compare the live database's policies with `supabase/schema.sql`. In the SQL editor:
   `select tablename, policyname, cmd, qual, with_check from pg_policies where schemaname = 'public';`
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
- `vercel.json` lets the page load scripts, styles, images and data only from this site and Supabase (a Content-Security-Policy). A new outside service needs its address there. Inline scripts don't run: put them in a file, like `public/theme.js`.
- Recurring instances are generated on app load and when navigating into a week whose next occurrence is missing.
- Reminders fire reliably while the app (or installed PWA) is open; background delivery depends on the platform keeping the service worker active.
- The input bar understands English day and time words only.
