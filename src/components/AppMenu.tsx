import type { ThemeMode } from '../hooks/useTheme'
import { goToLogin } from '../lib/app-mode'
import { isAppleDevice } from '../lib/apple-reminders'
import { isStandalone } from '../lib/install'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const ITEM_CLASS =
  'flex h-11 w-full items-center rounded-xl px-3 text-left text-[15px] font-medium transition-colors hover:bg-ink/[0.06] lg:h-10 lg:text-[14px]'

const LEGAL_CLASS = 'flex h-11 items-center rounded-xl px-3 text-[13px] transition-colors hover:bg-ink/[0.06] hover:text-ink lg:h-9'

type Props = {
  theme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
  onShowAbout: () => void
  onShowFeatures: () => void
  onDeleteAccount: () => void
  onSignOut: () => void
  /** Called after any item that should close the surrounding menu. */
  onDone: () => void
}

export default function AppMenu({
  theme, onThemeChange, onShowAbout, onShowFeatures, onDeleteAccount, onSignOut, onDone,
}: Props) {
  const openAppleRemindersSetup = useStore((s) => s.openAppleRemindersSetup)
  const openKeyboardHelp = useStore((s) => s.openKeyboardHelp)
  const setWrapUpOpen = useStore((s) => s.setWrapUpOpen)
  const setPlanOpen = useStore((s) => s.setPlanOpen)
  const setPastWeeksOpen = useStore((s) => s.setPastWeeksOpen)
  const setCalendarSetupOpen = useStore((s) => s.setCalendarSetupOpen)
  const setInstallHelpOpen = useStore((s) => s.setInstallHelpOpen)
  const showToast = useStore((s) => s.showToast)
  const printWeek = () => {
    if (!isDemoMode) return window.print()
    showToast('Sign in to print your week', { label: 'Sign in', run: goToLogin })
  }
  const run = (action: () => void) => () => {
    action()
    onDone()
  }

  return (
    <>
      <div className="px-3 pt-2.5 pb-2">
        <img src="/weekly-logo-light.svg" alt="Weekly" className="logo-on-light-theme h-6 w-auto" />
        <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-dark-theme h-6 w-auto" />
      </div>
      <button type="button" onClick={run(() => setPlanOpen(true))} className={ITEM_CLASS}>Plan the week</button>
      <button type="button" onClick={run(() => setWrapUpOpen(true))} className={ITEM_CLASS}>Wrap up the week</button>
      <button type="button" onClick={run(() => setPastWeeksOpen(true))} className={ITEM_CLASS}>Past weeks</button>
      {!isDemoMode && (
        <button type="button" onClick={run(() => setCalendarSetupOpen(true))} className={ITEM_CLASS}>Show your calendar</button>
      )}
      <button type="button" onClick={run(printWeek)} className={ITEM_CLASS}>Print week</button>
      <button type="button" onClick={run(onShowFeatures)} className={ITEM_CLASS}>Features</button>
      <button type="button" onClick={run(openKeyboardHelp)} className={ITEM_CLASS}>Keyboard shortcuts</button>
      {isAppleDevice(navigator.userAgent) && (
        <button type="button" onClick={run(openAppleRemindersSetup)} className={ITEM_CLASS}>Apple Reminders</button>
      )}
      {!isStandalone() && (
        <button type="button" onClick={run(() => setInstallHelpOpen(true))} className={ITEM_CLASS}>Install app</button>
      )}
      <button type="button" onClick={run(onShowAbout)} className={ITEM_CLASS}>About</button>
      <div className="flex items-center justify-between gap-3 py-1 pl-3">
        <span className="text-[15px] font-medium lg:text-[14px]">Theme</span>
        <div className="grid grid-cols-3 rounded-xl bg-ink/[0.06] p-1" role="group" aria-label="Theme mode">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onThemeChange(option.value)}
              aria-pressed={theme === option.value}
              aria-label={`Set theme to ${option.label}`}
              className="h-9 rounded-lg px-2.5 text-[13px] font-medium text-muted aria-pressed:bg-ink aria-pressed:text-bg lg:h-7"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mx-3 my-1.5 h-px bg-rule" />
      {!isDemoMode && (
        <button type="button" onClick={run(onDeleteAccount)} className={ITEM_CLASS}>Delete account</button>
      )}
      <button type="button" onClick={run(onSignOut)} className={ITEM_CLASS}>
        {isDemoMode ? 'Reset demo data' : 'Sign out'}
      </button>
      <div className="flex gap-1 text-muted">
        <a href="/privacy" className={LEGAL_CLASS}>Privacy</a>
        <a href="/terms" className={LEGAL_CLASS}>Terms</a>
      </div>
    </>
  )
}
