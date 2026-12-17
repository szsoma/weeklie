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
