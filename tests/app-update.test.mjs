import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'

// A stand-in for the few parts of a page this uses.
let listeners, page, reloads
globalThis.window = {
  addEventListener: (type, run) => { listeners[type] = run },
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (id) => clearTimeout(id),
  location: { reload: () => { reloads += 1 } },
}
globalThis.document = {
  addEventListener: (type, run) => { listeners[type] = run },
  querySelector: () => (page.dialog ? {} : null),
  querySelectorAll: () => page.fields.map((value) => ({ value })),
  get visibilityState() { return page.visibility },
}

let copy = 0
let update
beforeEach(async () => {
  listeners = {}
  reloads = 0
  page = { dialog: false, fields: [''], visibility: 'visible' }
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
  // A fresh copy each time: it remembers whether the page was used.
  update = await import(`../src/lib/app-update.ts?${copy += 1}`)
  update.watchForUse()
})
const show = (visibility) => { page.visibility = visibility; listeners.visibilitychange?.() }

test('a new version loads at once while nobody has touched the page', () => {
  update.reloadWhenIdle()
  assert.equal(reloads, 1)
})

test('it never interrupts someone using the app', () => {
  listeners.keydown()
  update.reloadWhenIdle()
  mock.timers.tick(60_000)
  assert.equal(reloads, 0)
  show('hidden')
  mock.timers.tick(4_000)
  show('visible') // a quick look at another tab
  mock.timers.tick(60_000)
  assert.equal(reloads, 0)
  show('hidden')
  mock.timers.tick(5_000)
  assert.equal(reloads, 1)
})

test('it waits while a text or a dialog would be lost', () => {
  listeners.pointerdown()
  page.fields = ['', 'call Anna abo']
  update.reloadWhenIdle()
  show('hidden')
  mock.timers.tick(60_000)
  assert.equal(reloads, 0)
  show('visible')
  page.fields = ['']
  page.dialog = true
  show('hidden')
  mock.timers.tick(60_000)
  assert.equal(reloads, 0)
  show('visible')
  page.dialog = false
  show('hidden')
  mock.timers.tick(5_000)
  assert.equal(reloads, 1)
})
