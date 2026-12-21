type Address = { hash: string; search: string }

const UNFINISHED = 'Google sign-in did not finish. Try again.'

/** Why Google or Supabase sent the visitor back without signing them in, or null. */
export function readSignInError({ hash, search }: Address): string | null {
  for (const part of [hash, search]) {
    const params = new URLSearchParams(part.replace(/^[#?]/, ''))
    if (params.get('error_code') === 'signup_disabled') return 'New accounts are not open yet.'
    if (params.get('error') || params.get('error_code')) return UNFINISHED
  }
  return null
}

/** True when Google sent back a one-time code, which the Supabase client trades for a session. */
export const hasSignInCode = ({ search }: Address) => new URLSearchParams(search).has('code')

/** What to say if no session follows. Must run before the client clears the address. */
export function readSignInProblem(address: Address): string | null {
  return readSignInError(address) ?? (hasSignInCode(address) ? UNFINISHED : null)
}
