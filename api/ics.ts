// Fetches a calendar's .ics feed for a signed-in user. Browsers can't read
// most feeds themselves (Google sends no CORS headers), so the app asks here.
//
// It is not an open proxy: the caller must send a valid Supabase session, the
// address must be public https, and the answer must be an iCalendar file of a
// limited size. The feed address comes in the request body, not the URL, so
// it stays out of request logs, and it is not stored.
import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

const MAX_BYTES = 5 * 1024 * 1024
/** For the session check, and again for the whole download with its redirects. */
const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3

type Env = Record<string, string | undefined>

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** A problem fit to show. Anything else gets a general message, so that technical details stay here. */
class FeedError extends Error {}

// Special-purpose addresses: this machine, private networks, cloud metadata
// (169.254.169.254), documentation, tunnels, multicast. See the IANA registries.
const RESERVED = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) RESERVED.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as const) RESERVED.addSubnet(network, prefix, 'ipv6')

/** The IPv6 range handed out to networks. */
const GLOBAL_V6 = new BlockList()
GLOBAL_V6.addSubnet('2000::', 3, 'ipv6')

/** False for loopback, private, link-local and other addresses that aren't on the internet. */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address)
  if (version === 4) return !RESERVED.check(address, 'ipv4')
  // An IPv4 address wrapped in IPv6 is outside the global range, so it can't
  // carry a private one past this check.
  return version === 6 && GLOBAL_V6.check(address, 'ipv6') && !RESERVED.check(address, 'ipv6')
}

async function assertPublicHost(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new FeedError('The link must start with https:// or webcal://.')
  if (url.username || url.password) throw new FeedError('The link must not contain a password.')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
    throw new FeedError('That address is not on the public internet.')
  }
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new FeedError('The calendar is too large.')
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

async function isSignedIn(authorization: string | null, env: Env): Promise<boolean> {
  const supabaseUrl = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL
  const anonKey = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY
  if (!authorization?.startsWith('Bearer ') || !supabaseUrl || !anonKey) return false
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { authorization, apikey: anonKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null)
  return response?.ok === true
}

export async function handleIcs(request: Request, env: Env): Promise<Response> {
  if (!await isSignedIn(request.headers.get('authorization'), env)) {
    return fail(401, 'Sign in to show your calendar.')
  }

  const body = await request.json().catch(() => null) as { url?: unknown } | null
  const raw = typeof body?.url === 'string' ? body.url.trim() : ''
  let target: URL
  try {
    target = new URL(raw.replace(/^webcals?:\/\//i, 'https://'))
  } catch {
    return fail(400, 'That is not a calendar link.')
  }

  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    let response: Response | null = null
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(target)
      response = await fetch(target, {
        redirect: 'manual',
        signal,
        headers: { accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1', 'user-agent': 'WeeklyCalendarFetcher/1.0' },
      })
      const location = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && location) {
        target = new URL(location, target)
        response = null
        continue
      }
      break
    }
    if (!response) return fail(502, 'The calendar redirected too many times.')
    if (!response.ok) return fail(502, `The calendar answered with an error (${response.status}).`)
    const body = await readLimited(response)
    if (!/^\s*BEGIN:VCALENDAR/i.test(body)) return fail(502, 'That link is not an iCalendar (.ics) feed.')
    return new Response(body, {
      headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' },
    })
  } catch (error) {
    return fail(502, error instanceof FeedError
      ? error.message
      : "Couldn't reach the calendar. Check the link and try again.")
  }
}

export function POST(request: Request): Promise<Response> {
  return handleIcs(request, process.env)
}
