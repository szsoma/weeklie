import { useCallback, useEffect, useRef, useState } from 'react'
import { formatDate, formatWeekLabel, formatWeekMeta, getWeekStart, nextWeek, parseDateKey, prevWeek } from '../dates'
import type { ThemeMode } from '../hooks/useTheme'
import { useToday } from '../hooks/useToday'
import { goToToday } from '../lib/navigation'
import { getWeekFocus } from '../lib/week-focus'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'
import AppMenu from './AppMenu'
import WeekFocus from './WeekFocus'
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, MoreIcon } from './icons'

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
  const openPlan = useStore((s) => s.openPlan)
  const focus = useStore((s) => getWeekFocus(s.reviews, s.currentWeekStart))
  const tagFilter = useStore((s) => s.tagFilter)
  const setTagFilter = useStore((s) => s.setTagFilter)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const thisWeekShown = formatDate(weekStart) === formatDate(getWeekStart(parseDateKey(useToday())))
  const [weekNumber] = formatWeekMeta(weekStart).split(' · ')
  const dates = formatWeekLabel(weekStart)

  /** Leaves focus on the button. A dialog opened from the menu hands it back there when it closes. */
  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    menuButton.current?.focus()
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen, closeMenu])

  const thisWeekButton = !thisWeekShown && (
    <button
      type="button"
      onClick={goToToday}
      title="Go to this week (T)"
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
      {/* Over the bar at the bottom of a phone, which the open menu reaches. */}
      <header className={`relative z-40 mx-auto flex w-full flex-none items-end gap-2 ${board ? 'px-6 pt-4 pb-3.5' : 'max-w-[680px] px-4 pt-4 pb-2'}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 pl-0.5 text-[14px] font-medium whitespace-nowrap text-muted tabular-nums">
            {board || !thisWeekShown ? dates : `${weekNumber} · ${dates}`}
            {!board && thisWeekButton}
          </div>
          <h1 className={`leading-[1.1] font-semibold tracking-[-0.025em] whitespace-nowrap ${board ? 'text-[24px]' : 'text-[30px]'}`}>
            {board || !thisWeekShown ? weekNumber : 'This week'}
          </h1>
        </div>
        <div className={`flex items-center ${board ? 'ml-1 gap-0.5' : '-mr-2 ml-auto'}`}>
          <button type="button" aria-label="Previous week" title="Previous week ( , )" onClick={() => setCurrentWeekStart(prevWeek(weekStart))} className="icon-btn">
            <ChevronLeftIcon className="size-5" />
          </button>
          <button type="button" aria-label="Next week" title="Next week ( . )" onClick={() => setCurrentWeekStart(nextWeek(weekStart))} className="icon-btn">
            <ChevronRightIcon className="size-5" />
          </button>
          {board && thisWeekButton && <div className="ml-1.5">{thisWeekButton}</div>}
        </div>
        {board && (
          <button type="button" title="Plan the week (P)" onClick={() => openPlan()} className="secondary-btn ml-auto h-9! px-3.5! text-[14px]!">
            Plan
          </button>
        )}
        {board && (
          <button type="button" title="Wrap up the week (W)" onClick={() => setWrapUpOpen(true)} className="secondary-btn h-9! px-3.5! text-[14px]!">
            Wrap up
          </button>
        )}
        <div className={`relative ${board ? '' : '-mr-2'}`}>
          <button
            ref={menuButton}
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
              <div className="fixed inset-0 z-30" onClick={closeMenu} aria-hidden />
              {/* Taller than a small phone, so it scrolls. The limit is where it starts plus a margin. */}
              <div
                className={`floating absolute top-full right-0 z-40 mt-1 w-72 overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${
                  isDemoMode && !board ? 'max-h-[calc(100dvh-9rem)]' : 'max-h-[calc(100dvh-5.5rem)]'
                }`}
              >
                <AppMenu {...menuProps} onDone={closeMenu} />
              </div>
            </>
          )}
        </div>
        {isDemoMode && board && <a href="/login" className={`${SIGN_IN_CLASS} h-9`}>Sign in</a>}
      </header>
      <div className={`mx-auto flex w-full flex-none items-center gap-2 ${board ? '-mt-2.5 px-6 pb-2' : 'max-w-[680px] px-4 pb-1'}`}>
        {/* Keyed by week, so an edit in progress does not follow to another week. */}
        <WeekFocus key={formatDate(weekStart)} weekStart={weekStart} focus={focus} />
        {tagFilter && (
          <button
            type="button"
            onClick={() => setTagFilter(null)}
            title="Show every task (Esc)"
            aria-label={`Showing only #${tagFilter}. Show every task`}
            className="ml-auto inline-flex h-8 flex-none items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[14px] font-semibold text-accent"
          >
            Showing #{tagFilter}
            <CloseIcon className="size-3.5" />
          </button>
        )}
      </div>
    </>
  )
}
