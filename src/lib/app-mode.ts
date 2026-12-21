import { hasSignInCode, readSignInError } from './auth-redirect.ts'

export type AppMode = 'demo' | 'account'

/** Chosen once per page load, so demo and account data never share a running app. */
export function resolveMode({ pathname, hash, search, hasStoredSession, signInStarted }: {
  pathname: string
  hash: string
  search: string
  hasStoredSession: boolean
  /** This browser went to Google and is waiting for its answer. */
  signInStarted: boolean
}): AppMode {
  const address = { hash, search }
  const isAccount = hasStoredSession
    || /^\/login\/?$/.test(pathname)
    || readSignInError(address) !== null
    || (signInStarted && hasSignInCode(address))
  return isAccount ? 'account' : 'demo'
}

/** Supabase's own default key for the session. Null when the URL is missing or malformed. */
export function authStorageKey(supabaseUrl: string): string | null {
  try {
    return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
  } catch {
    return null
  }
}

export function hasStoredSession(key: string | null): boolean {
  try {
    return key !== null && Boolean(globalThis.localStorage?.getItem(key))
  } catch {
    return false
  }
}

export const loginUrl = () => `${window.location.origin}/login`

/** A full page load, because it changes the mode. */
export const goToLogin = () => window.location.assign('/login')
