export type AuthRedirect =
  | { kind: 'signed-in' }
  | { kind: 'error'; message: string }

/** Reads how a Google sign-in ended from the URL hash or query. Must run before
 * the Supabase client consumes and clears it. */
export function readAuthRedirect(hashOrQuery: string): AuthRedirect | null {
  const params = new URLSearchParams(hashOrQuery.replace(/^[#?]/, ''))
  if (params.get('error_code') === 'signup_disabled') {
    return { kind: 'error', message: 'New accounts are not open yet.' }
  }
  if (params.get('error') || params.get('error_code')) {
    return { kind: 'error', message: 'Google sign-in did not finish. Try again.' }
  }
  return params.get('access_token') ? { kind: 'signed-in' } : null
}
