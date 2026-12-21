/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { MARK_DONE_ACTION, MARK_DONE_MESSAGE_TYPE, doneLink } from './lib/notifications'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>;
}

// registerType 'autoUpdate' needs the custom worker to take over at once;
// without this a deploy waits until every app window is closed.
self.skipWaiting()
clientsClaim()

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const taskId: string | undefined = event.notification.data?.taskId
  const { action } = event

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })
    // Not the privacy page or another one that knows nothing about tasks.
    const app = windows.find((client) => new URL(client.url).pathname === '/')
    if (app) {
      app.postMessage({ type: MARK_DONE_MESSAGE_TYPE, taskId, action })
      await app.focus()
      return
    }

    await self.clients.openWindow(action === MARK_DONE_ACTION && taskId ? doneLink(taskId) : '/')
  })())
})
