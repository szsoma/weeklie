import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { shortcutKey } from '../src/lib/shortcut-key.ts'

// What browsers report (event.key, event.code) for the keys Weekly uses, per
// layout. Layout details are from the standard layouts as I know them; the
// browser check in this commit replays the same events in the real app.
const press = (key, code) => shortcutKey({ key, code })

test('US: the character is the shortcut', () => {
  assert.equal(press(',', 'Comma'), ',')
  assert.equal(press('.', 'Period'), '.')
  assert.equal(press('?', 'Slash'), '?')
  assert.equal(press('/', 'Slash'), '/')
  assert.equal(press('N', 'KeyN'), 'n') // Shift or Caps Lock
  assert.equal(press('3', 'Digit3'), '3')
})

test('German QWERTZ: comma and period need no AltGr; ? and / come from Shift', () => {
  assert.equal(press(',', 'Comma'), ',')
  assert.equal(press('.', 'Period'), '.')
  assert.equal(press('?', 'Minus'), '?') // Shift+ß
  assert.equal(press('/', 'Digit7'), '/') // Shift+7, not day 7
  assert.equal(press('z', 'KeyY'), 'z') // the key labelled Z
  assert.equal(press('ß', 'Minus'), 'ß') // not a shortcut
})

test('Hungarian QWERTZ: ? is Shift+comma, / is Shift+6, digits are plain', () => {
  assert.equal(press('?', 'Comma'), '?')
  assert.equal(press('/', 'Digit6'), '/')
  assert.equal(press('1', 'Digit1'), '1')
  assert.equal(press('0', 'Backquote'), '0') // left of 1, not a shortcut
  assert.equal(press('ö', 'Digit0'), 'ö')
})

test('French AZERTY: digits and period come with Shift', () => {
  assert.equal(press('1', 'Digit1'), '1') // Shift+&
  assert.equal(press('&', 'Digit1'), '&') // unshifted: not a day
  assert.equal(press('é', 'Digit2'), 'é') // digit keys never fall back
  assert.equal(press('.', 'Comma'), '.') // Shift+;
  assert.equal(press(',', 'KeyM'), ',')
  assert.equal(press('a', 'KeyQ'), 'a')
})

test('Russian: letters fall back to the physical key', () => {
  assert.equal(press('т', 'KeyN'), 'n')
  assert.equal(press('з', 'KeyP'), 'p')
  assert.equal(press('и', 'KeyB'), 'b')
  assert.equal(press('л', 'KeyK'), 'k') // Cmd/Ctrl+K
  assert.equal(press('я', 'KeyZ'), 'z') // Cmd/Ctrl+Z
  assert.equal(press('б', 'Comma'), ',')
  assert.equal(press('ю', 'Period'), '.')
  assert.equal(press('.', 'Slash'), '.')
})

test('Greek and dead keys fall back too', () => {
  assert.equal(press('ω', 'KeyV'), 'v')
  assert.equal(press('Dead', 'KeyT'), 't')
  assert.equal(press('Escape', 'Escape'), 'escape')
})

test('every single-key shortcut reads keys through shortcutKey', () => {
  for (const file of ['hooks/useGlobalShortcuts.ts', 'components/TaskRow.tsx', 'components/PlanMode.tsx']) {
    const source = readFileSync(`src/${file}`, 'utf8')
    assert.match(source, /shortcutKey\(event\)/, file)
    assert.doesNotMatch(source, /event\.key\.toLowerCase\(\)|dateForDigit\(event\.key/, file)
  }
})
