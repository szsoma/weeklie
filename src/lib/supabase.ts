import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { authStorageKey, hasStoredSession, resolveMode } from './app-mode'
import { readAuthRedirect } from './auth-redirect'
import { demoClient } from './demo-client'

const supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
const storageKey = authStorageKey(supabaseUrl)

// Signed-out visitors get a public demo: no Supabase, no login, and all data
// lives in their own browser storage.
export const isDemoMode = typeof window !== 'undefined' && resolveMode({
  pathname: window.location.pathname,
  hash: window.location.hash,
  hasStoredSession: hasStoredSession(storageKey),
}) === 'demo'

/** False when the environment variables are missing. The demo works anyway. */
export const isAuthConfigured = storageKey !== null && supabaseAnonKey !== ''

// Captured before createClient, which consumes and clears the hash. The
// PASSWORD_RECOVERY event alone can fire before React subscribes.
export const initialAuthRedirect =
  typeof window === 'undefined' || isDemoMode ? null : readAuthRedirect(window.location.hash)

// Without configuration main.tsx shows an error, so the fallback is never used.
export const supabase: SupabaseClient = isDemoMode || !isAuthConfigured
  ? demoClient
  : createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: storageKey ?? undefined,
    },
  })

/** For a session the server no longer knows, such as after account deletion. */
export function clearStoredSession() {
  try {
    if (storageKey) localStorage.removeItem(storageKey)
  } catch { /* storage unavailable: nothing is stored */ }
}
