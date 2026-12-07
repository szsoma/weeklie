/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { MARK_DONE_MESSAGE_TYPE } from './lib/notifications'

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
  const taskId = event.notification.data?.taskId

  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })

    for (const client of clientsList) {
      client.postMessage({
        type: MARK_DONE_MESSAGE_TYPE,
        taskId,
        action: event.action,
      })
      if ('focus' in client) await client.focus()
      return
    }

    await self.clients.openWindow('/')
  })())
})
