import assert from 'node:assert/strict'
import test from 'node:test'
import { isValidPin, pinToPassword, readAuthRedirect, validateNewPin } from '../src/lib/pin.ts'

test('a valid pin is exactly four digits', () => {
  assert.equal(isValidPin('0123'), true)
  for (const bad of ['', '123', '12345', '12a4', ' 1234', '１２３４']) {
    assert.equal(isValidPin(bad), false, bad)
  }
})

test('four-digit pins are padded past the Supabase six-character minimum', () => {
  const password = pinToPassword('0000')
  assert.ok(password.length >= 6)
  assert.ok(password.endsWith('0000'))
  assert.notEqual(pinToPassword('1234'), pinToPassword('4321'))
})

test('anything other than four digits is sent unchanged so a legacy pin still unlocks', () => {
  assert.equal(pinToPassword('123456'), '123456')
  assert.equal(pinToPassword('hunter22'), 'hunter22')
})

test('a new pin must be four digits and confirmed', () => {
  assert.equal(validateNewPin('1234', '1234'), null)
  assert.match(validateNewPin('123', '123'), /4 digits/)
  assert.match(validateNewPin('12345', '12345'), /4 digits/)
  assert.match(validateNewPin('1234', '1235'), /match/)
})

test('detects a recovery redirect from the url hash', () => {
  assert.deepEqual(
    readAuthRedirect('#access_token=abc&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery'),
    { kind: 'recovery' },
  )
})

test('surfaces an expired or invalid reset link as an error', () => {
  const result = readAuthRedirect('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
  assert.equal(result?.kind, 'error')
  assert.match(result.message, /expired/i)
})

test('ignores hashes that are not auth redirects', () => {
  assert.equal(readAuthRedirect(''), null)
  assert.equal(readAuthRedirect('#'), null)
  assert.equal(readAuthRedirect('#access_token=abc&type=signup'), null)
  assert.equal(readAuthRedirect('#section-2'), null)
})
