import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import {
  APPLE_SHORTCUT_NAME,
  buildReminderPayload,
  buildShortcutUrl,
  isAppleDevice,
} from '../src/lib/apple-reminders.ts'

const base = { title: 'Plan the weekend', note: null, date: '2026-12-18', due_time: null }

test('a dated task without a time is due at 09:00 that day', () => {
  assert.deepEqual(buildReminderPayload(base), {
    title: 'Plan the weekend', notes: '', due: '2026-12-18 09:00',
  })
})

test('the task reminder time and note carry over', () => {
  assert.deepEqual(buildReminderPayload({ ...base, due_time: '17:30', note: ' Buy snacks ' }), {
    title: 'Plan the weekend', notes: 'Buy snacks', due: '2026-12-18 17:30',
  })
})

test('backlog tasks have no due key at all', () => {
  assert.equal('due' in buildReminderPayload({ ...base, date: null, due_time: '09:00' }), false)
})

test('the shortcut URL names the shortcut and round-trips the payload', () => {
  const payload = buildReminderPayload({ ...base, title: 'Pay rent & bills?', note: 'a=b #1' })
  const url = new URL(buildShortcutUrl(payload))
  assert.equal(url.protocol, 'shortcuts:')
  assert.equal(url.searchParams.get('name'), APPLE_SHORTCUT_NAME)
  assert.equal(url.searchParams.get('input'), 'text')
  assert.deepEqual(JSON.parse(url.searchParams.get('text')), payload)
})

test('Apple devices are detected, including iPad in desktop mode', () => {
  assert.equal(isAppleDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), true)
  assert.equal(isAppleDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), true)
  assert.equal(isAppleDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false)
  assert.equal(isAppleDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), false)
})

test('the task menu offers Apple Reminders and the app menu links the setup', async () => {
  const taskDetails = await readFile(new URL('../src/components/TaskDetails.tsx', import.meta.url), 'utf8')
  const appMenu = await readFile(new URL('../src/components/AppMenu.tsx', import.meta.url), 'utf8')
  assert.match(taskDetails, /sendTaskToAppleReminders\(task\)/)
  assert.match(taskDetails, /Add to Apple Reminders/)
  assert.match(appMenu, /Apple Reminders/)
})
