import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, useDndContext } from '@dnd-kit/core'
import type { Session } from '@supabase/supabase-js'
import AboutScreen from './components/AboutScreen'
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
import { isOwnerSession } from './lib/owner-access'
import { initialAuthRedirect, isDemoMode, ownerEmail, supabase } from './lib/supabase'
import { useStore } from './store'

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
  const [settingNewPin, setSettingNewPin] = useState(initialAuthRedirect?.kind === 'recovery')
  const [showAbout, setShowAbout] = useState(false)
  const [showFeatures, setShowFeatures] = useState(false)
  const ownerSession = isOwnerSession(session, ownerEmail) ? session : null
  const ownerId = ownerSession?.user.id ?? null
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
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!isOwnerSession(data.session, ownerEmail)) {
        clearSessionData()
        setHabitBaseReadyFor(null)
      }
      setAuthReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setSettingNewPin(true)
      setSession(s)
      if (!isOwnerSession(s, ownerEmail)) {
        clearSessionData()
        setHabitBaseReadyFor(null)
      }
      setAuthReady(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [clearSessionData])

  useEffect(() => {
    if (!authReady || !session || isOwnerSession(session, ownerEmail)) return
    void supabase.auth.signOut({ scope: 'local' }).then(({ error }) => {
      if (error) console.error('Failed to clear another account from this device', error)
    })
  }, [authReady, session])

  useEffect(() => {
    if (!ownerId) return
    let cancelled = false
    void loadHabitBase({ loadTasks, loadTemplates: loadHabitTemplates }).then((ready) => {
      if (!cancelled && ready) setHabitBaseReadyFor(ownerId)
    })
    void loadHabitTaskIds()
    void loadEvents()
    void loadReviews()
    return () => { cancelled = true }
  }, [ownerId, loadTasks, loadEvents, loadReviews, loadHabitTaskIds, loadHabitTemplates])

  useEffect(() => {
    if (!ownerSession || isLoading) return
    return startReminderScheduler(() => useStore.getState().tasks)
  }, [ownerSession, isLoading, tasks])

  useEffect(() => {
    if (!ownerId || habitBaseReadyFor !== ownerId) return
    let cancelled = false
    void loadHabitWeek(currentWeekStart, {
      loadInstances: async (weekStart) => {
        const loaded = await loadHabitInstancesForWeek(weekStart)
        return loaded && !cancelled
      },
      generate: generateHabitInstancesForWeek,
    }).catch((error) => console.error('Habit initialization failed', error))
    return () => { cancelled = true }
  }, [ownerId, habitBaseReadyFor, currentWeekStart, loadHabitInstancesForWeek, generateHabitInstancesForWeek])

  useEffect(() => {
    if (!ownerSession) return
    return startWeeklyHabitScheduler((weekStart) => {
      void generateHabitInstancesForWeek(weekStart)
        .catch((error) => console.error('Weekly habit generation failed', error))
    })
  }, [ownerSession, generateHabitInstancesForWeek])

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

  const handleForgetDevice = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) {
      console.error('Failed to forget this device', error)
    }
  }

  if (!authReady) {
    return (
      <div className="h-[100dvh] grid place-items-center">
        <span className="text-sm text-muted">Loading…</span>
      </div>
    )
  }

  if (!ownerEmail) {
    return <div role="alert" className="min-h-[100dvh] grid place-items-center px-6 text-center text-muted">Set VITE_OWNER_EMAIL to the existing Supabase account email.</div>
  }

  if (!ownerSession) {
    return <AuthScreen initialError={initialAuthRedirect?.kind === 'error' ? initialAuthRedirect.message : null} />
  }

  if (settingNewPin) {
    return <AuthScreen mode="set-pin" onPinSet={() => setSettingNewPin(false)} />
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
              onForgetDevice={handleForgetDevice}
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
