import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const dialog = read('components/DeleteAccountDialog.tsx')
const menu = read('components/AppMenu.tsx')

test('deleting needs the typed email, and only leaves after it succeeded', () => {
  assert.match(dialog, /disabled=\{busy \|\| !matches\}/)
  const remove = dialog.indexOf("rpc('delete_my_account')")
  const fail = dialog.indexOf('Nothing was deleted')
  const leave = dialog.indexOf("location.assign('/')")
  assert.ok(remove > 0 && remove < fail && fail < leave)
})

test('the demo has no account to delete', () => {
  assert.match(menu, /!isDemoMode && \(\s*<button[^\n]*onDeleteAccount/)
})
