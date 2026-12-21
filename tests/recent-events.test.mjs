// The app loads only recent task history at start (see loadEvents).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const day = 24 * 60 * 60 * 1000
const ago = (days) => new Date(Date.now() - days * day).toISOString()
const event = (id, days) => ({ id, task_id: 't', type: 'moved', from_date: null, to_date: null, created_at: ago(days) })

// Stored before the demo database is first read.
const storage = new Map([['weeklie.demo.v4', JSON.stringify({
  tasks: [], week_reviews: [], habit_templates: [], habit_instances: [],
  task_events: [event('old', 120), event('edge', 55), event('recent', 3)],
})]])
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
}
globalThis.window = { location: { pathname: '/', hash: '', search: '' } }

const vite = await createServer({
  configFile: false, appType: 'custom', logLevel: 'error',
  server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { useStore } = await vite.ssrLoadModule('/src/store.ts')

test('events older than 8 weeks are not loaded', async () => {
  await useStore.getState().loadEvents()
  assert.deepEqual(useStore.getState().events.map((e) => e.id).sort(), ['edge', 'recent'])
})

test('the query filters by date on the server', () => {
  const store = readFileSync(new URL('../src/store.ts', import.meta.url), 'utf8')
  assert.match(store, /\.gte\('created_at', /)
})
