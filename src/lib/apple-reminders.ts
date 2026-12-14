// Hands a task to Apple Reminders on iPhone, iPad and Mac.
//
// Web pages can't create reminders directly, so there are two routes:
// - A Shortcut the user builds once ("Weekly to Reminders"). Weekly opens it
//   through the shortcuts:// link with the task as JSON, and the Shortcut adds a
//   reminder with the title, due date and notes.
// - The share sheet (navigator.share), where the user picks Reminders. This
//   needs no setup but only carries the title.

import type { Task } from '../types'

export const APPLE_SHORTCUT_NAME = 'Weekly to Reminders'
export const APPLE_SHORTCUT_FLAG_KEY = 'weeklie.appleShortcut'

/** Time used for the due date when a task has a day but no reminder time. */
export const DEFAULT_REMINDER_TIME = '09:00'

export type ReminderPayload = {
  title: string
  notes: string
  /** "YYYY-MM-DD HH:MM" in local time. Left out for backlog tasks, so the
   *  Shortcut's "If due has any value" check is false. */
  due?: string
}

type ReminderTask = Pick<Task, 'title' | 'note' | 'date' | 'due_time'>

export function buildReminderPayload(task: ReminderTask): ReminderPayload {
  const payload: ReminderPayload = { title: task.title.trim(), notes: task.note?.trim() ?? '' }
  if (task.date) payload.due = `${task.date} ${task.due_time ?? DEFAULT_REMINDER_TIME}`
  return payload
}

export function buildShortcutUrl(payload: ReminderPayload): string {
  const params = [
    `name=${encodeURIComponent(APPLE_SHORTCUT_NAME)}`,
    'input=text',
    `text=${encodeURIComponent(JSON.stringify(payload))}`,
  ]
  return `shortcuts://run-shortcut?${params.join('&')}`
}

/** iPhone, iPad (which reports itself as a Mac) and Mac. */
export function isAppleDevice(userAgent: string): boolean {
  return /iPhone|iPad|iPod|Macintosh/.test(userAgent)
}

export function isAppleShortcutEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(APPLE_SHORTCUT_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

export function setAppleShortcutEnabled(enabled: boolean): void {
  try {
    if (enabled) globalThis.localStorage?.setItem(APPLE_SHORTCUT_FLAG_KEY, '1')
    else globalThis.localStorage?.removeItem(APPLE_SHORTCUT_FLAG_KEY)
  } catch {
    // Private mode can block storage; the share sheet still works.
  }
}

export type SendResult = 'shortcut' | 'shared' | 'cancelled' | 'needs-setup'

/**
 * Sends a task to Reminders by the best route available.
 * Returns 'needs-setup' when neither route can run here.
 */
export async function sendTaskToAppleReminders(task: ReminderTask): Promise<SendResult> {
  if (isAppleShortcutEnabled()) {
    window.location.href = buildShortcutUrl(buildReminderPayload(task))
    return 'shortcut'
  }

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: task.title.trim() })
      return 'shared'
    } catch (error) {
      // AbortError means the user closed the share sheet.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      return 'needs-setup'
    }
  }

  return 'needs-setup'
}
