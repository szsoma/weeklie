import { goToLogin } from './app-mode'
import { isDemoMode } from './supabase'
import { useStore } from '../store'

/** Prints the visible week (see PrintWeek). The demo asks to sign in instead. */
export function printWeek(): void {
  if (!isDemoMode) {
    window.print()
    return
  }
  useStore.getState().showToast('Sign in to print your week', { label: 'Sign in', run: goToLogin })
}
