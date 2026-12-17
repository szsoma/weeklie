# Accounts and public demo: design

Date: 2026-12-17

**Changed the same day:** accounts use Google sign-in only. The email and password
parts of sections 3 to 5 no longer apply; the README has the current launch steps.

## Goal

Anyone can create a Weekly account with a private planner. Signed-out visitors
land on the full app running as a limited demo, with Sign in at the top right.

## Decisions

- Open sign-up with email and password. The PIN is removed.
- Supabase stays the only backend. No Edge Functions and no table changes.
- The demo moves from `/demo` to `/`. It allows 3 tasks per planner day and no
  printing of the week.
- First version includes password reset, password change and account deletion.

Out of scope: social login, magic links, sharing, importing demo tasks into an
account, sign-out of all devices, paid plans.

## 1. Routes and modes

The mode is chosen once, when the page loads. Anything that changes it does a
full page load, so demo and account data never share a running app.

| URL | Signed out | Signed in |
|---|---|---|
| `/` | Demo | Own planner |
| `/login` | Auth screen | Redirect to `/` |
| `/demo` | Redirect to `/` | Redirect to `/` |

A pure function, `resolveMode({ pathname, hash, hasStoredSession })`, in
`src/lib/app-mode.ts` returns `'demo'` or `'account'`:

- `/login` is always `account`.
- A Supabase auth redirect in the hash is `account` on any path.
- A stored Supabase session is `account`.
- Everything else is `demo`.

`src/lib/supabase.ts` uses it to choose between `demoClient` and the real
client. The stored session is found under Supabase's default storage key, which
is also passed to `createClient` explicitly so the two cannot drift. Keeping the
default key means existing devices stay signed in. If browser storage is
unavailable, the result is `demo`.

Session loss in account mode:

- The user signs out: load `/`, which shows the demo.
- The session expires or ends elsewhere: go to `/login`, never to the demo, so
  it does not look as if tasks vanished.
- The session cannot be refreshed because the network is down: show "Could not
  connect" with a Retry button. Do not treat this as signed out.

If another tab signs in to a different account, the page reloads so two accounts'
data never mix.

Missing Supabase environment variables no longer crash the demo. `/login` shows
a configuration error instead.

## 2. Demo

**Header.** In demo mode a Sign in button sits at the far right on board and
mobile layouts, linking to `/login`. It must fit at 320px width, so
phones get a slim row above the header with the logo and the button.

**Task limit.** A new task is refused when its target day already holds 3
non-deleted tasks that are not samples. The backlog counts as one day.

- Seeded samples get ids starting with `sample-` and never count. The demo
  storage key moves to v4 so older demos are reseeded.
- Done tasks, tasks moved in and repeats on that day count.
- Only adding from the capture bar is refused. Moving, undoing a delete and
  repeats are never blocked.
- The rule is a pure function in `src/lib/demo-limits.ts`, checked by the capture
  bar before it clears the text. It is the only place that adds tasks.
- On refusal the typed text stays in the capture bar and a toast reads "The demo
  holds 3 tasks a day" (or "3 backlog tasks") with a Sign in action.

**Print.** "Print week" shows a toast, "Sign in to print your week", with a Sign
in action. `PrintWeek` is not rendered in the demo. Browser printing cannot be
blocked, so Cmd+P prints a one-line "Sign in to print your week" page.

The limits run in the browser and are a prompt to sign up, not a security
control. They never apply to accounts.

## 3. Accounts

**Auth screen (`/login`)** has these forms:

- Sign in: email and password.
- Create account: email and password of at least 8 characters. Success shows
  "Check your email to confirm your account".
- Signing in before confirming the email sends a new confirmation link.
- Forgot password: always shows the same neutral message, so it does not reveal
  whether an account exists.
- New password: shown after following a reset link.

Confirmation and reset emails return to `/login`. Expired links show their error
there. The screen keeps its current look and links back to the demo. Fields use
the right `autocomplete` values for password managers.

**Menu, signed in:**

- Change password: asks for the current and new password, and checks the current
  one by signing in again.
- Sign out: this device only. Replaces "Forget this device".
- Delete account: opens a dialog that requires typing the account email.

In the demo, the menu keeps "Reset demo data" and shows none of these.

**Deletion.** A migration adds `public.delete_my_account()`: `security definer`,
empty `search_path`, no arguments. It raises an error when `auth.uid()` is null
and otherwise deletes that one row from `auth.users`. Execute is revoked from
`public` and `anon` and granted to `authenticated`. Every table's `user_id`
already cascades. On success the app clears the local session and loads `/`. On
failure the dialog stays open with an error and nothing is deleted.

**Removed:** `src/lib/owner-access.ts`, the PIN helpers, `VITE_OWNER_EMAIL` and
the wrong-account sign-out. `readAuthRedirect` moves to its own file.

**Data isolation** relies on the existing `user_id = auth.uid()` policies. No
client-side filter is added.

## 4. Testing

Automated:

- `resolveMode` for every row above, including auth hashes and blocked storage.
- Demo limit: samples, deleted tasks, backlog, fourth task, and no limit for
  accounts.
- Print is refused in the demo and works for accounts.
- Auth forms: validation, neutral messages and redirect URLs.
- Migration: replays cleanly, anon cannot execute, and deleting one user leaves
  another user's rows intact.
- PIN and owner tests are replaced. `store-planning.test.mjs` moves off `/demo`.

Manual, with two throwaway accounts on the live project: sign up, confirm, reset
and change password; confirm neither account can read or change the other's rows;
delete one and confirm the other is intact.

README, `.env.example` and in-app copy that mentions the PIN, the owner account
or `/demo` are updated.

## 5. Launch order

1. Compare the live database's policies with `supabase/schema.sql`.
2. Connect an SMTP provider in Supabase. The built-in sender allows 2 emails an
   hour and only delivers to the project's team.
3. In Supabase, add `/login` to the allowed redirect URLs, require email
   confirmation and set the minimum password length to 8.
4. Apply the migration, then deploy the frontend with public sign-up still off.
5. The owner sets a strong password through Forgot password. The current
   password is a 4-digit PIN behind a prefix that ships in public code.
6. Enable public sign-up and run the manual checks.

Sign-up must not open before step 5 is done. Moving to Supabase Pro is
recommended before real users rely on Weekly, because Free has no automatic
backups.

## Risks

- Deleting from `auth.users` inside a database function is a known pattern but
  has not been tested on this project. If it fails, use an Edge Function.
- Open sign-up can attract bots. Email confirmation limits this; CAPTCHA can be
  added later in Supabase if needed.
