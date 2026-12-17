import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, useDndContext } from '@dnd-kit/core'
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import AboutScreen from './components/AboutScreen'
import { ChangePasswordDialog, DeleteAccountDialog } from './components/AccountDialogs'
import AuthScreen from './components/AuthScreen'
import FeaturesScreen from './components/FeaturesScreen'
import AppleRemindersSetup from './components/AppleRemindersSetup'
import KeyboardShortcutsDialog from './components/KeyboardShortcutsDialog'
import PrintWeek, { PrintSignIn } from './components/PrintWeek'
import Toast from './components/Toast'
import WeekBoard from './components/WeekBoard'
import WeekFlow from './components/WeekFlow'
import WeekHeader from './components/WeekHeader'
import WrapUp from './components/WrapUp'
import { formatDate, getWeekStart, parseDateKey } from './dates'
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts'
import { useIsBoard } from './hooks/useIsBoard'
import { useTaskDrag } from './hooks/useTaskDrag'
import { useTheme } from './hooks/useTheme'
import { useToday } from './hooks/useToday'
import { getTaskIdToComplete } from './lib/notifications'
import { loadHabitBase, loadHabitWeek } from './lib/habit-startup'
import { startReminderScheduler } from './lib/reminders'
import { startWeeklyHabitScheduler } from './lib/scheduler'
import { initialAuthRedirect, isDemoMode, supabase } from './lib/supabase'
import { useStore } from './store'

const CONNECTION_WAIT_MS = 10_000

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
  const loadTasks = useStore(s => s.loadTasks)
  const loadEvents = useStore(s => s.loadEvents)
  const loadReviews = useStore(s => s.loadReviews)
  const loadHabitTaskIds = useStore(s => s.loadHabitTaskIds)
  const loadHabitTemplates = useStore(s => s.loadHabitTemplates)
  const loadHabitInstancesForWeek = useStore(s => s.loadHabitInstancesForWeek)
  const generateHabitInstancesForWeek = useStore(s => s.generateHabitInstancesForWeek)
  const currentWeekStart = useStore(s => s.currentWeekStart)
  const isLoading = useStore(s => s.isLoading)
  const tasks = useStore(s => s.tasks)
  const toggleDone = useStore(s => s.toggleDone)
  const setCurrentWeekStart = useStore(s => s.setCurrentWeekStart)
  const clearSessionData = useStore(s => s.clearSessionData)

  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [connectionFailed, setConnectionFailed] = useState(false)
  const loadedUserId = useRef<string | null>(null)
  const [settingNewPassword, setSettingNewPassword] = useState(initialAuthRedirect?.kind === 'recovery')
  const [showAbout, setShowAbout] = useState(false)
  const [showFeatures, setShowFeatures] = useState(false)
  const [accountDialog, setAccountDialog] = useState<'password' | 'delete' | null>(null)
  const closeAccountDialog = () => setAccountDialog(null)
  const userId = session?.user.id ?? null
  const [habitBaseReadyFor, setHabitBaseReadyFor] = useState<string | null>(null)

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
        window.location.reload()
        return
      }
      loadedUserId.current = next?.user.id ?? null
      setSession(next)
      if (!next) {
        clearSessionData()
        setHabitBaseReadyFor(null)
      }
      setAuthReady(true)
    }
    supabase.auth.getSession().then(({ data, error }) => {
      // Offline with an expired token. The session is still stored.
      if (isAuthRetryableFetchError(error)) setConnectionFailed(true)
      else applySession(data.session)
    }).catch(() => setConnectionFailed(true))
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // Also null when the network is down, so getSession above decides.
      if (event === 'INITIAL_SESSION') return
      // Both reach every open tab, so one tab saving the password frees the rest.
      if (event === 'PASSWORD_RECOVERY') setSettingNewPassword(true)
      if (event === 'USER_UPDATED') setSettingNewPassword(false)
      applySession(next)
    })
    return () => {
      window.clearTimeout(slowConnection)
      sub.subscription.unsubscribe()
    }
  }, [clearSessionData])

  // Keeps the address in step. Also drops a used email link from the URL.
  useEffect(() => {
    if (isDemoMode || !authReady) return
    const path = session && !settingNewPassword ? '/' : '/login'
    if (window.location.pathname !== path || window.location.hash) {
      window.history.replaceState(null, '', path)
    }
  }, [authReady, session, settingNewPassword])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void loadHabitBase({ loadTasks, loadTemplates: loadHabitTemplates }).then((ready) => {
      if (!cancelled && ready) setHabitBaseReadyFor(userId)
    })
    void loadHabitTaskIds()
    void loadEvents()
    void loadReviews()
    return () => { cancelled = true }
  }, [userId, loadTasks, loadEvents, loadReviews, loadHabitTaskIds, loadHabitTemplates])

  useEffect(() => {
    if (!session || isLoading) return
    return startReminderScheduler(() => useStore.getState().tasks)
  }, [session, isLoading, tasks])

  useEffect(() => {
    if (!userId || habitBaseReadyFor !== userId) return
    let cancelled = false
    void loadHabitWeek(currentWeekStart, {
      loadInstances: async (weekStart) => {
        const loaded = await loadHabitInstancesForWeek(weekStart)
        return loaded && !cancelled
      },
      generate: generateHabitInstancesForWeek,
    }).catch((error) => console.error('Habit initialization failed', error))
    return () => { cancelled = true }
  }, [userId, habitBaseReadyFor, currentWeekStart, loadHabitInstancesForWeek, generateHabitInstancesForWeek])

  useEffect(() => {
    if (!session) return
    return startWeeklyHabitScheduler((weekStart) => {
      void generateHabitInstancesForWeek(weekStart)
        .catch((error) => console.error('Weekly habit generation failed', error))
    })
  }, [session, generateHabitInstancesForWeek])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const handleMessage = (event: MessageEvent) => {
      const taskId = getTaskIdToComplete(event.data)
      if (!taskId) return
      const task = useStore.getState().tasks.find((item) => item.id === taskId)
      if (task && !task.done) toggleDone(taskId)
    }
    navigator.serviceWorker.addEventListener('message', handleMessage)
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage)
  }, [toggleDone])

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
      <div role="alert" className="grid h-[100dvh] place-content-center justify-items-center gap-4 text-muted">
        Could not connect.
        <button type="button" onClick={() => window.location.reload()} className="secondary-btn">Retry</button>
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
    return <AuthScreen initialError={initialAuthRedirect?.kind === 'error' ? initialAuthRedirect.message : null} />
  }

  if (settingNewPassword) {
    return <AuthScreen mode="new-password" onPasswordSet={() => setSettingNewPassword(false)} />
  }

  return (
    <DndContext {...drag}>
      <div className="relative flex h-dvh flex-col overflow-hidden">
        {isLoading ? (
          <div className="grid flex-1 place-items-center text-sm text-muted">Loading your week…</div>
        ) : (
          <>
            <WeekHeader
              board={isBoard}
              onShowAbout={() => setShowAbout(true)}
              onShowFeatures={() => setShowFeatures(true)}
              onChangePassword={() => setAccountDialog('password')}
              onDeleteAccount={() => setAccountDialog('delete')}
              onSignOut={handleSignOut}
              theme={theme}
              onThemeChange={setTheme}
            />
            {isBoard ? <WeekBoard /> : <WeekFlow />}
            {isDemoMode ? <PrintSignIn /> : <PrintWeek />}
          </>
        )}
      </div>
      <WrapUp />
      <KeyboardShortcutsDialog />
      {showAbout && <AboutScreen onClose={() => setShowAbout(false)} />}
      {showFeatures && <FeaturesScreen onClose={() => setShowFeatures(false)} />}
      {accountDialog === 'password' && <ChangePasswordDialog email={session.user.email ?? ''} onClose={closeAccountDialog} />}
      {accountDialog === 'delete' && <DeleteAccountDialog email={session.user.email ?? ''} onClose={closeAccountDialog} />}
      <AppleRemindersSetup />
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
