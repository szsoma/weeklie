import { toLocalDateKey } from '../dates.ts'
import { MARK_DONE_ACTION } from './notifications.ts'
import type { Task } from '../types.ts'

const CHECK_EVERY_MS = 10_000
/** Later than this, a reminder says when it was due. */
const LATE_MS = 60_000

type ReminderStop = () => void
type NotificationOptionsWithActions = NotificationOptions & {
  actions?: Array<{ action: string; title: string }>;
  data?: { taskId: string };
}

/** When the task's reminder is due today, as a timestamp. Null if it isn't. */
function dueToday(task: Task, now: Date): number | null {
  if (!task.due_time || task.done || task.deleted_at !== null || task.date !== toLocalDateKey(now)) return null
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(task.due_time)) return null
  const [hours, minutes] = task.due_time.split(':').map(Number)
  return new Date(now).setHours(hours, minutes, 0, 0)
}

async function showReminder(task: Task, isLate: boolean) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return

  const registration = await navigator.serviceWorker?.ready.catch(() => null)
  const options: NotificationOptionsWithActions = {
    body: [isLate && `Was due at ${task.due_time}.`, task.note].filter(Boolean).join(' '),
    tag: `weeklie-task-${task.id}`,
    data: { taskId: task.id },
    requireInteraction: false,
    actions: [{ action: MARK_DONE_ACTION, title: 'Mark done' }],
  }

  if (registration?.showNotification) {
    await registration.showNotification(task.title, options)
    return
  }

  const notification = new Notification(task.title, options)
  notification.onclick = () => window.focus()
}

export async function requestReminderPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied'
  if (Notification.permission === 'default') {
    return Notification.requestPermission()
  }
  return Notification.permission
}

/**
 * Shows today's reminders as they come due. It looks every few seconds rather
 * than setting a timer per task: timers stop while the computer sleeps, and the
 * first look afterwards finds what came due in the meantime.
 */
export function startReminderScheduler(getTasks: () => Task[]): ReminderStop {
  let seenUntil = Date.now()
  const check = () => {
    const now = new Date()
    for (const task of getTasks()) {
      const due = dueToday(task, now)
      if (due === null || due <= seenUntil || due > now.getTime()) continue
      showReminder(task, now.getTime() - due > LATE_MS)
        .catch((error) => console.error('showReminder failed', error))
    }
    seenUntil = now.getTime()
  }

  const intervalId = window.setInterval(check, CHECK_EVERY_MS)
  return () => window.clearInterval(intervalId)
}
