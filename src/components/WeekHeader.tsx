import { useEffect, useState } from 'react'
import { formatDate, formatWeekLabel, formatWeekMeta, getWeekId, getWeekStart, nextWeek, parseDateKey, prevWeek } from '../dates'
import type { ThemeMode } from '../hooks/useTheme'
import { useToday } from '../hooks/useToday'
import { goToToday } from '../lib/navigation'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'
import AppMenu from './AppMenu'
import { ChevronLeftIcon, ChevronRightIcon, MoreIcon } from './icons'

const SIGN_IN_CLASS =
  'inline-flex items-center rounded-xl bg-ink px-3.5 text-[14px] font-semibold whitespace-nowrap text-bg transition-opacity hover:opacity-80'

type Props = {
  board: boolean
  onShowAbout: () => void
  onShowFeatures: () => void
  onDeleteAccount: () => void
  onSignOut: () => void
  theme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
}

export default function WeekHeader({ board, ...menuProps }: Props) {
  const weekStart = useStore((s) => s.currentWeekStart)
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart)
  const setWrapUpOpen = useStore((s) => s.setWrapUpOpen)
  const setPlanOpen = useStore((s) => s.setPlanOpen)
  const intention = useStore((s) => s.reviews.find((r) => r.week_id === getWeekId(s.currentWeekStart))?.intention?.trim() ?? '')
  const [menuOpen, setMenuOpen] = useState(false)
  const thisWeekShown = formatDate(weekStart) === formatDate(getWeekStart(parseDateKey(useToday())))
  const [weekNumber] = formatWeekMeta(weekStart).split(' · ')
  const dates = formatWeekLabel(weekStart)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const thisWeekButton = !thisWeekShown && (
    <button
      type="button"
      onClick={goToToday}
      className={board ? 'secondary-btn h-9! px-3.5! text-[14px]!' : '-my-3 h-11 font-semibold text-accent'}
    >
      This week
    </button>
  )

  return (
    <>
      {/* Phones have no room left in the header itself. */}
      {isDemoMode && !board && (
        <div className="mx-auto flex w-full max-w-[680px] flex-none items-center justify-between px-4 pt-3">
          <img src="/weekly-logo-light.svg" alt="Weekly" className="logo-on-light-theme h-6 w-auto" />
          <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-dark-theme h-6 w-auto" />
          <a href="/login" className={`${SIGN_IN_CLASS} h-11`}>Sign in</a>
        </div>
      )}
      <header className={`relative z-20 mx-auto flex w-full flex-none items-end gap-2 ${board ? 'px-6 pt-4 pb-3.5' : 'max-w-[680px] px-4 pt-4 pb-2'}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 pl-0.5 text-[14px] font-medium whitespace-nowrap text-muted tabular-nums">
            {board || !thisWeekShown ? dates : `${weekNumber} · ${dates}`}
            {!board && thisWeekButton}
          </div>
          <h1 className={`leading-[1.1] font-semibold tracking-[-0.025em] whitespace-nowrap ${board ? 'text-[24px]' : 'text-[30px]'}`}>
            {board || !thisWeekShown ? weekNumber : 'This week'}
          </h1>
        </div>
        {board && intention && (
          <button
            type="button"
            onClick={() => setPlanOpen(true)}
            title="Change this week's aim"
            className="mb-0.5 ml-3 min-w-0 truncate rounded-lg px-2 py-1 text-left text-[15px] text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
          >
            {intention}
          </button>
        )}
        <div className={`flex items-center ${board ? 'ml-1 gap-0.5' : '-mr-2 ml-auto'}`}>
          <button type="button" aria-label="Previous week" onClick={() => setCurrentWeekStart(prevWeek(weekStart))} className="icon-btn">
            <ChevronLeftIcon className="size-5" />
          </button>
          <button type="button" aria-label="Next week" onClick={() => setCurrentWeekStart(nextWeek(weekStart))} className="icon-btn">
            <ChevronRightIcon className="size-5" />
          </button>
          {board && thisWeekButton && <div className="ml-1.5">{thisWeekButton}</div>}
        </div>
        {board && (
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => setPlanOpen(true)} className="secondary-btn h-9! px-3.5! text-[14px]!">
              Plan
            </button>
            <button type="button" onClick={() => setWrapUpOpen(true)} className="secondary-btn h-9! px-3.5! text-[14px]!">
              Wrap up
            </button>
          </div>
        )}
        <div className={`relative ${board ? '' : '-mr-2'}`}>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen(!menuOpen)}
            className="icon-btn"
          >
            <MoreIcon />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} aria-hidden />
              <div className="floating absolute top-full right-0 z-40 mt-1 w-72 rounded-2xl p-1.5">
                <AppMenu {...menuProps} onDone={() => setMenuOpen(false)} />
              </div>
            </>
          )}
        </div>
        {isDemoMode && board && <a href="/login" className={`${SIGN_IN_CLASS} h-9`}>Sign in</a>}
      </header>
    </>
  )
}
