import type { SupabaseClient } from '@supabase/supabase-js'
import { authStorageKey, hasStoredSession, resolveMode } from './app-mode'
import { readSignInProblem } from './auth-redirect'
import { demoClient } from './demo-client'

const supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
const storageKey = authStorageKey(supabaseUrl)

// Signed-out visitors get a public demo: no Supabase, no login, and all data
// lives in their own browser storage.
export const isDemoMode = typeof window !== 'undefined' && resolveMode({
  pathname: window.location.pathname,
  hash: window.location.hash,
  search: window.location.search,
  hasStoredSession: hasStoredSession(storageKey),
  signInStarted: hasStoredSession(storageKey && `${storageKey}-code-verifier`),
}) === 'demo'

/** False when the environment variables are missing. The demo works anyway. */
export const isAuthConfigured = storageKey !== null && supabaseAnonKey !== ''

/** What went wrong if returning from Google brings no session. Null when this page load isn't a return. */
export const signInProblem = typeof window === 'undefined' || isDemoMode ? null : readSignInProblem(window.location)

/** The demo's client, until connectAccount replaces it. Nothing renders before that. */
export let supabase: SupabaseClient = demoClient

/**
 * Account mode only. The library is a third of all the code, so it is its own
 * download and visitors of the demo don't wait for it.
 */
export async function connectAccount(): Promise<void> {
  const { createClient } = await import('@supabase/supabase-js')
  supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Google's answer then works only in the browser that asked. Without this,
      // a link could sign anyone in to the account of whoever made it.
      flowType: 'pkce',
      storageKey: storageKey ?? undefined,
    },
  })
}

/** The server could not be reached, which says nothing about being signed in. */
export const isConnectionError = (error: { name: string } | null) => error?.name === 'AuthRetryableFetchError'

/** For a session the server no longer knows, such as after account deletion. */
export function clearStoredSession() {
  try {
    if (storageKey) localStorage.removeItem(storageKey)
  } catch { /* storage unavailable: nothing is stored */ }
}
