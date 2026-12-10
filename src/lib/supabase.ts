import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readAuthRedirect } from './pin'
import { DEMO_EMAIL, demoClient } from './demo-client'

// /demo runs a public demo: no Supabase, no login, and all data lives in the
// visitor's own browser storage.
export const isDemoMode =
  typeof window !== 'undefined' && /^\/demo(\/|$)/.test(window.location.pathname)

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const ownerEmail = isDemoMode ? DEMO_EMAIL : import.meta.env.VITE_OWNER_EMAIL?.trim() ?? ''

if (!isDemoMode && (!supabaseUrl || !supabaseAnonKey)) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in values.'
  )
}

// Captured before createClient, which consumes and clears the hash. The
// PASSWORD_RECOVERY event alone can fire before React subscribes.
export const initialAuthRedirect =
  typeof window === 'undefined' || isDemoMode ? null : readAuthRedirect(window.location.hash)

export const supabase: SupabaseClient = isDemoMode
  ? demoClient
  : createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
