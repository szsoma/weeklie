import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sw = readFileSync(new URL('../src/sw.ts', import.meta.url), 'utf8')

// registerType 'autoUpdate' with strategies 'injectManifest' only works if the
// custom worker activates itself; otherwise a deploy waits until every app
// window is closed and installed PWAs keep serving the old precached build.
test('service worker activates new deploys immediately', () => {
  assert.match(sw, /self\.skipWaiting\(\)/)
  assert.match(sw, /import \{ clientsClaim \} from 'workbox-core'/)
  assert.match(sw, /clientsClaim\(\)/)
})
