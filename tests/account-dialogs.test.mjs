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
