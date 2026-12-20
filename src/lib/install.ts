// Installing Weekly to the home screen. On iPhone and iPad, a web page gets
// notifications only once it is opened from the Home Screen.

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferredPrompt: InstallPromptEvent | null = null

/** iPadOS presents itself as a Mac, so a touch screen gives it away. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** True in Safari on iPhone and iPad, where reminders can't show until Weekly is on the Home Screen. */
export function remindersNeedHomeScreen(): boolean {
  return typeof navigator !== 'undefined'
    && isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0)
    && !isStandalone()
}

/** Chrome, Edge and Android offer their own install prompt; keep it for the menu. */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => { deferredPrompt = null })
}

export function canPromptInstall(): boolean {
  return deferredPrompt !== null
}

export async function promptInstall(): Promise<boolean> {
  const prompt = deferredPrompt
  if (!prompt) return false
  deferredPrompt = null
  await prompt.prompt()
  return (await prompt.userChoice).outcome === 'accepted'
}

const HINT_KEY = 'weeklie.installHintShown'

/** True the first time on this device; the hint is not repeated after that. */
export function takeInstallHint(): boolean {
  try {
    if (localStorage.getItem(HINT_KEY)) return false
    localStorage.setItem(HINT_KEY, '1')
    return true
  } catch {
    return false
  }
}
