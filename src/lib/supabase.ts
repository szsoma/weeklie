import { createClient } from '@supabase/supabase-js'
import { readAuthRedirect } from './pin'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const ownerEmail = import.meta.env.VITE_OWNER_EMAIL?.trim() ?? ''

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in values.'
  )
}

// Captured before createClient, which consumes and clears the hash. The
// PASSWORD_RECOVERY event alone can fire before React subscribes.
export const initialAuthRedirect =
  typeof window === 'undefined' ? null : readAuthRedirect(window.location.hash)

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
