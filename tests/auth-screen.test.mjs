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
  assert.match(app, /setTimeout\(\(\) => setConnectionFailed\(true\), CONNECTION_WAIT_MS\)/)
})

test('the PIN and the single owner are gone', () => {
  assert.equal(existsSync(url('lib/pin.ts')), false)
  assert.equal(existsSync(url('lib/owner-access.ts')), false)
  for (const source of [screen, app, read('lib/supabase.ts')]) {
    assert.doesNotMatch(source, /OWNER_EMAIL|ownerEmail|pinToPassword|\bPIN\b/)
  }
})
