/** Long enough for a change that was just made to reach the server. */
const SETTLE_MS = 5_000

let used = false

/** Call once at startup, so an update knows whether anyone has touched the page. */
export function watchForUse() {
  const mark = () => { used = true }
  window.addEventListener('pointerdown', mark, { capture: true, once: true })
  window.addEventListener('keydown', mark, { capture: true, once: true })
}

/** An open dialog, or text in a field: a reload would lose it. */
function hasOpenWork(): boolean {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="checkbox"]), textarea')
  return document.querySelector('[role="dialog"]') !== null || Array.from(fields).some((field) => field.value !== '')
}

/**
 * A new version was just installed, usually seconds after the app opened. Load
 * it at once if nobody has done anything yet. Otherwise wait until the app is
 * out of sight with nothing half-written in it.
 */
export function reloadWhenIdle() {
  if (!used) {
    window.location.reload()
    return
  }
  let timer: number | undefined
  const check = () => {
    window.clearTimeout(timer)
    if (document.visibilityState !== 'hidden') return
    timer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden' && !hasOpenWork()) window.location.reload()
    }, SETTLE_MS)
  }
  document.addEventListener('visibilitychange', check)
  check()
}
