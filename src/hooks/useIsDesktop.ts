import { useSyncExternalStore } from "react";

// Matches Tailwind's `md` breakpoint.
const DESKTOP_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * True at or above the `md` breakpoint. Layouts branch on this instead of
 * rendering both trees and hiding one with CSS: a hidden duplicate tree
 * would mount every task twice (duplicate popover ids, drag ids and
 * keyboard targets).
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
