import type { CalendarEvent } from './calendar-feed'
import type { FeedReply, FeedRequest } from './calendar-worker'
import { writeFeedUrl } from './calendar-settings'
import { supabase } from './supabase'

/** Feeds change rarely; this keeps tab switches and week changes from refetching. */
const FRESH_MS = 15 * 60 * 1000
/** Long enough for a very large feed on a slow phone. */
const READ_TIMEOUT_MS = 20_000
const UNREADABLE = "Couldn't read that calendar."

let cache: { url: string; text: string; at: number } | null = null

/** The feed's text, through /api/ics. Throws with a message fit to show. */
export async function fetchFeed(url: string, { fresh = false } = {}): Promise<string> {
  if (!fresh && cache?.url === url && Date.now() - cache.at < FRESH_MS) return cache.text
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in to show your calendar.')
  // In the body, not the address, so the secret link stays out of request logs.
  const response = await fetch('/api/ics', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  }).catch(() => null)
  if (!response) throw new Error("Couldn't reach the calendar. Check your connection.")
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? "Couldn't load the calendar.")
  }
  const text = await response.text()
  cache = { url, text, at: Date.now() }
  return text
}

type Reader = {
  text: string
  worker: Worker
  waiting: Map<number, (events: CalendarEvent[] | null) => void>
}

let reader: Reader | null = null
let nextRequestId = 1
/** A feed that took too long, so it is not tried again on every week change. */
let unreadableText: string | null = null

function closeReader() {
  reader?.worker.terminate()
  for (const answer of reader?.waiting.values() ?? []) answer(null)
  reader = null
}

function openReader(text: string): Reader {
  closeReader()
  const opened: Reader = {
    text,
    worker: new Worker(new URL('./calendar-worker.ts', import.meta.url), { type: 'module' }),
    waiting: new Map(),
  }
  opened.worker.onmessage = ({ data }: MessageEvent<FeedReply>) => opened.waiting.get(data.id)?.(data.events)
  opened.worker.onerror = () => { if (reader === opened) closeReader() }
  reader = opened
  return opened
}

/** The feed's events from `from` up to `to`. Throws with a message fit to show. */
export async function readFeed(text: string, from: Date, to: Date): Promise<CalendarEvent[]> {
  if (text === unreadableText) throw new Error(UNREADABLE)
  const isOpen = reader?.text === text
  const current = isOpen && reader ? reader : openReader(text)
  const id = nextRequestId++
  const events = await new Promise<CalendarEvent[] | null>((resolve) => {
    const timeout = window.setTimeout(() => {
      unreadableText = text
      if (reader === current) closeReader()
    }, READ_TIMEOUT_MS)
    current.waiting.set(id, (answer) => {
      window.clearTimeout(timeout)
      current.waiting.delete(id)
      resolve(answer)
    })
    current.worker.postMessage({ id, text: isOpen ? undefined : text, from, to } satisfies FeedRequest)
  })
  if (!events) throw new Error(UNREADABLE)
  return events
}

/** Forgets the calendar on this device: the link and what was downloaded. */
export function unlinkCalendar() {
  cache = null
  closeReader()
  writeFeedUrl('')
}
