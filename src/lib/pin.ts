export const PIN_LENGTH = 4

// Hosted Supabase rejects passwords shorter than 6 characters, so a 4-digit
// PIN is stored behind a fixed prefix. The prefix adds no secrecy: guessing
// is limited by Supabase's sign-in rate limit, not by this padding.
const PIN_PASSWORD_PREFIX = 'weekly-pin-'

const PIN_PATTERN = /^[0-9]{4}$/

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin)
}

/** Maps what was typed on the lock screen to the Supabase password. Anything
 * that is not a 4-digit PIN is passed through, so a pre-existing longer PIN
 * keeps working until it is reset. */
export function pinToPassword(input: string): string {
  return isValidPin(input) ? `${PIN_PASSWORD_PREFIX}${input}` : input
}

export function validateNewPin(pin: string, confirmation: string): string | null {
  if (!isValidPin(pin)) return `Your PIN must be exactly ${PIN_LENGTH} digits.`
  if (pin !== confirmation) return 'The two PINs do not match.'
  return null
}

export type AuthRedirect =
  | { kind: 'recovery' }
  | { kind: 'error'; message: string }

/** Reads a Supabase email-link redirect from the URL hash. Must run before the
 * Supabase client consumes and clears the hash. */
export function readAuthRedirect(hash: string): AuthRedirect | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error') || params.get('error_code')) {
    const description = params.get('error_description')
    return {
      kind: 'error',
      message: description
        ? `${description}. Request a new reset link.`
        : 'This reset link did not work. Request a new one.',
    }
  }
  if (params.get('type') === 'recovery') return { kind: 'recovery' }
  return null
}
