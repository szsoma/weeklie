import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/components/AuthScreen.tsx', import.meta.url), 'utf8')

test('device unlock asks for a pin code and uses the configured owner email', () => {
  assert.match(source, /type="password"/)
  assert.match(source, /inputMode="numeric"/)
  assert.match(source, /autoComplete="current-password"/)
  assert.match(source, /signInWithPassword\(\{\s*email: ownerEmail,\s*password: pinToPassword\(password\),?\s*\}\)/)
  assert.match(source, />\s*Unlock\s*</)
  assert.match(source, /Incorrect PIN code\./)
  assert.doesNotMatch(source, /type="email"|signInWithOtp|verifyOtp|Email code|Sign up/)
})

test('device unlock has an explicit missing-configuration state', () => {
  assert.match(source, /!ownerEmail/)
  assert.match(source, /VITE_OWNER_EMAIL/)
})

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('forgot pin emails a reset link to the owner and returns to this app', () => {
  assert.match(source, /Forgot PIN\?/)
  assert.match(source, /resetPasswordForEmail\(ownerEmail, \{\s*redirectTo: window\.location\.origin,?\s*\}\)/)
  assert.match(source, /RESEND_COOLDOWN_SECONDS/)
})

test('a recovery link opens the set-pin screen until a new pin is saved', () => {
  assert.match(source, /updateUser\(\{\s*password: pinToPassword\(pin\),?\s*\}\)/)
  assert.match(source, /validateNewPin\(pin, confirmation\)/)
  assert.match(app, /event === 'PASSWORD_RECOVERY'/)
  assert.match(app, /initialAuthRedirect\?\.kind === 'recovery'/)
  assert.match(app, /<AuthScreen mode="set-pin"/)
})
