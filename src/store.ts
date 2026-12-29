import { create } from 'zustand'
import { isDemoMode, supabase } from './lib/supabase'
import { goToLogin } from './lib/app-mode'
import { dayLabel } from './lib/day-label'
import { demoLimitMessage } from './lib/demo-limits'
import { createId } from './nanoid'
import { addDaysToDateKey, formatDate, getWeekDays, getWeekId, getWeekStart } from './dates'
import { getEndOrderForDate, getOrderAfter, getTopOrderForDate } from './lib/reorder'
import { fetchAllPages } from './lib/pagination'
import { restoreDeletedTask, revertTaskUpdate } from './lib/optimistic'
import { playChime } from './lib/sound'
import { findRepeatDay, getDueDatesForWeek, getHabitAnchorDate, isUntouchedCopy } from './lib/habits'
import { canMoveTo } from './lib/week-keys'
import type {
  FocusColumnId,
  HabitInstance,
  HabitTemplate,
  RecurrenceRule,
  Task,
  TaskEvent,
  TaskEventType,
  WeekReview,
  WeekStats,
} from './types'

// Saves under way, and how many have started or finished so far. A load that
// overlaps with a save may have missed it, so its answer must not replace what
// is on screen.
let savesUnderWay = 0
let savesSeen = 0

async function save<T>(request: PromiseLike<T>): Promise<T> {
  savesUnderWay += 1
  savesSeen += 1
  try {
    return await request
  } finally {
    savesUnderWay -= 1
    savesSeen += 1
  }
}

/** Call before loading. The result says, after loading, whether the answer still holds. */
function watchSaves(): () => boolean {
  const overlaps = savesUnderWay > 0
  const seen = savesSeen
  return () => !overlaps && savesSeen === seen
}

async function logEvent(
  taskId: string,
  type: TaskEventType,
  fromDate: string | null = null,
  toDate: string | null = null,
) {
  const event: TaskEvent = {
    id: createId(),
    task_id: taskId,
    type,
    from_date: fromDate,
    to_date: toDate,
    created_at: new Date().toISOString(),
  }
  const { error } = await save(supabase.from('task_events').insert(event))
  if (error) {
    console.error('Failed to log event', error)
    return
  }
  // Wrap-up counts this week's moves, including those made since loading.
  useStore.setState(state => ({ events: [...state.events, event] }))
}

/** How long a checked-off task stays in place before it joins "N done". */
const FOLD_DELAY_MS = 1000

type AddTaskOptions = Partial<Pick<
  Task,
  'color' | 'note' | 'due_time' | 'estimate_minutes' | 'planned_date' | 'order'
>> & {
  silent?: boolean;
  tags?: string[];
};

type ReviewPersistencePayload = Partial<WeekReview>

type ReviewPersistenceInput = {
  weekId: string
  selectErrorMessage: string
  updateErrorMessage: string
  insertErrorMessage: string
  getTimestamp?: () => string
  createUpdatePayload: (now: string) => ReviewPersistencePayload
  createInsertPayload: (now: string) => ReviewPersistencePayload
}

export type ToastAction = {
  label: string
  run: () => void
  /** The offer ends when one of these tasks changes again. */
  taskIds?: string[]
}

export type ToastState = {
  id: number
  message: string
  action?: ToastAction
}

export type WrapUpDraft = { weekId: string; reflection: string; focus: string }

let nextToastId = 1

/** How far back loadEvents reads: 8 weeks. */
const EVENT_HISTORY_DAYS = 56

type State = {
  tasks: Task[]
  events: TaskEvent[]
  reviews: WeekReview[]
  /** Ended weeks' counts, oldest first. Loaded when Stats opens. */
  weekStats: WeekStats[]
  currentWeekStart: Date
  /** True until the first load has finished. */
  isLoading: boolean
  /** The first load did not work, so there is nothing to show yet. */
  loadFailed: boolean
  /** When everything was last loaded. Null before the first time. */
  loadedAt: number | null
  toast: ToastState | null
  /** Tasks checked off a moment ago, still shown in place. */
  foldingIds: ReadonlySet<string>
  /** Tasks that belong to a repeating series. Null until known. */
  habitTaskIds: ReadonlySet<string> | null
  /** Task whose details are open. */
  openTaskId: string | null
  backlogOpen: boolean
  /** True once a drag has left the backlog, so the days behind it can be reached. */
  backlogFaded: boolean
  /** Day chosen with a "+" for the next task only. Undefined when none is. */
  captureDay: string | null | undefined
  /** Where the task being typed would go. Undefined when nothing is being added. */
  captureTarget: string | null | undefined
  wrapUpOpen: boolean
  /** Wrap-up text that is not saved yet, kept if the dialog is closed by accident. */
  wrapUpDraft: WrapUpDraft | null
  pastWeeksOpen: boolean
  calendarSetupOpen: boolean
  installHelpOpen: boolean
  /** Tasks without this tag are dimmed. Null shows everything. */
  tagFilter: string | null
  /** Plan mode, when open; `only` limits it to some tasks. */
  plan: { only?: string[] } | null
  statsOpen: boolean
  focusedColumnId: FocusColumnId
  focusedTaskId: string | null
  keyboardHelpOpen: boolean
  appleRemindersSetupOpen: boolean
  habitTemplates: HabitTemplate[]
  habitInstances: HabitInstance[]
}

type Actions = {
  /** Loads the account's data, and again later to pick up changes made on other devices. */
  load: () => Promise<void>
  loadTasks: () => Promise<boolean>
  loadEvents: () => Promise<void>
  loadReviews: () => Promise<boolean>
  loadWeekStats: () => Promise<boolean>
  clearSessionData: () => void
  addTask: (title: string, date: string | null, options?: AddTaskOptions) => Promise<Task | null>
  /** False when it could not be saved. The user is told so, with Retry, unless `quiet`. */
  updateTask: (id: string, updates: Partial<Task>, options?: { quiet?: boolean }) => Promise<boolean>
  /** Adds an open copy right below the task, with Undo in the toast. */
  duplicateTask: (id: string) => Promise<Task | null>
  toggleDone: (id: string) => Promise<void>
  /** `silent` takes back an add: no toast, and a repeat goes with its task. */
  deleteTask: (id: string, options?: { silent?: boolean }) => Promise<boolean>
  moveTask: (id: string, newDate: string | null, newOrder: number) => Promise<boolean>
  setCurrentWeekStart: (date: Date) => Promise<void>
  carryTasks: (ids: string[], targetDate: string) => Promise<boolean>
  loadHabitTaskIds: () => Promise<void>
  saveReview: (review: WeekReview) => Promise<boolean>
  /** Sets the week's focus (week_reviews.intention). Blank clears it. */
  saveIntention: (weekStart: Date, intention: string) => Promise<boolean>
  normalizeOrders: (date: string | null) => void
  setOpenTask: (taskId: string | null) => void
  setBacklogOpen: (open: boolean) => void
  setBacklogFaded: (faded: boolean) => void
  setCaptureDay: (day: string | null | undefined) => void
  setCaptureTarget: (day: string | null | undefined) => void
  setWrapUpOpen: (open: boolean) => void
  setWrapUpDraft: (draft: WrapUpDraft | null) => void
  setPastWeeksOpen: (open: boolean) => void
  setCalendarSetupOpen: (open: boolean) => void
  setInstallHelpOpen: (open: boolean) => void
  setTagFilter: (tag: string | null) => void
  openPlan: (only?: string[]) => void
  setStatsOpen: (open: boolean) => void
  closePlan: () => void
  showToast: (message: string, action?: ToastAction) => void
  dismissToast: () => void
  restoreTask: (task: Task) => Promise<void>
  moveTasksToBacklog: (ids: string[]) => Promise<boolean>
  setFocusedColumn: (columnId: FocusColumnId) => void
  setFocusedTask: (taskId: string | null) => void
  moveFocusedTask: (direction: -1 | 1) => Promise<void>
  /** Moves the focused task to a day of the week on screen. False if that day is not allowed. */
  moveFocusedTaskTo: (date: string) => Promise<boolean>
  openKeyboardHelp: () => void
  closeKeyboardHelp: () => void
  openAppleRemindersSetup: () => void
  closeAppleRemindersSetup: () => void
  loadHabitTemplates: () => Promise<boolean>
  loadHabitInstancesForWeek: (weekStart: Date) => Promise<boolean>
  generateHabitInstancesForWeek: (weekStart: Date) => Promise<void>
  upsertHabitTemplate: (
    taskId: string,
    rule: RecurrenceRule | null,
    targetPerPeriod?: number,
    stopFrom?: string,
  ) => Promise<void>
  deleteHabitTemplateForTask: (taskId: string, fromDate?: string) => Promise<void>
}

// Habit tasks are looked up in the database rather than in state: habit
// templates may still be loading, and instances are only loaded for the
// visible week. Throws on failure.
async function fetchHabitTaskIds(): Promise<Set<string>> {
  const [instanceRows, templateRows] = await Promise.all([
    fetchAllPages<{ task_id: string }>((from, to) => supabase
      .from('habit_instances')
      .select('task_id')
      .order('id', { ascending: true })
      .range(from, to)),
    fetchAllPages<{ task_id: string }>((from, to) => supabase
      .from('habit_templates')
      .select('task_id')
      .order('id', { ascending: true })
      .range(from, to)),
  ])
  return new Set([...instanceRows, ...templateRows].map(row => row.task_id))
}

async function persistReviewChange({
  weekId,
  selectErrorMessage,
  updateErrorMessage,
  insertErrorMessage,
  getTimestamp,
  createUpdatePayload,
  createInsertPayload,
}: ReviewPersistenceInput): Promise<boolean> {
  const { data: existing, error: selErr } = await supabase
    .from('week_reviews')
    .select('week_id')
    .eq('week_id', weekId)
    .maybeSingle()

  if (selErr) {
    console.error(selectErrorMessage, selErr)
    return false
  }

  const now = getTimestamp?.() ?? new Date().toISOString()

  if (existing) {
    const { error } = await supabase
      .from('week_reviews')
      .update(createUpdatePayload(now))
      .eq('week_id', weekId)
    if (error) {
      console.error(updateErrorMessage, error)
      return false
    }
    return true
  }

  const { error } = await supabase
    .from('week_reviews')
    .insert(createInsertPayload(now))
  if (error) {
    console.error(insertErrorMessage, error)
    return false
  }
  return true
}

/**
 * A repeat copies its first task, so deleting that task would quietly end it.
 * The first task moves on to the repeat's next day instead, in place of the
 * copy waiting there. Null when there is no next day; throws when it could not
 * be saved.
 */
async function moveRepeatOn(
  first: Task,
  template: HabitTemplate,
): Promise<{ day: string; replaced: Task | null } | null> {
  const today = formatDate(new Date())
  const dayAfter = addDaysToDateKey(first.planned_date ?? first.date ?? today, 1)
  const from = dayAfter > today ? dayAfter : today
  const { data, error } = await supabase
    .from('habit_instances')
    .select('for_date, task_id')
    .eq('habit_template_id', template.id)
    .gte('for_date', from)
  if (error) throw new Error(error.message)

  const copies = data as Pick<HabitInstance, 'for_date' | 'task_id'>[]
  const { tasks } = useStore.getState()
  const copyOn = (day: string) => {
    const id = copies.find(copy => copy.for_date === day)?.task_id
    return id === undefined ? undefined : tasks.find(task => task.id === id) ?? null
  }
  const day = findRepeatDay(template.recurrence, getHabitAnchorDate(first), from, dateKey => {
    if (dateKey === first.date) return false
    const copy = copyOn(dateKey)
    // A copy that was changed or deleted stays that way; try the next day.
    return copy === undefined || (copy !== null && isUntouchedCopy(copy, first, dateKey))
  })
  if (day === null) return null

  const replaced = copyOn(day) ?? null
  const now = new Date().toISOString()
  const moved: Partial<Task> = {
    date: day,
    planned_date: day,
    done: false,
    done_at: null,
    rolled_over_count: 0,
    last_rolled_over_at: null,
    order: replaced?.order ?? getEndOrderForDate(tasks, day),
    updated_at: now,
  }
  const { error: moveError } = await save(supabase.from('tasks').update(moved).eq('id', first.id))
  if (moveError) throw new Error(moveError.message)
  if (replaced) {
    const { error: copyError } = await save(
      supabase.from('tasks').update({ deleted_at: now, updated_at: now }).eq('id', replaced.id))
    // The day then shows the task twice, which is better than not at all.
    if (copyError) console.error('moveRepeatOn left a copy behind', copyError)
  }
  useStore.setState(state => ({
    tasks: [
      ...state.tasks.filter(task => task.id !== first.id && task.id !== replaced?.id),
      { ...first, ...moved },
    ],
  }))
  return { day, replaced }
}

/** Says that a change was not saved. Pressed later, it must not undo a newer change to the same task. */
function offerRetry(message: string, taskIds: string[], run: () => Promise<unknown>) {
  useStore.getState().showToast(message, { label: 'Retry', run: () => { void run() }, taskIds })
}

/** The load under way, shared by everyone who asks for one meanwhile. */
let loading: Promise<void> | null = null

export const useStore = create<State & Actions>((set, get) => ({
  tasks: [],
  events: [],
  reviews: [],
  weekStats: [],
  currentWeekStart: getWeekStart(new Date()),
  isLoading: true,
  loadFailed: false,
  loadedAt: null,
  toast: null,
  foldingIds: new Set(),
  habitTaskIds: null,
  openTaskId: null,
  backlogOpen: false,
  backlogFaded: false,
  captureDay: undefined,
  captureTarget: undefined,
  wrapUpOpen: false,
  wrapUpDraft: null,
  pastWeeksOpen: false,
  calendarSetupOpen: false,
  installHelpOpen: false,
  tagFilter: null,
  plan: null,
  statsOpen: false,
  focusedColumnId: null,
  focusedTaskId: null,
  keyboardHelpOpen: false,
  appleRemindersSetupOpen: false,
  habitTemplates: [],
  habitInstances: [],

  load: () => {
    const run = async () => {
      const first = get().loadedAt === null
      const isCurrent = watchSaves()
      if (first) set({ isLoading: true, loadFailed: false })
      void get().loadHabitTaskIds()
      void get().loadEvents()
      // The week needs all three. Without the reviews, a wrap-up would start
      // empty and replace the one already written.
      const loaded = await Promise.all([get().loadTasks(), get().loadReviews(), get().loadHabitTemplates()])
      if (loaded.every(Boolean)) {
        set({ isLoading: false, ...(first || isCurrent() ? { loadedAt: Date.now() } : {}) })
      } else if (first) {
        set({ isLoading: false, loadFailed: true })
      }
      // A later load that fails leaves the week on screen as it is.
    }
    loading ??= run().finally(() => { loading = null })
    return loading
  },

  loadTasks: async () => {
    const isCurrent = watchSaves()
    try {
      const data = await fetchAllPages<Task>((from, to) => supabase
        .from('tasks')
        .select('*')
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to))
      if (isCurrent() || get().loadedAt === null) {
        set({ tasks: data.slice().sort((a, b) => a.order - b.order) })
      }
      return true
    } catch (error) {
      console.error('loadTasks failed', error)
      return false
    }
  },

  loadEvents: async () => {
    const isCurrent = watchSaves()
    try {
      // Only wrap-up reads events, for the week it wraps up; history older
      // than this would only grow the download every time the app opens.
      const since = new Date(Date.now() - EVENT_HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString()
      const events = await fetchAllPages<TaskEvent>((from, to) => supabase
        .from('task_events')
        .select('*')
        .gte('created_at', since)
        .order('id', { ascending: true })
        .range(from, to))
      if (isCurrent() || get().loadedAt === null) set({ events })
    } catch (error) {
      console.error('loadEvents failed', error)
    }
  },

  loadWeekStats: async () => {
    const { data, error } = await supabase
      .from('week_stats')
      .select('week_id, planned, done, carried, done_by_weekday')
      .order('week_id', { ascending: false })
      .range(0, 52)
    if (error) {
      console.error('loadWeekStats failed', error)
      return false
    }
    set({ weekStats: (data as WeekStats[]).slice().reverse() })
    return true
  },

  loadReviews: async () => {
    const isCurrent = watchSaves()
    try {
      const reviews = await fetchAllPages<WeekReview>((from, to) => supabase
        .from('week_reviews')
        .select('*')
        .order('week_id', { ascending: true })
        .range(from, to))
      if (isCurrent() || get().loadedAt === null) set({ reviews })
      return true
    } catch (error) {
      console.error('loadReviews failed', error)
      return false
    }
  },

  clearSessionData: () => set({
    tasks: [],
    events: [],
    reviews: [],
    weekStats: [],
    toast: null,
    foldingIds: new Set(),
    habitTaskIds: null,
    openTaskId: null,
    backlogOpen: false,
    backlogFaded: false,
    captureDay: undefined,
    captureTarget: undefined,
    wrapUpOpen: false,
    wrapUpDraft: null,
    pastWeeksOpen: false,
    calendarSetupOpen: false,
    installHelpOpen: false,
    tagFilter: null,
    plan: null,
    statsOpen: false,
    focusedColumnId: null,
    focusedTaskId: null,
    keyboardHelpOpen: false,
    appleRemindersSetupOpen: false,
    habitTemplates: [],
    habitInstances: [],
    isLoading: true,
    loadFailed: false,
    loadedAt: null,
  }),

  addTask: async (title, date, options = {}) => {
    const tasks = get().tasks
    const now = new Date().toISOString()
    const task: Task = {
      id: createId(),
      title,
      date,
      done: false,
      done_at: null,
      color: options.color ?? null,
      note: options.note ?? null,
      due_time: options.due_time ?? null,
      order: options.order ?? getEndOrderForDate(tasks, date),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      planned_date: options.planned_date ?? date,
      rolled_over_count: 0,
      last_rolled_over_at: null,
      // Sent only when there are tags, so adding plain tasks keeps working on a
      // database without the column (see 20261221000000_task_tags.sql).
      ...(options.tags?.length ? { tags: options.tags } : {}),
      // The same for estimates (see 20261227000000_task_estimate.sql).
      ...(options.estimate_minutes ? { estimate_minutes: options.estimate_minutes } : {}),
    }
    // optimistic insert; revert on error
    set({ tasks: [...tasks, task] })
    const { error } = await save(supabase.from('tasks').insert(task))
    if (error) {
      console.error('addTask failed', error)
      set({ tasks: get().tasks.filter(t => t.id !== task.id) })
      return null
    }
    if (!options.silent) playChime('add')
    await logEvent(task.id, 'created', null, date)
    return task
  },

  duplicateTask: async (id) => {
    const { tasks, addTask, showToast } = get()
    const task = tasks.find(t => t.id === id)
    if (!task) return null
    const refusal = isDemoMode ? demoLimitMessage(tasks, task.date) : null
    if (refusal) {
      showToast(refusal, { label: 'Sign in', run: goToLogin })
      return null
    }
    // A plain copy: not done, no history, and not part of the original's repeat.
    const copy = await addTask(task.title, task.date, {
      color: task.color,
      note: task.note,
      due_time: task.due_time,
      tags: task.tags ?? undefined,
      estimate_minutes: task.estimate_minutes,
      order: getOrderAfter(tasks, task),
    })
    if (!copy) {
      showToast("Couldn't duplicate the task. Try again.")
      return null
    }
    showToast('Task duplicated', { label: 'Undo', run: () => { void get().deleteTask(copy.id, { silent: true }) } })
    return copy
  },

  updateTask: async (id, updates, { quiet = false } = {}) => {
    const previous = get().tasks.find(t => t.id === id)
    if (!previous) return false
    if (get().toast?.action?.taskIds?.includes(id)) get().dismissToast()
    const applied: Partial<Task> = { ...updates, updated_at: new Date().toISOString() }
    set(state => ({ tasks: state.tasks.map(t => (t.id === id ? { ...t, ...applied } : t)) }))
    const { error } = await save(supabase.from('tasks').update(applied).eq('id', id))
    if (error) {
      console.error('updateTask failed', error)
      set(state => ({ tasks: revertTaskUpdate(state.tasks, previous, applied) }))
      if (!quiet) offerRetry("Couldn't save the change.", [id], () => get().updateTask(id, updates))
      return false
    }
    return true
  },

  toggleDone: async (id) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return
    const done = !task.done
    const now = new Date().toISOString()
    if (done) {
      set(state => ({
        foldingIds: new Set(state.foldingIds).add(id),
        openTaskId: state.openTaskId === id ? null : state.openTaskId,
      }))
      setTimeout(() => set(state => {
        const foldingIds = new Set(state.foldingIds)
        foldingIds.delete(id)
        return { foldingIds }
      }), FOLD_DELAY_MS)
    }
    const saved = await get().updateTask(id, { done, done_at: done ? now : null }, { quiet: true })
    if (!saved) {
      offerRetry("Couldn't save the change.", [id], () => get().toggleDone(id))
      return
    }
    if (done) playChime('complete')
    await logEvent(id, done ? 'completed' : 'reopened', task.date, task.date)
  },

  deleteTask: async (id, { silent = false } = {}) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return false
    const today = formatDate(new Date())
    const template = get().habitTemplates.find(t => t.active && t.task_id === id)
    // Hidden at once, and put back if it can't be saved.
    set(state => ({ tasks: state.tasks.filter(t => t.id !== id) }))
    const failed = (error: unknown) => {
      console.error('deleteTask failed', error)
      set(state => ({ tasks: restoreDeletedTask(state.tasks, task) }))
      offerRetry("Couldn't delete the task.", [id], () => get().deleteTask(id, { silent }))
      return false
    }

    if (template && silent) {
      try {
        await get().deleteHabitTemplateForTask(id, today)
      } catch (error) {
        return failed(error)
      }
    } else if (template) {
      try {
        const next = await moveRepeatOn(task, template)
        if (next) {
          get().showToast(`Task deleted. Next one: ${dayLabel(next.day, today)}`, {
            label: 'Undo',
            run: () => {
              const { date, planned_date, done, done_at, order, rolled_over_count, last_rolled_over_at } = task
              void get().updateTask(id, { date, planned_date, done, done_at, order, rolled_over_count, last_rolled_over_at })
              if (next.replaced) void get().restoreTask(next.replaced)
            },
          })
          await logEvent(id, 'deleted', task.date, null)
          return true
        }
      } catch (error) {
        return failed(error)
      }
    }

    const now = new Date().toISOString()
    const { error } = await save(supabase
      .from('tasks')
      .update({ deleted_at: now, updated_at: now })
      .eq('id', id))
    if (error) return failed(error)
    if (!silent) get().showToast('Task deleted', { label: 'Undo', run: () => { void get().restoreTask(task) } })
    await logEvent(id, 'deleted', task.date, null)
    return true
  },

  restoreTask: async (task) => {
    const now = new Date().toISOString()
    const restored: Task = { ...task, deleted_at: null, updated_at: now }
    set(state => ({ tasks: restoreDeletedTask(state.tasks, restored) }))
    const { error } = await save(supabase
      .from('tasks')
      .update({ deleted_at: null, updated_at: now })
      .eq('id', task.id))
    if (error) {
      console.error('restoreTask failed', error)
      set(state => ({ tasks: state.tasks.filter(t => t.id !== task.id) }))
      offerRetry("Couldn't restore the task.", [task.id], () => get().restoreTask(task))
      return
    }
    await logEvent(task.id, 'restored', null, task.date)
  },

  moveTask: async (id, newDate, newOrder) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return false
    const saved = await get().updateTask(id, { date: newDate, order: newOrder }, { quiet: true })
    if (!saved) {
      offerRetry("Couldn't move the task.", [id], () => get().moveTask(id, newDate, newOrder))
      return false
    }
    await logEvent(id, 'moved', task.date, newDate)

    const dayTasks = get().tasks
      .filter(t => t.date === newDate && t.id !== id)
      .map(t => t.order)

    const needsNormalization = dayTasks.some(o => Math.abs(o - newOrder) < 0.001)
    if (needsNormalization) {
      setTimeout(() => get().normalizeOrders(newDate), 0)
    }
    return true
  },

  setCurrentWeekStart: async (date) => {
    set({ currentWeekStart: date, openTaskId: null, captureDay: undefined })
  },

  // The task keeps its first planned day, and the move is counted, so a task
  // that keeps slipping can be spotted.
  carryTasks: async (ids, targetDate) => {
    const today = formatDate(new Date())
    // Each task finds its place on screen in turn; only the saving overlaps.
    const results = await Promise.all(ids.map(async (id) => {
      const task = get().tasks.find(t => t.id === id)
      if (!task) return true
      const saved = await get().updateTask(id, {
        date: targetDate,
        order: getEndOrderForDate(get().tasks, targetDate),
        rolled_over_count: task.rolled_over_count + 1,
        last_rolled_over_at: today,
        planned_date: task.planned_date ?? task.date,
      }, { quiet: true })
      if (saved) await logEvent(id, 'rolled-over', task.date, targetDate)
      return saved
    }))
    const left = ids.filter((_, index) => !results[index])
    if (left.length === 0) return true
    const message = left.length === 1 ? "Couldn't move the task." : `Couldn't move ${left.length} tasks.`
    offerRetry(message, left, () => get().carryTasks(left, targetDate))
    return false
  },

  loadHabitTaskIds: async () => {
    const isCurrent = watchSaves()
    try {
      const habitTaskIds = await fetchHabitTaskIds()
      if (isCurrent() || get().habitTaskIds === null) set({ habitTaskIds })
    } catch (error) {
      // Left as it was: leftovers are not asked about until the next load.
      console.error('loadHabitTaskIds failed', error)
    }
  },

  moveTasksToBacklog: async (ids) => {
    const moved = await Promise.all(ids.map(id =>
      get().moveTask(id, null, getTopOrderForDate(get().tasks, null))))
    return moved.every(Boolean)
  },

  saveReview: async (review) => {
    const previous = get().reviews.filter(r => r.week_id === review.week_id)
    const show = (rows: WeekReview[]) =>
      set(state => ({ reviews: state.reviews.filter(r => r.week_id !== review.week_id).concat(rows) }))
    // optimistic
    show([review])

    const persisted = await save(persistReviewChange({
      weekId: review.week_id,
      selectErrorMessage: 'saveReview select failed',
      updateErrorMessage: 'saveReview update failed',
      insertErrorMessage: 'saveReview insert failed',
      createUpdatePayload: now => ({ ...review, updated_at: now }),
      createInsertPayload: now => ({ ...review, created_at: now, updated_at: now }),
    }))

    // Only this week's row: another save may have landed meanwhile.
    if (!persisted) show(previous)
    return persisted
  },

  saveIntention: async (weekStart, text) => {
    const intention = text.trim() || null
    const prev = get().reviews
    const weekId = getWeekId(weekStart)
    const now = new Date().toISOString()
    const existing = prev.find(review => review.week_id === weekId)
    // A row made only for the focus has no reviewed_at, so it does not count
    // as a wrapped-up week (see isCompletedReview).
    const next: WeekReview = existing
      ? { ...existing, intention, updated_at: now }
      : {
          week_id: weekId,
          completed_count: 0,
          planned_count: 0,
          rolled_over_count: 0,
          reflection: '',
          intention,
          viewed_at: now,
          reviewed_at: null,
          streak: 0,
          completed_task_ids: [],
          rolled_over_task_ids: [],
          created_at: now,
          updated_at: now,
        }
    set({ reviews: prev.filter(r => r.week_id !== weekId).concat(next) })

    const persisted = await save(persistReviewChange({
      weekId,
      selectErrorMessage: 'saveIntention select failed',
      updateErrorMessage: 'saveIntention update failed',
      insertErrorMessage: 'saveIntention insert failed',
      getTimestamp: () => now,
      createUpdatePayload: timestamp => ({ intention, updated_at: timestamp }),
      createInsertPayload: timestamp => ({ ...next, created_at: timestamp, updated_at: timestamp }),
    }))
    if (!persisted) {
      // Put back only this week's row: another save may have landed meanwhile.
      set({
        reviews: get().reviews
          .filter(r => r.week_id !== weekId)
          .concat(existing ? [existing] : []),
      })
    }
    return persisted
  },

  normalizeOrders: (date) => {
    const { tasks, updateTask } = get()
    const dayTasks = tasks.filter(t => t.date === date).sort((a, b) => a.order - b.order)
    dayTasks.forEach((task, index) => {
      const newOrder = (index + 1) * 1000
      if (task.order !== newOrder) {
        void updateTask(task.id, { order: newOrder }, { quiet: true })
      }
    })
  },

  showToast: (message, action) => set({ toast: { id: nextToastId++, message, action } }),

  dismissToast: () => set({ toast: null }),

  setOpenTask: (taskId) => set({ openTaskId: taskId }),

  setBacklogOpen: (open) => set({ backlogOpen: open }),

  setBacklogFaded: (faded) => set({ backlogFaded: faded }),

  setCaptureDay: (day) => set({ captureDay: day }),

  setCaptureTarget: (day) => set({ captureTarget: day }),

  setWrapUpOpen: (open) => {
    // Saved early, a week would count as finished before it began.
    if (open && get().currentWeekStart > getWeekStart(new Date())) {
      get().showToast('You can wrap up this week once it has started')
      return
    }
    set({ wrapUpOpen: open })
  },

  setWrapUpDraft: (draft) => set({ wrapUpDraft: draft }),

  setPastWeeksOpen: (open) => set({ pastWeeksOpen: open }),

  setCalendarSetupOpen: (open) => set({ calendarSetupOpen: open }),

  setInstallHelpOpen: (open) => set({ installHelpOpen: open }),

  setTagFilter: (tag) => set({ tagFilter: tag }),

  openPlan: (only) => set({ plan: only ? { only } : {}, openTaskId: null }),

  closePlan: () => set({ plan: null }),

  setStatsOpen: (open) => set({ statsOpen: open }),

  setFocusedColumn: (columnId) => set({ focusedColumnId: columnId }),

  setFocusedTask: (taskId) => set({ focusedTaskId: taskId }),

  openKeyboardHelp: () => set({ keyboardHelpOpen: true }),

  closeKeyboardHelp: () => set({ keyboardHelpOpen: false }),

  openAppleRemindersSetup: () => set({ appleRemindersSetupOpen: true }),

  closeAppleRemindersSetup: () => set({ appleRemindersSetupOpen: false }),

  moveFocusedTask: async (direction) => {
    const { focusedTaskId, tasks, currentWeekStart } = get()
    const task = tasks.find(item => item.id === focusedTaskId)
    if (!task?.date) return
    const weekDays = getWeekDays(currentWeekStart).map(formatDate)
    const currentIndex = weekDays.indexOf(task.date)
    if (currentIndex === -1) return
    const targetDate = weekDays[currentIndex + direction]
    if (targetDate) await get().moveFocusedTaskTo(targetDate)
  },

  moveFocusedTaskTo: async (targetDate) => {
    const { focusedTaskId, tasks, currentWeekStart } = get()
    const task = tasks.find(item => item.id === focusedTaskId)
    if (!task) return false
    const weekDays = getWeekDays(currentWeekStart).map(formatDate)
    if (!canMoveTo(targetDate, weekDays, formatDate(new Date()))) return false
    if (task.date === targetDate) return true
    set({ focusedColumnId: targetDate })
    await get().moveTask(task.id, targetDate, getTopOrderForDate(tasks, targetDate))
    return true
  },

  loadHabitTemplates: async () => {
    const isCurrent = watchSaves()
    const { data, error } = await supabase
      .from('habit_templates')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('loadHabitTemplates failed', error)
      return false
    }

    if (isCurrent() || get().loadedAt === null) set({ habitTemplates: (data as HabitTemplate[]) ?? [] })
    return true
  },

  loadHabitInstancesForWeek: async (weekStart) => {
    const days = getWeekDays(weekStart).map(formatDate)
    const isCurrent = watchSaves()
    const { data, error } = await supabase
      .from('habit_instances')
      .select('*')
      .gte('for_date', days[0])
      .lte('for_date', days[6])

    if (error) {
      console.error('loadHabitInstancesForWeek failed', error)
      return false
    }

    const rows = (data as HabitInstance[]) ?? []
    set(state => ({
      // Copies made meanwhile are not in the answer yet.
      habitInstances: isCurrent() ? rows
        : [...rows, ...state.habitInstances.filter(item => !rows.some(row => row.id === item.id))],
    }))
    return true
  },

  generateHabitInstancesForWeek: async (weekStart) => {
    const { tasks, habitTemplates, habitInstances } = get()
    const periodStartKey = formatDate(weekStart)
    const todayKey = formatDate(new Date())

    const fill = async (template: HabitTemplate) => {
      const baseTask = tasks.find((t) => t.id === template.task_id)
      if (!baseTask) return

      const dueDates = getDueDatesForWeek(template.recurrence, weekStart, getHabitAnchorDate(baseTask))

      for (const dueDate of dueDates) {
        const dateKey = formatDate(dueDate)
        if (dateKey < todayKey) continue
        // The task that repeats is itself the first occurrence, on its planned
        // day or on the day it was moved to.
        if (dateKey === (baseTask.planned_date ?? baseTask.date) || dateKey === baseTask.date) continue

        const alreadyExists = habitInstances.some(
          (inst) => inst.habit_template_id === template.id && inst.for_date === dateKey,
        )
        if (alreadyExists) continue

        const { data, error } = await save(supabase.rpc('create_habit_occurrence', {
          p_template_id: template.id,
          p_task_id: createId(),
          p_instance_id: createId(),
          p_event_id: createId(),
          p_for_date: dateKey,
          p_period_start: periodStartKey,
        }))
        if (error) {
          throw new Error(`Failed to schedule habit: ${error.message}`)
        }
        if (!data) continue

        const result = data as { task: Task; instance: HabitInstance; event: TaskEvent }
        set((state) => ({
          tasks: state.tasks.some((task) => task.id === result.task.id)
            ? state.tasks : [...state.tasks, result.task],
          habitInstances: state.habitInstances.some((instance) => instance.id === result.instance.id)
            ? state.habitInstances : [...state.habitInstances, result.instance],
          events: state.events.some((event) => event.id === result.event.id)
            ? state.events : [...state.events, result.event],
          habitTaskIds: state.habitTaskIds && new Set(state.habitTaskIds).add(result.task.id),
        }))
      }
    }

    // Side by side, and one repeat that fails doesn't hold back the others.
    const results = await Promise.allSettled(habitTemplates.filter((t) => t.active).map(fill))
    const failure = results.find((result) => result.status === 'rejected')
    if (failure) throw failure.reason
  },

  upsertHabitTemplate: async (taskId, rule, targetPerPeriod = 1, stopFrom) => {
    if (!rule) {
      await get().deleteHabitTemplateForTask(taskId, stopFrom)
      return
    }

    const existing = get().habitTemplates.find((t) => t.task_id === taskId)
    const now = new Date().toISOString()

    if (existing) {
      const { data, error } = await save(supabase
        .from('habit_templates')
        .update({
          recurrence: rule,
          target_per_period: targetPerPeriod,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('*')
        .single())

      if (error) {
        throw new Error(`Failed to save habit repeat: ${error.message}`)
      }
      set((state) => ({
        habitTemplates: state.habitTemplates.map((template) =>
          template.id === existing.id ? data as HabitTemplate : template,
        ),
      }))
      await get().generateHabitInstancesForWeek(get().currentWeekStart)
      return
    }

    const template: HabitTemplate = {
      id: createId(),
      user_id: '',
      task_id: taskId,
      recurrence: rule,
      target_per_period: targetPerPeriod,
      active: true,
      created_at: now,
      updated_at: now,
    }

    const { data, error } = await save(supabase
      .from('habit_templates')
      .insert({
        id: template.id,
        task_id: template.task_id,
        recurrence: template.recurrence,
        target_per_period: template.target_per_period,
        active: template.active,
        created_at: template.created_at,
        updated_at: template.updated_at,
      })
      .select()
      .single())

    if (error) {
      throw new Error(`Failed to save habit repeat: ${error.message}`)
    }

    set((state) => ({
      habitTemplates: [...state.habitTemplates, data as HabitTemplate],
      habitTaskIds: state.habitTaskIds && new Set(state.habitTaskIds).add(taskId),
    }))

    await get().generateHabitInstancesForWeek(get().currentWeekStart)
  },

  deleteHabitTemplateForTask: async (taskId, fromDate = formatDate(new Date())) => {
    const template = get().habitTemplates.find((t) => t.task_id === taskId)
    if (!template) return

    const { data, error } = await save(supabase.rpc('remove_habit_template_for_task', {
      p_task_id: taskId,
      p_from_date: fromDate,
    }))

    if (error) {
      throw new Error(`Failed to remove habit repeat: ${error.message}`)
    }

    const removedTaskIds = new Set((data as { deleted_task_ids: string[] }).deleted_task_ids)
    set((state) => ({
      habitTemplates: state.habitTemplates.filter((item) => item.id !== template.id),
      habitInstances: state.habitInstances.filter((item) => item.habit_template_id !== template.id),
      tasks: state.tasks.filter((task) => !removedTaskIds.has(task.id)),
    }))
    await get().loadHabitTaskIds()
  },
}))
