export type AuthRedirect =
  | { kind: 'recovery' }
  | { kind: 'signed-in' }
  | { kind: 'error'; message: string }

/** Reads a Supabase email-link redirect from the URL hash. Must run before the
 * Supabase client consumes and clears the hash. */
export function readAuthRedirect(hash: string): AuthRedirect | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error') || params.get('error_code')) {
    const description = params.get('error_description') ?? 'This link did not work'
    return { kind: 'error', message: `${description}. Request a new link.` }
  }
  if (!params.get('access_token')) return null
  return { kind: params.get('type') === 'recovery' ? 'recovery' : 'signed-in' }
}
