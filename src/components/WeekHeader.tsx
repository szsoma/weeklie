import { useEffect, useState } from 'react'
import { formatDate, formatWeekLabel, formatWeekMeta, getWeekStart, nextWeek, parseDateKey, prevWeek } from '../dates'
import type { ThemeMode } from '../hooks/useTheme'
import { useToday } from '../hooks/useToday'
import { goToToday } from '../lib/navigation'
import { useStore } from '../store'
import AppMenu from './AppMenu'
import { ChevronLeftIcon, ChevronRightIcon, MoreIcon } from './icons'

type Props = {
  board: boolean
  onShowAbout: () => void
  onShowFeatures: () => void
  onForgetDevice: () => void
  theme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
}

export default function WeekHeader({ board, ...menuProps }: Props) {
  const weekStart = useStore((s) => s.currentWeekStart)
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart)
  const setWrapUpOpen = useStore((s) => s.setWrapUpOpen)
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
        <button type="button" onClick={() => setWrapUpOpen(true)} className="secondary-btn ml-auto h-9! px-3.5! text-[14px]!">
          Wrap up
        </button>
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
    </header>
  )
}
