// Fetches a calendar's .ics feed for a signed-in user. Browsers can't read
// most feeds themselves (Google sends no CORS headers), so the app asks here.
//
// It is not an open proxy: the caller must send a valid Supabase session, the
// address must be public https, and the answer must be an iCalendar file of a
// limited size. The feed address comes in the request body, not the URL, so
// it stays out of request logs, and it is not stored.
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

const MAX_BYTES = 5 * 1024 * 1024
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 3

type Env = Record<string, string | undefined>

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** False for loopback, private, link-local and other addresses that aren't on the internet. */
export function isPublicAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) return isPublicAddress(mapped[1])
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number)
    if (a === 0 || a === 10 || a === 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a >= 224) return false
    return true
  }
  if (isIP(address) === 6) {
    const lower = address.toLowerCase()
    if (lower === '::' || lower === '::1') return false
    if (/^f[cd]/.test(lower)) return false // unique local
    if (/^fe[89ab]/.test(lower)) return false // link-local
    if (/^ff/.test(lower)) return false // multicast
    return true
  }
  return false
}

async function assertPublicHost(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new Error('The link must start with https:// or webcal://.')
  if (url.username || url.password) throw new Error('The link must not contain a password.')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
    throw new Error('That address is not on the public internet.')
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
      throw new Error('The calendar is too large.')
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
    let response: Response | null = null
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(target)
      response = await fetch(target, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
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
    const message = error instanceof Error && error.name !== 'TimeoutError' && error.name !== 'TypeError'
      ? error.message
      : "Couldn't reach the calendar."
    return fail(502, message)
  }
}

export function POST(request: Request): Promise<Response> {
  return handleIcs(request, process.env)
}
