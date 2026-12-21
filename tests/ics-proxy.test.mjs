import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { handleIcs, isPublicAddress } from '../api/ics.ts'

const ENV = { VITE_SUPABASE_URL: 'https://project.supabase.test', VITE_SUPABASE_ANON_KEY: 'key' }
const FEED = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

/** Answers the session check, and hands every other request to `calendar`. */
function stubFetch(calendar = () => new Response(FEED), session = () => new Response('{}')) {
  const requests = []
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(ENV.VITE_SUPABASE_URL)) return session(options)
    requests.push(String(url))
    return calendar(String(url), options)
  }
  return requests
}

async function ask(url, authorization = 'Bearer token') {
  const response = await handleIcs(new Request('https://weekly.test/api/ics', {
    method: 'POST', headers: { authorization }, body: JSON.stringify({ url }),
  }), ENV)
  const text = await response.text()
  return { status: response.status, text, error: response.ok ? null : JSON.parse(text).error }
}

test('only addresses on the public internet are allowed', () => {
  for (const address of [
    '127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '192.0.0.8', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.1',
    '::', '::1', 'fd00::1', 'fe80::1', 'fec0::1', 'ff02::1', '100::1', '2001:db8::1', '3fff::1',
    // IPv4 addresses wrapped in IPv6, which is how a private one could slip through.
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '::7f00:1', '64:ff9b::7f00:1', '64:ff9b:1::7f00:1', '2002:7f00:1::', '2001:0:7f00:1::',
    'not an address', '',
  ]) assert.equal(isPublicAddress(address), false, address)
  for (const address of ['142.250.180.14', '1.1.1.1', '17.253.144.10', '2a00:1450:4001:82b::200e', '2607:f8b0:4004:800::200e', '2620:149:af0::10', '2001:4860:4860::8888']) {
    assert.equal(isPublicAddress(address), true, address)
  }
})

test('a feed is passed on to someone signed in, and to nobody else', async () => {
  const requests = stubFetch()
  assert.deepEqual(await ask('webcal://1.1.1.1/a.ics'), { status: 200, text: FEED, error: null })
  assert.deepEqual(requests, ['https://1.1.1.1/a.ics'])

  assert.equal((await ask('https://1.1.1.1/a.ics', 'Basic abc')).status, 401)
  stubFetch(undefined, () => new Response('{}', { status: 401 }))
  assert.equal((await ask('https://1.1.1.1/a.ics')).status, 401)
})

test('no request is left waiting forever', async () => {
  const signals = []
  const answer = (body) => (...args) => {
    signals.push(args.at(-1).signal)
    return new Response(body)
  }
  stubFetch(answer(FEED), answer('{}'))
  assert.equal((await ask('https://1.1.1.1/a.ics')).status, 200)
  assert.deepEqual(signals.map((signal) => signal instanceof AbortSignal), [true, true])
})

test('private addresses are refused, also after a redirect', async () => {
  const requests = stubFetch(() => new Response(null, { status: 302, headers: { location: 'https://[::ffff:127.0.0.1]/a.ics' } }))
  for (const url of ['https://127.0.0.1/a.ics', 'https://[::ffff:127.0.0.1]/a.ics', 'https://2130706433/a.ics', 'https://1.1.1.1/a.ics']) {
    const { status, error } = await ask(url)
    assert.equal(status, 502, url)
    assert.match(error, /public internet/, url)
  }
  assert.deepEqual(requests, ['https://1.1.1.1/a.ics'])
})

test('technical errors are not passed on', async () => {
  stubFetch(() => { throw Object.assign(new Error('connect ECONNREFUSED 1.1.1.1:443'), { code: 'ECONNREFUSED' }) })
  for (const url of ['https://no-such-host.invalid/a.ics', 'https://1.1.1.1/a.ics']) {
    const { status, error } = await ask(url)
    assert.equal(status, 502)
    assert.equal(error, "Couldn't reach the calendar. Check the link and try again.")
  }
})

test('problems with the link are explained', async () => {
  stubFetch(() => new Response('<html>Sign in</html>'))
  assert.match((await ask('https://1.1.1.1/a')).error, /not an iCalendar/)
  assert.match((await ask('http://1.1.1.1/a.ics')).error, /https/)
  assert.match((await ask('nonsense')).error, /not a calendar link/)
  stubFetch(() => new Response('gone', { status: 404 }))
  assert.match((await ask('https://1.1.1.1/a.ics')).error, /404/)
})
