import { useSyncExternalStore } from 'react'

// Tailwind's `lg` breakpoint. Below it, seven columns are too narrow to read.
const BOARD_QUERY = '(min-width: 1024px)'

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(BOARD_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * True when the week board fits; otherwise the week list shows. Components
 * branch on this instead of hiding one layout with CSS, which would mount
 * every task twice (duplicate drag ids and keyboard targets).
 */
export function useIsBoard(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(BOARD_QUERY).matches, () => true)
}
