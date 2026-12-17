import { readAuthRedirect } from './auth-redirect.ts'

export type AppMode = 'demo' | 'account'

/** Chosen once per page load, so demo and account data never share a running app. */
export function resolveMode({ pathname, hash, hasStoredSession }: {
  pathname: string
  hash: string
  hasStoredSession: boolean
}): AppMode {
  const isAccount = hasStoredSession || /^\/login\/?$/.test(pathname) || readAuthRedirect(hash) !== null
  return isAccount ? 'account' : 'demo'
}

/** Supabase's own default key. Null when the URL is missing or malformed. */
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
