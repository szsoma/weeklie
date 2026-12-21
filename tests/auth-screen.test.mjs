import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { AuthRetryableFetchError } from '@supabase/supabase-js'

const url = (path) => new URL(`../src/${path}`, import.meta.url)
const read = (path) => readFileSync(url(path), 'utf8')
const screen = read('components/AuthScreen.tsx')
const app = read('App.tsx')

test('Google is the only way in, and it returns to the login page', () => {
  assert.match(screen, /signInWithOAuth\(\{\s*provider: "google"/)
  assert.match(screen, /redirectTo: loginUrl\(\)/)
  assert.doesNotMatch(screen, /type="password"|signInWithPassword|signUp\(/)
})

test('a shared device can pick another Google account', () => {
  assert.match(screen, /prompt: "select_account"/)
})

test('the button works again after going back from Google', () => {
  assert.match(screen, /addEventListener\("pageshow"/)
})

test('a failed connection is not treated as signed out', () => {
  assert.match(app, /isConnectionError\(error\)/)
  // Compared by name, so the demo doesn't have to download the library.
  assert.ok(read('lib/supabase.ts').includes(`=== '${new AuthRetryableFetchError('', 0).name}'`))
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
