import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, useDndContext } from '@dnd-kit/core'
import type { Session } from '@supabase/supabase-js'
import AuthScreen from './components/AuthScreen'
import type { MenuDialog } from './components/Dialogs'
import LoadProblem from './components/LoadProblem'
import PrintWeek, { PrintSignIn } from './components/PrintWeek'
import Toast from './components/Toast'
import WeekBoard from './components/WeekBoard'
import WeekFlow from './components/WeekFlow'
import WeekHeader from './components/WeekHeader'
import { formatDate, getWeekStart, parseDateKey } from './dates'
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts'
import { useIsBoard } from './hooks/useIsBoard'
import { useTaskDrag } from './hooks/useTaskDrag'
import { useTheme } from './hooks/useTheme'
import { useToday } from './hooks/useToday'
import { unlinkCalendar } from './lib/calendar-client'
import { getTaskIdToComplete, readDoneLink } from './lib/notifications'
import { loadHabitWeek } from './lib/habit-startup'
import { startReminderScheduler } from './lib/reminders'
import { startWeeklyHabitScheduler } from './lib/scheduler'
import { isConnectionError, isDemoMode, signInProblem, supabase } from './lib/supabase'
import { useStore } from './store'

const CONNECTION_WAIT_MS = 10_000
/** Coming back to the app sooner than this shows what was already loaded. */
const REFRESH_AFTER_MS = 60_000

// A separate download, so the week itself shows sooner. It starts right away
// rather than at the first press: a deploy in between would remove the file.
const Dialogs = lazy(() => import('./components/Dialogs').catch((error) => {
  console.error('The dialogs did not load', error)
  useStore.getState().showToast("Part of Weekly didn't load", { label: 'Reload', run: () => window.location.reload() })
  return { default: () => null }
}))

function TaskDragOverlay() {
  const { active } = useDndContext()
  const activeTask = useStore(s =>
    active?.id ? s.tasks.find(t => t.id === active.id) ?? null : null
  )

  if (!activeTask) return null

  return (
    <DragOverlay dropAnimation={null}>
      <div className="floating cursor-grabbing rounded-xl px-3.5 py-2.5 text-[15px] leading-snug font-semibold">
        <span className="line-clamp-2">{activeTask.title}</span>
      </div>
    </DragOverlay>
  )
}

export default function App() {
  const isBoard = useIsBoard()
  const todayKey = useToday()
  // Applies the saved theme on load, so it lives here and not in the menu.
  const { theme, setTheme } = useTheme()
  const toast = useStore(s => s.toast)
  const showToast = useStore(s => s.showToast)
  const dismissToast = useStore(s => s.dismissToast)
  const load = useStore(s => s.load)
  const loadHabitInstancesForWeek = useStore(s => s.loadHabitInstancesForWeek)
  const generateHabitInstancesForWeek = useStore(s => s.generateHabitInstancesForWeek)
  const currentWeekStart = useStore(s => s.currentWeekStart)
  const isLoading = useStore(s => s.isLoading)
  const loadFailed = useStore(s => s.loadFailed)
  const loadedAt = useStore(s => s.loadedAt)
  const toggleDone = useStore(s => s.toggleDone)
  const setCurrentWeekStart = useStore(s => s.setCurrentWeekStart)
  const clearSessionData = useStore(s => s.clearSessionData)

  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [connectionFailed, setConnectionFailed] = useState(false)
  const [signInError, setSignInError] = useState(signInProblem)
  const loadedUserId = useRef<string | null>(null)
  const [menuDialog, setMenuDialog] = useState<MenuDialog | null>(null)
  const userId = session?.user.id ?? null

  useGlobalShortcuts(isBoard)
  const drag = useTaskDrag()

  // Left open overnight from Sunday, the app follows today into the new week.
  const previousToday = useRef(todayKey)
  useEffect(() => {
    const weekOf = (key: string) => getWeekStart(parseDateKey(key))
    const shown = formatDate(useStore.getState().currentWeekStart)
    if (shown === formatDate(weekOf(previousToday.current)) && shown !== formatDate(weekOf(todayKey))) {
      void setCurrentWeekStart(weekOf(todayKey))
    }
    previousToday.current = todayKey
  }, [todayKey, setCurrentWeekStart])

  useEffect(() => {
    // Supabase retries for almost a minute before it reports a dead connection.
    // A session that still arrives later replaces the message.
    const slowConnection = window.setTimeout(() => setConnectionFailed(true), CONNECTION_WAIT_MS)
    const applySession = (next: Session | null) => {
      window.clearTimeout(slowConnection)
      // Another tab signed in to a different account: start clean.
      if (next && loadedUserId.current && next.user.id !== loadedUserId.current) {
        unlinkCalendar()
        window.location.reload()
        return
      }
      loadedUserId.current = next?.user.id ?? null
      setSession(next)
      if (next) setSignInError(null)
      if (!next) {
        clearSessionData()
        // A private address, so it must not wait here for whoever signs in next.
        unlinkCalendar()
      }
      setAuthReady(true)
    }
    supabase.auth.getSession().then(({ data, error }) => {
      // Offline with an expired token. The session is still stored.
      if (isConnectionError(error)) setConnectionFailed(true)
      else applySession(data.session)
    }).catch(() => setConnectionFailed(true))
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // Also null when the network is down, so getSession above decides.
      if (event === 'INITIAL_SESSION') return
      applySession(next)
    })
    return () => {
      window.clearTimeout(slowConnection)
      sub.subscription.unsubscribe()
    }
  }, [clearSessionData])

  // Keeps the address in step. Also drops what Google's redirect left in the URL.
  useEffect(() => {
    if (isDemoMode || !authReady) return
    const path = session ? '/' : '/login'
    if (window.location.pathname !== path || window.location.hash || window.location.search) {
      window.history.replaceState(null, '', path)
    }
  }, [authReady, session])

  useEffect(() => {
    if (userId) void load()
  }, [userId, load])

  // Coming back to the app picks up what changed on other devices.
  useEffect(() => {
    if (!userId || isDemoMode) return
    const refresh = () => {
      const { loadedAt } = useStore.getState()
      if (document.visibilityState !== 'visible' || loadedAt === null) return
      if (Date.now() - loadedAt > REFRESH_AFTER_MS) void load()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [userId, load])

  useEffect(() => {
    if (!userId) return
    return startReminderScheduler(() => useStore.getState().tasks)
  }, [userId])

  // Again after every load, because repeats may have changed on another device.
  useEffect(() => {
    if (!userId || loadedAt === null) return
    let cancelled = false
    void loadHabitWeek(currentWeekStart, {
      loadInstances: async (weekStart) => {
        const loaded = await loadHabitInstancesForWeek(weekStart)
        return loaded && !cancelled
      },
      generate: generateHabitInstancesForWeek,
    }).catch((error) => console.error('Habit initialization failed', error))
    return () => { cancelled = true }
  }, [userId, loadedAt, currentWeekStart, loadHabitInstancesForWeek, generateHabitInstancesForWeek])

  useEffect(() => {
    if (!session) return
    return startWeeklyHabitScheduler((weekStart) => {
      void generateHabitInstancesForWeek(weekStart)
        .catch((error) => console.error('Weekly habit generation failed', error))
    })
  }, [session, generateHabitInstancesForWeek])

  // "Mark done" on a reminder: a message, or the address when it opened the app.
  const doneFromLink = useRef(readDoneLink(window.location.search))
  useEffect(() => {
    const complete = (taskId: string) => {
      const task = useStore.getState().tasks.find((item) => item.id === taskId)
      if (task && !task.done) void toggleDone(taskId)
    }
    if (loadedAt !== null && doneFromLink.current) {
      complete(doneFromLink.current)
      doneFromLink.current = null
      window.history.replaceState(null, '', '/')
    }
    if (!('serviceWorker' in navigator)) return
    const handleMessage = (event: MessageEvent) => {
      const taskId = getTaskIdToComplete(event.data)
      if (taskId) complete(taskId)
    }
    navigator.serviceWorker.addEventListener('message', handleMessage)
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage)
  }, [loadedAt, toggleDone])

  // In the demo this starts over with the sample tasks.
  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) {
      console.error('Sign out failed', error)
      showToast("Couldn't sign out. Try again.")
    } else if (!isDemoMode) {
      window.location.assign('/')
    }
  }

  if (connectionFailed && !authReady) {
    return (
      <div className="flex h-[100dvh]">
        <LoadProblem message="Could not connect." onRetry={() => window.location.reload()} />
      </div>
    )
  }

  if (!authReady) {
    return (
      <div className="h-[100dvh] grid place-items-center">
        <span className="text-sm text-muted">Loading…</span>
      </div>
    )
  }

  if (!session) {
    return <AuthScreen initialError={signInError} />
  }

  return (
    <DndContext {...drag}>
      <div className="relative flex h-dvh flex-col overflow-hidden">
        {loadFailed ? (
          <LoadProblem message="Couldn't load your week. Check your connection." onRetry={() => { void load() }} />
        ) : isLoading ? (
          <div className="grid flex-1 place-items-center text-sm text-muted">Loading your week…</div>
        ) : (
          <>
            <WeekHeader
              board={isBoard}
              onShowAbout={() => setMenuDialog('about')}
              onShowFeatures={() => setMenuDialog('features')}
              onDeleteAccount={() => setMenuDialog('delete-account')}
              onSignOut={isDemoMode ? () => setMenuDialog('reset-demo') : handleSignOut}
              theme={theme}
              onThemeChange={setTheme}
            />
            {isBoard ? <WeekBoard /> : <WeekFlow />}
            {isDemoMode ? <PrintSignIn /> : <PrintWeek />}
          </>
        )}
      </div>
      <Suspense fallback={null}>
        <Dialogs
          menuDialog={menuDialog}
          onClose={() => setMenuDialog(null)}
          email={session.user.email ?? ''}
          onResetDemo={handleSignOut}
        />
      </Suspense>
      {toast && (
        <Toast
          // A new toast remounts, restarting its timer.
          key={toast.id}
          message={toast.message}
          action={toast.action}
          onDismiss={dismissToast}
        />
      )}
      <TaskDragOverlay />
    </DndContext>
  )
}
