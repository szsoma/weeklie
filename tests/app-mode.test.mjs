import assert from 'node:assert/strict'
import test from 'node:test'
import { authStorageKey, hasStoredSession, resolveMode } from '../src/lib/app-mode.ts'
import { readAuthRedirect } from '../src/lib/auth-redirect.ts'

const mode = (pathname, { hash = '', stored = false } = {}) =>
  resolveMode({ pathname, hash, hasStoredSession: stored })

test('signed-out visitors get the demo everywhere except the login page', () => {
  for (const path of ['/', '/demo', '/demo/', '/anything', '/login-help']) assert.equal(mode(path), 'demo', path)
  for (const path of ['/login', '/login/']) assert.equal(mode(path), 'account', path)
})

test('a stored session opens the account, also on /demo', () => {
  for (const path of ['/', '/demo', '/login']) assert.equal(mode(path, { stored: true }), 'account', path)
})

test('returning from Google opens the account on any path', () => {
  assert.equal(mode('/', { hash: '#access_token=a&refresh_token=r&token_type=bearer' }), 'account')
  assert.equal(mode('/', { hash: '#error=access_denied&error_code=signup_disabled' }), 'account')
  assert.equal(mode('/', { hash: '#section-2' }), 'demo')
})

test('reads how a Google sign-in ended', () => {
  assert.deepEqual(readAuthRedirect('#access_token=a&refresh_token=r'), { kind: 'signed-in' })
  assert.deepEqual(readAuthRedirect('#error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed'),
    { kind: 'error', message: 'New accounts are not open yet.' })
  for (const failed of ['#error=access_denied', '?error=server_error&error_description=Unable+to+exchange+external+code']) {
    assert.deepEqual(readAuthRedirect(failed), { kind: 'error', message: 'Google sign-in did not finish. Try again.' })
  }
  for (const other of ['', '#', '#section-2', '?utm_source=x']) assert.equal(readAuthRedirect(other), null)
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
