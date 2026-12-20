import { supabase } from './supabase'

/** Feeds change rarely; this keeps tab switches and week changes from refetching. */
const FRESH_MS = 15 * 60 * 1000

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

export function forgetFeed() {
  cache = null
}
