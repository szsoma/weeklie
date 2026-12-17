# Accounts and Public Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let anyone create a Weekly account with a private planner, and show signed-out visitors the full app as a limited demo at `/`.

**Architecture:** The page picks demo or account mode once at load, from the URL and the stored Supabase session. Demo mode uses the existing in-browser `demoClient`; account mode uses Supabase Auth with the existing row-level security. Account deletion is one `security definer` Postgres function.

**Tech Stack:** React 19, Vite 8, TypeScript 5.9, Tailwind 4, Zustand 5, supabase-js 2.108, Node test runner, local PostgreSQL for integration tests.

**Spec:** `docs/superpowers/specs/2026-12-17-accounts-and-public-demo-design.md`

## Global Constraints

- No new dependencies, no Edge Functions, no changes to existing tables.
- Demo: 3 tasks per planner day; the backlog counts as one day; samples never count.
- Passwords are at least 8 characters.
- Auth emails return to `/login`.
- Demo limits never apply to accounts.
- Keep Supabase's default session storage key so existing devices stay signed in.
- Do not push, deploy, or touch the live Supabase project.
- Prefix shell commands with `rtk`. End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Run one test file with `node --test tests/<name>.test.mjs`; run everything with `npm run test:all`.

## File map

| File | Responsibility |
|---|---|
| `supabase/migrations/20261217000000_delete_my_account.sql` | New: account deletion function |
| `src/lib/auth-redirect.ts` | New: reads Supabase email-link hashes |
| `src/lib/app-mode.ts` | New: demo or account, session key, go to login |
| `src/lib/password.ts` | New: password rule |
| `src/lib/demo-limits.ts` | New: 3 tasks per day rule |
| `src/lib/supabase.ts` | Picks the client for the mode |
| `src/lib/demo-client.ts` | Sample ids, storage v4 |
| `src/components/AuthScreen.tsx` | Sign in, create account, forgot and new password |
| `src/components/AccountDialogs.tsx` | New: change password, delete account |
| `src/components/PrintWeek.tsx` | Adds the demo's print page |
| `src/components/{WeekHeader,AppMenu,CaptureBar}.tsx`, `src/App.tsx`, `src/main.tsx` | Wiring |
| `src/lib/pin.ts`, `src/lib/owner-access.ts` | Deleted |

---

### Task 1: Account deletion function

**Files:**
- Create: `supabase/migrations/20261217000000_delete_my_account.sql`
- Modify: `supabase/schema.sql` (append)
- Test: `tests/delete-account.integration.test.mjs`

**Interfaces:**
- Produces: RPC `delete_my_account()`, no arguments, returns nothing.

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const ANNA = '00000000-0000-0000-0000-000000000001'
const BEN = '00000000-0000-0000-0000-000000000002'

test('users are isolated, and deleting one account leaves the other intact', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_delete_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const runFile = (path) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', path], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const admin = (sql) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const as = (user, sql) => admin(`set role authenticated; set request.jwt.claim.sub = '${user}'; ${sql}`)

  execFileSync('createdb', [db])
  try {
    runFile(file('./fixtures/supabase-auth-stub.sql'))
    // Supabase grants new functions to anon by default.
    admin('alter default privileges in schema public grant execute on functions to anon')
    runFile(file('../supabase/schema.sql'))
    const MIGRATION = file('../supabase/migrations/20261217000000_delete_my_account.sql')
    runFile(MIGRATION)
    runFile(MIGRATION)
    admin(`grant usage on schema auth to authenticated;
      grant select, insert, update, delete on all tables in schema public to authenticated;
      insert into auth.users (id) values ('${ANNA}'), ('${BEN}')`)

    for (const [user, name] of [[ANNA, 'anna'], [BEN, 'ben']]) {
      as(user, `insert into public.tasks (id, title) values ('${name}-task', '${name}');
        insert into public.task_events (id, task_id, type) values ('${name}-event', '${name}-task', 'created');
        insert into public.week_reviews (week_id) values ('2026-W51');
        insert into public.day_checkins (date) values ('2026-12-17');
        insert into public.habit_templates (id, task_id) values ('${name}-habit', '${name}-task');
        insert into public.habit_instances (id, habit_template_id, task_id, for_date, period_start)
          values ('${name}-instance', '${name}-habit', '${name}-task', '2026-12-17', '2026-12-14')`)
    }

    assert.equal(as(ANNA, 'select string_agg(title, \',\') from public.tasks'), 'anna')
    as(ANNA, `update public.tasks set title = 'stolen' where id = 'ben-task'`)
    assert.equal(admin(`select title from public.tasks where id = 'ben-task'`), 'ben')
    assert.throws(() => as(ANNA, `insert into public.tasks (id, user_id, title) values ('x', '${BEN}', 'x')`), /row-level security/)

    assert.equal(admin(`select has_function_privilege('anon', 'public.delete_my_account()', 'EXECUTE')`), 'f')
    assert.throws(() => as('', 'select public.delete_my_account()'), /Not signed in/)
    as(ANNA, 'select public.delete_my_account()')

    assert.equal(admin('select string_agg(id::text, \',\') from auth.users'), BEN)
    for (const table of ['tasks', 'task_events', 'week_reviews', 'day_checkins', 'habit_templates', 'habit_instances']) {
      assert.equal(admin(`select string_agg(user_id::text, ',') from public.${table}`), BEN, table)
    }
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
```

- [ ] **Step 2: Start a throwaway database and see the test fail**

```bash
PGTMP=$(mktemp -d /tmp/wkpg.XXXX)
initdb -D "$PGTMP/data" -A trust -U "$USER" >/dev/null
pg_ctl -D "$PGTMP/data" -o "-p 54329 -k $PGTMP -c listen_addresses=''" -l "$PGTMP/log" -w start
PGHOST=$PGTMP PGPORT=54329 WEEKLIE_PG_TEST=1 node --test tests/delete-account.integration.test.mjs
```

Expected: FAIL, the migration file does not exist.

- [ ] **Step 3: Write the migration, and append the same SQL to `supabase/schema.sql`**

```sql
-- Lets a signed-in user delete their own account. Every table's user_id
-- references auth.users with on delete cascade, so their data goes with it.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke execute on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;
```

- [ ] **Step 4: Run all database tests, then stop the database**

```bash
PGHOST=$PGTMP PGPORT=54329 WEEKLIE_PG_TEST=1 node --test tests/*.integration.test.mjs
pg_ctl -D "$PGTMP/data" -m fast stop
```

Expected: PASS, 4 tests. Remove `$PGTMP` afterwards.

- [ ] **Step 5: Commit** `feat: let users delete their account in the database`

---

### Task 2: Mode, redirect and password rules

**Files:**
- Create: `src/lib/auth-redirect.ts`, `src/lib/app-mode.ts`, `src/lib/password.ts`
- Test: `tests/app-mode.test.mjs`

**Interfaces:**
- Produces:
  - `readAuthRedirect(hash: string): AuthRedirect | null`, kinds `'recovery'`, `'signed-in'`, `'error'` (with `message: string`)
  - `resolveMode({ pathname, hash, hasStoredSession }): 'demo' | 'account'`
  - `authStorageKey(supabaseUrl: string): string | null`
  - `hasStoredSession(key: string | null): boolean`
  - `goToLogin(): void`, `loginUrl(): string`
  - `MIN_PASSWORD_LENGTH = 8`, `validateNewPassword(password: string): string | null`

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { authStorageKey, hasStoredSession, resolveMode } from '../src/lib/app-mode.ts'
import { readAuthRedirect } from '../src/lib/auth-redirect.ts'
import { validateNewPassword } from '../src/lib/password.ts'

const mode = (pathname, { hash = '', stored = false } = {}) =>
  resolveMode({ pathname, hash, hasStoredSession: stored })

test('signed-out visitors get the demo everywhere except the login page', () => {
  for (const path of ['/', '/demo', '/demo/', '/anything', '/login-help']) assert.equal(mode(path), 'demo', path)
  for (const path of ['/login', '/login/']) assert.equal(mode(path), 'account', path)
})

test('a stored session opens the account, also on /demo', () => {
  for (const path of ['/', '/demo', '/login']) assert.equal(mode(path, { stored: true }), 'account', path)
})

test('email links open the account on any path', () => {
  assert.equal(mode('/', { hash: '#access_token=a&refresh_token=r&type=recovery' }), 'account')
  assert.equal(mode('/', { hash: '#access_token=a&refresh_token=r&type=signup' }), 'account')
  assert.equal(mode('/', { hash: '#error=access_denied&error_code=otp_expired' }), 'account')
  assert.equal(mode('/', { hash: '#section-2' }), 'demo')
})

test('reads email-link redirects', () => {
  assert.deepEqual(readAuthRedirect('#access_token=a&type=recovery'), { kind: 'recovery' })
  assert.deepEqual(readAuthRedirect('#access_token=a&type=signup'), { kind: 'signed-in' })
  const expired = readAuthRedirect('#error=access_denied&error_description=Email+link+has+expired')
  assert.equal(expired.kind, 'error')
  assert.match(expired.message, /^Email link has expired\. Request a new link\.$/)
  for (const hash of ['', '#', '#section-2']) assert.equal(readAuthRedirect(hash), null)
})

test('the session key matches the Supabase default, so devices stay signed in', () => {
  assert.equal(authStorageKey('https://abcd.supabase.co'), 'sb-abcd-auth-token')
  for (const bad of ['', 'abcd.supabase.co']) assert.equal(authStorageKey(bad), null)
})

test('blocked or missing storage means signed out', (t) => {
  t.after(() => { delete globalThis.localStorage })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, get() { throw new Error('blocked') },
  })
  assert.equal(hasStoredSession('sb-abcd-auth-token'), false)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: (key) => (key === 'sb-abcd-auth-token' ? '{}' : null) },
  })
  assert.equal(hasStoredSession('sb-abcd-auth-token'), true)
  assert.equal(hasStoredSession('sb-other-auth-token'), false)
  assert.equal(hasStoredSession(null), false)
})

test('passwords need 8 characters', () => {
  assert.match(validateNewPassword('1234567'), /at least 8 characters/)
  assert.equal(validateNewPassword('12345678'), null)
})
```

- [ ] **Step 2: Run it.** Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`src/lib/auth-redirect.ts`:

```ts
export type AuthRedirect =
  | { kind: 'recovery' }
  | { kind: 'signed-in' }
  | { kind: 'error'; message: string }

/** Reads a Supabase email-link redirect from the URL hash. Must run before the
 * Supabase client consumes and clears the hash. */
export function readAuthRedirect(hash: string): AuthRedirect | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error') || params.get('error_code')) {
    const description = params.get('error_description') ?? 'This link did not work'
    return { kind: 'error', message: `${description}. Request a new link.` }
  }
  if (!params.get('access_token')) return null
  return { kind: params.get('type') === 'recovery' ? 'recovery' : 'signed-in' }
}
```

`src/lib/app-mode.ts` (the `.ts` extension lets Node run it directly; `tsconfig.app.json` must have `allowImportingTsExtensions`, as Vite templates do. If other `src/lib` files imported by tests use a different form, match them):

```ts
import { readAuthRedirect } from './auth-redirect.ts'

export type AppMode = 'demo' | 'account'

/** Chosen once per page load, so demo and account data never share a running app. */
export function resolveMode({ pathname, hash, hasStoredSession }: {
  pathname: string
  hash: string
  hasStoredSession: boolean
}): AppMode {
  const isAccount = hasStoredSession || /^\/login\/?$/.test(pathname) || readAuthRedirect(hash) !== null
  return isAccount ? 'account' : 'demo'
}

/** Supabase's own default key. Null when the URL is missing or malformed. */
export function authStorageKey(supabaseUrl: string): string | null {
  try {
    return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
  } catch {
    return null
  }
}

export function hasStoredSession(key: string | null): boolean {
  try {
    return key !== null && Boolean(globalThis.localStorage?.getItem(key))
  } catch {
    return false
  }
}

export const loginUrl = () => `${window.location.origin}/login`

/** A full page load, because it changes the mode. */
export const goToLogin = () => window.location.assign('/login')
```

`src/lib/password.ts`:

```ts
export const MIN_PASSWORD_LENGTH = 8

export function validateNewPassword(password: string): string | null {
  return password.length < MIN_PASSWORD_LENGTH
    ? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    : null
}
```

- [ ] **Step 4: Run the test and `npx tsc -b`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: add app mode, auth redirect and password rules`

---

### Task 3: Demo limits and Sign in button

The demo still lives at `/demo` during this task, and `/login` already shows the old unlock screen.

**Files:**
- Create: `src/lib/demo-limits.ts`
- Modify: `src/lib/demo-client.ts`, `src/components/CaptureBar.tsx`, `src/components/PrintWeek.tsx`, `src/components/AppMenu.tsx`, `src/components/WeekHeader.tsx`, `src/App.tsx`
- Test: `tests/demo-limits.test.mjs`, `tests/print-week.test.mjs`, `tests/store-planning.test.mjs`

**Interfaces:**
- Consumes: `goToLogin()` from Task 2; `isDemoMode` from `src/lib/supabase.ts`.
- Produces: `SAMPLE_ID_PREFIX`, `demoLimitMessage(tasks, date): string | null`, component `PrintSignIn`.

- [ ] **Step 1: Write the failing tests**

`tests/demo-limits.test.mjs`:

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { demoLimitMessage, SAMPLE_ID_PREFIX } from '../src/lib/demo-limits.ts'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const DAY = '2026-12-17'
const task = (over = {}) => ({ id: Math.random().toString(36), date: DAY, deleted_at: null, done: false, ...over })
const tasks = (count, over) => Array.from({ length: count }, () => task(over))

test('a day takes three tasks, then refuses', () => {
  assert.equal(demoLimitMessage([], DAY), null)
  assert.equal(demoLimitMessage(tasks(2), DAY), null)
  assert.equal(demoLimitMessage(tasks(3), DAY), 'The demo holds 3 tasks a day')
  assert.equal(demoLimitMessage(tasks(3), '2026-12-18'), null)
})

test('the backlog counts as one day', () => {
  assert.equal(demoLimitMessage(tasks(3), null), null)
  assert.equal(demoLimitMessage(tasks(3, { date: null }), null), 'The demo holds 3 backlog tasks')
})

test('samples and deleted tasks do not count; done tasks do', () => {
  const samples = [1, 2, 3].map((n) => task({ id: `${SAMPLE_ID_PREFIX}${n}` }))
  assert.equal(demoLimitMessage([...samples, ...tasks(2)], DAY), null)
  assert.equal(demoLimitMessage(tasks(3, { deleted_at: '2026-12-17T08:00:00Z' }), DAY), null)
  assert.notEqual(demoLimitMessage(tasks(3, { done: true }), DAY), null)
})

test('only the demo is limited, and the typed text survives a refusal', () => {
  const bar = read('components/CaptureBar.tsx')
  assert.match(bar, /isDemoMode \? demoLimitMessage\(/)
  assert.ok(bar.indexOf('if (refusal)') < bar.indexOf('    reset()\n'))
})

test('the demo header offers sign in on both layouts', () => {
  const header = read('components/WeekHeader.tsx')
  assert.match(header, /href="\/login"/)
  assert.match(header, /isDemoMode && !board/)
  assert.match(header, /isDemoMode && board/)
})
```

Replace the first test in `tests/print-week.test.mjs`:

```js
test('accounts print the visible week on an A4 landscape sheet; the demo asks to sign in', () => {
  const menu = read('components/AppMenu.tsx')
  assert.match(menu, /if \(!isDemoMode\) return window\.print\(\)/)
  assert.match(menu, /Sign in to print your week/)
  assert.match(read('App.tsx'), /isDemoMode \? <PrintSignIn \/> : <PrintWeek \/>/)
  assert.match(read('index.css'), /@page\s*\{\s*size: A4 landscape/)
})
```

In `tests/store-planning.test.mjs`, change `weeklie.demo.v3` to `weeklie.demo.v4` and add:

```js
test('sample tasks are marked so the demo limit can skip them', () => {
  const samples = state().tasks.filter((task) => task.id.startsWith('sample-'))
  assert.equal(samples.length, 9)
})
```

- [ ] **Step 2: Run the three files.** Expected: FAIL.

- [ ] **Step 3: Implement the rule and samples**

`src/lib/demo-limits.ts`:

```ts
import type { Task } from '../types'

const TASKS_PER_DAY = 3
export const SAMPLE_ID_PREFIX = 'sample-'

/** Why the demo won't take another task on this day, or null if it will.
 * A nudge to sign up, not a security control: the demo runs in the browser. */
export function demoLimitMessage(
  tasks: Pick<Task, 'id' | 'date' | 'deleted_at'>[],
  date: string | null,
): string | null {
  const count = tasks.filter((task) =>
    task.date === date && !task.deleted_at && !task.id.startsWith(SAMPLE_ID_PREFIX),
  ).length
  if (count < TASKS_PER_DAY) return null
  return date === null
    ? `The demo holds ${TASKS_PER_DAY} backlog tasks`
    : `The demo holds ${TASKS_PER_DAY} tasks a day`
}
```

In `src/lib/demo-client.ts`:

```ts
import { SAMPLE_ID_PREFIX } from './demo-limits'
// v4: sample tasks have their own ids, so they don't count toward the limit.
const STORAGE_KEY = 'weeklie.demo.v4'
// in seed():
    id: `${SAMPLE_ID_PREFIX}${i + 1}`, order: i + 1, planned_date: sample.date,
// in load(), with the other removals:
    localStorage.removeItem('weeklie.demo.v3')
```

- [ ] **Step 4: Refuse in the capture bar**

In `CaptureBar.tsx`, import `goToLogin`, `demoLimitMessage` and `isDemoMode`, and insert in `submit` just before `reset()`:

```tsx
    const refusal = isDemoMode ? demoLimitMessage(useStore.getState().tasks, date) : null
    if (refusal) {
      showToast(refusal, { label: 'Sign in', run: goToLogin })
      return
    }
```

- [ ] **Step 5: Gate printing**

Append to `PrintWeek.tsx`:

```tsx
/** What Cmd+P prints in the demo: browsers don't let a page block printing. */
export function PrintSignIn() {
  return createPortal(
    <div className="print-week">Sign in to Weekly to print your week.</div>,
    document.body,
  )
}
```

In `App.tsx`, import `PrintWeek, { PrintSignIn }` and `isDemoMode`, and replace `<PrintWeek />` with `{isDemoMode ? <PrintSignIn /> : <PrintWeek />}`.

In `AppMenu.tsx`:

```tsx
  const showToast = useStore((s) => s.showToast)
  const printWeek = () => {
    if (!isDemoMode) return window.print()
    showToast('Sign in to print your week', { label: 'Sign in', run: goToLogin })
  }
// ...
      <button type="button" onClick={run(printWeek)} className={ITEM_CLASS}>Print week</button>
```

- [ ] **Step 6: Add the Sign in button**

In `WeekHeader.tsx`, import `isDemoMode`, wrap the returned `<header>` in a fragment, and add:

```tsx
const SIGN_IN_CLASS =
  'inline-flex items-center rounded-xl bg-ink px-3.5 text-[14px] font-semibold whitespace-nowrap text-bg transition-opacity hover:opacity-80'

// Before <header>. Phones have no room left in the header itself.
      {isDemoMode && !board && (
        <div className="mx-auto flex w-full max-w-[680px] flex-none items-center justify-between px-4 pt-3">
          <img src="/weekly-logo-light.svg" alt="Weekly" className="logo-on-light-theme h-6 w-auto" />
          <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-dark-theme h-6 w-auto" />
          <a href="/login" className={`${SIGN_IN_CLASS} h-11`}>Sign in</a>
        </div>
      )}

// Last child of <header>, after the menu.
      {isDemoMode && board && <a href="/login" className={`${SIGN_IN_CLASS} h-9`}>Sign in</a>}
```

- [ ] **Step 7: Run `npm run test:all`.** Expected: PASS.
- [ ] **Step 8: Commit** `feat: limit the demo and offer sign in`

---

### Task 4: Accounts replace the PIN, and the demo moves to `/`

**Files:**
- Modify: `src/lib/supabase.ts`, `src/main.tsx`, `src/App.tsx`, `src/components/AuthScreen.tsx`, `.env.example`
- Delete: `src/lib/pin.ts`, `src/lib/owner-access.ts`, `tests/pin.test.mjs`, `tests/owner-access.test.mjs`, `tests/password-unlock-screen.test.mjs`
- Test: `tests/auth-screen.test.mjs` (new), `tests/auth-nav-login-background.test.mjs`, `tests/store-planning.test.mjs`

**Interfaces:**
- Consumes: everything from Task 2.
- Produces: from `src/lib/supabase.ts`: `isDemoMode`, `isAuthConfigured: boolean`, `initialAuthRedirect`, `supabase`, `clearStoredSession(): void`. In `App.tsx`: `session`, `handleSignOut`.

- [ ] **Step 1: Write the failing tests**

`tests/auth-screen.test.mjs`:

```js
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const url = (path) => new URL(`../src/${path}`, import.meta.url)
const read = (path) => readFileSync(url(path), 'utf8')
const screen = read('components/AuthScreen.tsx')
const app = read('App.tsx')

test('sign in, create account and forgot password use Supabase email auth', () => {
  assert.match(screen, /signInWithPassword\(\{ email, password \}\)/)
  assert.match(screen, /signUp\(\{ email, password, options: \{ emailRedirectTo: loginUrl\(\) \} \}\)/)
  assert.match(screen, /resetPasswordForEmail\(email, \{ redirectTo: loginUrl\(\) \}\)/)
  assert.match(screen, /validateNewPassword\(password\)/)
})

test('password managers can tell the fields apart', () => {
  for (const value of ['email', 'current-password', 'new-password']) {
    assert.ok(screen.includes(`"${value}"`), value)
  }
})

test('forgot password does not reveal whether an account exists', () => {
  assert.match(screen, /If there is an account for this email/)
})

test('a recovery link asks for a new password before opening the planner', () => {
  assert.match(app, /event === 'PASSWORD_RECOVERY'/)
  assert.match(app, /<AuthScreen mode="new-password"/)
})

test('a failed connection is not treated as signed out', () => {
  assert.match(app, /isAuthRetryableFetchError\(error\)/)
  assert.match(app, /event === 'INITIAL_SESSION'/)
  assert.match(app, /Could not connect/)
})

test('the PIN and the single owner are gone', () => {
  assert.equal(existsSync(url('lib/pin.ts')), false)
  assert.equal(existsSync(url('lib/owner-access.ts')), false)
  for (const source of [screen, app, read('lib/supabase.ts')]) {
    assert.doesNotMatch(source, /OWNER_EMAIL|ownerEmail|pinToPassword|\bPIN\b/)
  }
})
```

In `tests/auth-nav-login-background.test.mjs`, replace the first two tests:

```js
test("Signing out ends this device's session and returns to the demo", () => {
  assert.match(appSource, /supabase\.auth\.signOut\(\{ scope: 'local' \}\)/);
  assert.match(appSource, /onSignOut=\{handleSignOut\}/);
  assert.match(appSource, /window\.location\.assign\('\/'\)/);
});

test("The menu offers sign out, or a reset in the demo", () => {
  assert.match(appMenuSource, /run\(onSignOut\)/);
  assert.match(appMenuSource, /isDemoMode \? 'Reset demo data' : 'Sign out'/);
});
```

In `tests/store-planning.test.mjs`, change `pathname: '/demo'` to `pathname: '/'`.

- [ ] **Step 2: Run the three files.** Expected: FAIL.

- [ ] **Step 3: Replace `src/lib/supabase.ts`**

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { authStorageKey, hasStoredSession, resolveMode } from './app-mode'
import { readAuthRedirect } from './auth-redirect'
import { demoClient } from './demo-client'

const supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
const storageKey = authStorageKey(supabaseUrl)

// Signed-out visitors get a public demo: no Supabase, no login, and all data
// lives in their own browser storage.
export const isDemoMode = typeof window !== 'undefined' && resolveMode({
  pathname: window.location.pathname,
  hash: window.location.hash,
  hasStoredSession: hasStoredSession(storageKey),
}) === 'demo'

/** False when the environment variables are missing. The demo works anyway. */
export const isAuthConfigured = storageKey !== null && supabaseAnonKey !== ''

// Captured before createClient, which consumes and clears the hash. The
// PASSWORD_RECOVERY event alone can fire before React subscribes.
export const initialAuthRedirect =
  typeof window === 'undefined' || isDemoMode ? null : readAuthRedirect(window.location.hash)

// Without configuration main.tsx shows an error, so the fallback is never used.
export const supabase: SupabaseClient = isDemoMode || !isAuthConfigured
  ? demoClient
  : createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: storageKey ?? undefined,
    },
  })

/** For a session the server no longer knows, such as after account deletion. */
export function clearStoredSession() {
  try {
    if (storageKey) localStorage.removeItem(storageKey)
  } catch { /* storage unavailable: nothing is stored */ }
}
```

- [ ] **Step 4: Update `src/main.tsx`**

```tsx
import { isAuthConfigured, isDemoMode } from './lib/supabase'

// The demo's old address.
if (/^\/demo(\/|$)/.test(window.location.pathname)) window.history.replaceState(null, '', '/')

// inside <ErrorBoundary>:
      {isDemoMode || isAuthConfigured ? <App /> : (
        <div role="alert" className="grid min-h-[100dvh] place-items-center px-6 text-center text-muted">
          Sign-in is not set up. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
        </div>
      )}
```

- [ ] **Step 5: Replace `src/components/AuthScreen.tsx`**

Keep the existing outer layout, light-theme tokens, `inputClass`, `buttonClass`, `linkClass` and `RESEND_COOLDOWN_SECONDS`. Remove the `!ownerEmail` branch. Everything else becomes:

```tsx
import { useEffect, useState } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { loginUrl } from "../lib/app-mode";
import { MIN_PASSWORD_LENGTH, validateNewPassword } from "../lib/password";
import { supabase } from "../lib/supabase";

type Props =
  | { mode?: "sign-in"; initialError?: string | null }
  | { mode: "new-password"; onPasswordSet: () => void };

// Inside the panel, after the <h1>:
        {props.mode === "new-password" ? (
          <NewPasswordForm onPasswordSet={props.onPasswordSet} />
        ) : (
          <AccountForm initialError={props.initialError ?? null} />
        )}

        {props.mode !== "new-password" && (
          <div className="mt-6 border-t border-rule pt-5 text-center">
            <a href="/" className={linkClass}>Try the demo without an account</a>
          </div>
        )}

type View = "sign-in" | "sign-up" | "forgot";

const COPY: Record<View, { intro: string; submit: string }> = {
  "sign-in": { intro: "Sign in to your planner.", submit: "Sign in" },
  "sign-up": { intro: "Create an account to keep your own planner.", submit: "Create account" },
  forgot: { intro: "We will email you a link to set a new password.", submit: "Send link" },
};

const CONNECTION_ERROR = "Could not connect. Please try again.";

function AccountForm({ initialError }: { initialError: string | null }) {
  const [view, setView] = useState<View>("sign-in");
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const show = (next: View) => {
    setView(next);
    setPassword("");
    setError(null);
    setNotice(null);
  };

  const signIn = async (email: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return;
    setPassword("");
    if (error.code === "invalid_credentials") {
      setError("Wrong email or password.");
    } else if (error.code === "email_not_confirmed") {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: loginUrl() },
      });
      if (resendError) setError("Confirm your email first. Use the link we sent you.");
      else setNotice("Confirm your email first. We sent you a new link.");
    } else {
      setError(isAuthRetryableFetchError(error) ? CONNECTION_ERROR : error.message);
    }
  };

  const signUp = async (email: string) => {
    const invalid = validateNewPassword(password);
    if (invalid) return setError(invalid);
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: loginUrl() } });
    if (error) {
      setError(
        error.code === "signup_disabled" ? "New accounts are not open yet."
          : isAuthRetryableFetchError(error) ? CONNECTION_ERROR
          : error.message,
      );
    } else if (!data.session) {
      setPassword("");
      setNotice("Check your email to confirm your account.");
    }
  };

  const sendReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: loginUrl() });
    if (error && isAuthRetryableFetchError(error)) return setError(CONNECTION_ERROR);
    // Other errors can differ for known emails, so they are only logged.
    if (error) console.error("Password reset failed", error);
    setNotice("If there is an account for this email, we sent it a link to set a new password.");
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const email = emailInput.trim();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await { "sign-in": signIn, "sign-up": signUp, forgot: sendReset }[view](email);
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const waiting = view === "forgot" && cooldown > 0;

  return (
    <>
      <p className="text-sm text-muted mb-6">{COPY[view].intro}</p>

      <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
        <input
          type="email"
          required
          autoFocus
          value={emailInput}
          onChange={(event) => setEmailInput(event.target.value)}
          placeholder="Email"
          name="email"
          autoComplete="email"
          aria-label="Email"
          className={inputClass}
        />
        {view !== "forgot" && (
          <input
            type="password"
            required
            minLength={view === "sign-up" ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={view === "sign-up" ? `Password, ${MIN_PASSWORD_LENGTH}+ characters` : "Password"}
            name="password"
            autoComplete={view === "sign-up" ? "new-password" : "current-password"}
            aria-label="Password"
            className={inputClass}
          />
        )}
        <button type="submit" disabled={busy || waiting} className={buttonClass}>
          {waiting ? `Resend in ${cooldown}s` : COPY[view].submit}
        </button>
      </form>

      <Feedback notice={notice} error={error} />

      <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2">
        {view !== "sign-in" && (
          <button type="button" disabled={busy} onClick={() => show("sign-in")} className={linkClass}>Sign in</button>
        )}
        {view !== "sign-up" && (
          <button type="button" disabled={busy} onClick={() => show("sign-up")} className={linkClass}>Create account</button>
        )}
        {view !== "forgot" && (
          <button type="button" disabled={busy} onClick={() => show("forgot")} className={linkClass}>Forgot password?</button>
        )}
      </div>
    </>
  );
}

function NewPasswordForm({ onPasswordSet }: { onPasswordSet: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const invalid = validateNewPassword(password);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setError(error.message);
      else onPasswordSet();
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="text-sm text-muted mb-6">Choose a new password.</p>
      <form onSubmit={save} className="space-y-4" aria-busy={busy}>
        <input
          type="password"
          required
          autoFocus
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={`New password, ${MIN_PASSWORD_LENGTH}+ characters`}
          name="new-password"
          autoComplete="new-password"
          aria-label="New password"
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={buttonClass}>Save password</button>
      </form>
      <Feedback notice={null} error={error} />
    </>
  );
}

function Feedback({ notice, error }: { notice: string | null; error: string | null }) {
  return (
    <>
      {notice && <p role="status" className="mt-4 text-sm text-muted">{notice}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    </>
  );
}
```

- [ ] **Step 6: Update `src/App.tsx`**

Remove the `isOwnerSession` and `ownerEmail` imports, the wrong-account sign-out effect and the `!ownerEmail` return. Import `isAuthRetryableFetchError` from `@supabase/supabase-js`. Rename `settingNewPin` to `settingNewPassword`, `ownerSession` to `session`, and `ownerId` to `userId`, with `const userId = session?.user.id ?? null`. Then:

```tsx
  const [connectionFailed, setConnectionFailed] = useState(false)
  const loadedUserId = useRef<string | null>(null)

  useEffect(() => {
    const applySession = (next: Session | null) => {
      // Another tab signed in to a different account: start clean.
      if (next && loadedUserId.current && next.user.id !== loadedUserId.current) {
        window.location.reload()
        return
      }
      loadedUserId.current = next?.user.id ?? null
      setSession(next)
      if (!next) {
        clearSessionData()
        setHabitBaseReadyFor(null)
      }
      setAuthReady(true)
    }
    supabase.auth.getSession().then(({ data, error }) => {
      // Offline with an expired token. The session is still stored.
      if (isAuthRetryableFetchError(error)) setConnectionFailed(true)
      else applySession(data.session)
    }).catch(() => setConnectionFailed(true))
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // Also null when the network is down, so getSession above decides.
      if (event === 'INITIAL_SESSION') return
      if (event === 'PASSWORD_RECOVERY') setSettingNewPassword(true)
      applySession(next)
    })
    return () => sub.subscription.unsubscribe()
  }, [clearSessionData])

  // Keeps the address in step. Also drops a used email link from the URL.
  useEffect(() => {
    if (isDemoMode || !authReady) return
    const path = session && !settingNewPassword ? '/' : '/login'
    if (window.location.pathname !== path || window.location.hash) {
      window.history.replaceState(null, '', path)
    }
  }, [authReady, session, settingNewPassword])

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) {
      console.error('Sign out failed', error)
      showToast("Couldn't sign out. Try again.")
    } else if (!isDemoMode) {
      window.location.assign('/')
    }
  }

  // Before the !authReady return:
  if (connectionFailed && !authReady) {
    return (
      <div role="alert" className="grid h-[100dvh] place-content-center justify-items-center gap-4 text-muted">
        Could not connect.
        <button type="button" onClick={() => window.location.reload()} className="secondary-btn">Retry</button>
      </div>
    )
  }

  if (!session) {
    return <AuthScreen initialError={initialAuthRedirect?.kind === 'error' ? initialAuthRedirect.message : null} />
  }

  if (settingNewPassword) {
    return <AuthScreen mode="new-password" onPasswordSet={() => setSettingNewPassword(false)} />
  }
```

Add `const showToast = useStore(s => s.showToast)` and rename the prop to `onSignOut={handleSignOut}`.

- [ ] **Step 7: Rename `onForgetDevice` to `onSignOut`** in `WeekHeader.tsx` and `AppMenu.tsx`. The last menu button becomes:

```tsx
      <button type="button" onClick={run(onSignOut)} className={ITEM_CLASS}>
        {isDemoMode ? 'Reset demo data' : 'Sign out'}
      </button>
```

- [ ] **Step 8: Delete the PIN and owner files and tests** listed above. Remove `VITE_OWNER_EMAIL` from `.env.example` and make its URL `https://your-project-ref.supabase.co`.
- [ ] **Step 9: Run `npm run test:all` and `npm run build`.** Expected: PASS.
- [ ] **Step 10: Commit** `feat: open accounts with email and password, and make the demo the home page`

---

### Task 5: Change password and delete account

**Files:**
- Create: `src/components/AccountDialogs.tsx`
- Modify: `src/components/AppMenu.tsx`, `src/components/WeekHeader.tsx`, `src/App.tsx`
- Test: `tests/account-dialogs.test.mjs`

**Interfaces:**
- Consumes: RPC `delete_my_account` (Task 1), `validateNewPassword` (Task 2), `clearStoredSession` (Task 4).
- Produces: `ChangePasswordDialog({ email, onClose })`, `DeleteAccountDialog({ email, onClose })`.

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const dialogs = read('components/AccountDialogs.tsx')
const menu = read('components/AppMenu.tsx')

test('changing the password checks the current one first', () => {
  const check = dialogs.indexOf('signInWithPassword({ email, password: current })')
  const change = dialogs.indexOf('updateUser({ password: next })')
  assert.ok(check > 0 && check < change)
})

test('deleting needs the typed email, and only leaves after it succeeded', () => {
  assert.match(dialogs, /disabled=\{busy \|\| !matches\}/)
  const remove = dialogs.indexOf("rpc('delete_my_account')")
  const fail = dialogs.indexOf('Nothing was deleted')
  const leave = dialogs.indexOf("location.assign('/')")
  assert.ok(remove > 0 && remove < fail && fail < leave)
})

test('account actions are hidden in the demo', () => {
  assert.match(menu, /!isDemoMode && \(\s*<>[\s\S]*onChangePassword[\s\S]*onDeleteAccount/)
})
```

- [ ] **Step 2: Run it.** Expected: FAIL, file not found.

- [ ] **Step 3: Create `src/components/AccountDialogs.tsx`**

```tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../lib/password'
import { clearStoredSession, supabase } from '../lib/supabase'
import { useStore } from '../store'

type DialogProps = { email: string; onClose: () => void }

const INPUT_CLASS =
  'h-12 w-full rounded-xl bg-transparent px-3.5 text-[16px] ring-1 ring-rule-strong ring-inset placeholder:text-faint'
const CONNECTION_ERROR = 'Could not connect. Please try again.'

function Dialog({ title, busy, onClose, onSubmit, children }: {
  title: string
  busy: boolean
  onClose: () => void
  onSubmit: () => Promise<void>
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  useFocusTrap(ref, true)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy) void onSubmit()
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      onClick={() => { if (!busy) onClose() }}
    >
      <form
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-busy={busy}
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        className="grid w-[min(26rem,calc(100vw-2rem))] gap-4 rounded-2xl bg-surface p-6 shadow-2xl"
      >
        <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
        {children}
      </form>
    </div>
  )
}

export function ChangePasswordDialog({ email, onClose }: DialogProps) {
  const showToast = useStore((s) => s.showToast)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const invalid = validateNewPassword(next)
    if (invalid) return setError(invalid)
    setError(null)
    setBusy(true)
    try {
      const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: current })
      if (checkError) {
        setError(checkError.code === 'invalid_credentials' ? 'Your current password is wrong.' : checkError.message)
        return
      }
      const { error: saveError } = await supabase.auth.updateUser({ password: next })
      if (saveError) return setError(saveError.message)
      showToast('Password changed')
      onClose()
    } catch {
      setError(CONNECTION_ERROR)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="Change password" busy={busy} onClose={onClose} onSubmit={save}>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <input
        type="password" required autoFocus name="current-password" autoComplete="current-password"
        aria-label="Current password" placeholder="Current password"
        value={current} onChange={(event) => setCurrent(event.target.value)} className={INPUT_CLASS}
      />
      <input
        type="password" required name="new-password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
        aria-label="New password" placeholder={`New password, ${MIN_PASSWORD_LENGTH}+ characters`}
        value={next} onChange={(event) => setNext(event.target.value)} className={INPUT_CLASS}
      />
      {error && <p role="alert" className="text-[14px] text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="secondary-btn">Cancel</button>
        <button type="submit" disabled={busy} className="secondary-btn bg-ink! text-bg!">Save</button>
      </div>
    </Dialog>
  )
}

export function DeleteAccountDialog({ email, onClose }: DialogProps) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const matches = email !== '' && typed.trim().toLowerCase() === email.toLowerCase()

  const remove = async () => {
    if (!matches) return
    setError(null)
    setBusy(true)
    try {
      const { error: deleteError } = await supabase.rpc('delete_my_account')
      if (deleteError) {
        console.error('Account deletion failed', deleteError)
        setError("Couldn't delete your account. Nothing was deleted. Try again.")
        setBusy(false)
        return
      }
    } catch {
      setError(CONNECTION_ERROR)
      setBusy(false)
      return
    }
    // The server no longer knows this session, so only this device needs clearing.
    clearStoredSession()
    window.location.assign('/')
  }

  return (
    <Dialog title="Delete account" busy={busy} onClose={onClose} onSubmit={remove}>
      <p className="text-[15px] text-muted">
        This deletes your account and every task, habit and review in it. It cannot be undone.
        Type <b className="font-semibold break-all text-ink">{email}</b> to confirm.
      </p>
      <input
        type="text" inputMode="email" autoCapitalize="none" autoComplete="off" spellCheck={false}
        required autoFocus aria-label="Your account email" placeholder="Your account email"
        value={typed} onChange={(event) => setTyped(event.target.value)} className={INPUT_CLASS}
      />
      {error && <p role="alert" className="text-[14px] text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="secondary-btn">Cancel</button>
        <button type="submit" disabled={busy || !matches} className="secondary-btn bg-red-700! text-white!">Delete account</button>
      </div>
    </Dialog>
  )
}
```

- [ ] **Step 4: Wire the menu**

Add `onChangePassword: () => void` and `onDeleteAccount: () => void` to the props of `AppMenu` and `WeekHeader`. In `AppMenu`, around the Sign out button:

```tsx
      {!isDemoMode && (
        <>
          <button type="button" onClick={run(onChangePassword)} className={ITEM_CLASS}>Change password</button>
          <button type="button" onClick={run(onDeleteAccount)} className={ITEM_CLASS}>Delete account</button>
        </>
      )}
```

In `App.tsx`:

```tsx
  const [accountDialog, setAccountDialog] = useState<'password' | 'delete' | null>(null)
  const closeAccountDialog = () => setAccountDialog(null)
  // WeekHeader props:
              onChangePassword={() => setAccountDialog('password')}
              onDeleteAccount={() => setAccountDialog('delete')}
  // beside the other dialogs:
      {accountDialog === 'password' && <ChangePasswordDialog email={session.user.email ?? ''} onClose={closeAccountDialog} />}
      {accountDialog === 'delete' && <DeleteAccountDialog email={session.user.email ?? ''} onClose={closeAccountDialog} />}
```

- [ ] **Step 5: Run `npm run test:all`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: change password and delete account from the menu`

---

### Task 6: Docs and full check

**Files:**
- Modify: `README.md`, `src/components/FeaturesScreen.tsx`

- [ ] **Step 1: Update the README**
  - Replace the `/demo` line with: "Signed-out visitors get a demo at `/`: 3 tasks per day, no printing, and data that stays in their browser."
  - Supabase stack line: "**Supabase** for accounts (email and password) and planner data".
  - Replace the setup paragraph: "Set the Supabase URL and publishable key in `.env`. Without them the demo still works, but sign-in does not."
  - Add `20261217000000_delete_my_account.sql` to the migrations to apply before deploying.
  - Replace the "configured existing Supabase account" note: "Row-level security gives each account access to its own rows only."
  - Add a "Launching accounts" section containing the spec's launch order, steps 1 to 6.
- [ ] **Step 2: In `FeaturesScreen.tsx`**, end the Print week description with "Needs an account."
- [ ] **Step 3: Search for leftovers:** `grep -rnE "OWNER_EMAIL|\bPIN\b|[Ff]orget this device|/demo" src tests README.md .env.example`. Expected: only the `/demo` redirect in `main.tsx` and its test.
- [ ] **Step 4: Run `npm run test:all`, `npm run build`, and the database tests from Task 1.** Expected: PASS.
- [ ] **Step 5: Check in a browser** at 1280px, 390px and 320px, light and dark:
  - `/` shows the demo, and Sign in is at the top right without overflow.
  - The fourth task on one day is refused and its text stays. Print asks to sign in.
  - `/demo` becomes `/`. `/login` shows all three forms.
  - Do not submit forms: `.env` points at the live project.
- [ ] **Step 6: Commit** `docs: describe accounts and the public demo`

## Not covered here

The live steps (Supabase settings, SMTP, migration, deploy, the owner's password, opening sign-up and the two-account manual check) follow the spec's launch order and need the owner.
