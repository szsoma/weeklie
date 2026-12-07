import { create } from 'zustand'
import { subWeeks } from 'date-fns'
import { supabase } from './lib/supabase'
import { createId } from './nanoid'
import { formatDate, getWeekDays, getWeekId, getWeekStart } from './dates'
import { getNextAvailableRecurringDate, getRecurringSeedsForWeek } from './lib/recurrence'
import { getTopOrderForDate, resolveQuickCaptureDate } from './lib/quick-capture'
import { fetchAllPages } from './lib/pagination'
import { findOverdueTasks } from './rollover'
import { restoreDeletedTask, revertDayCheckin, revertTaskUpdate } from './lib/optimistic'
import { playChime } from './lib/sound'
import { getDueDatesForWeek, getHabitAnchorDate } from './lib/habits'
import type {
  DayCheckin,
  FocusColumnId,
  HabitInstance,
  HabitTemplate,
  QuickCaptureDestination,
  RecurrenceRule,
  Task,
  TaskEvent,
  TaskEventType,
  WeekReview,
} from './types'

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
  const { error } = await supabase.from('task_events').insert(event)
  if (error) console.error('Failed to log event', error)
}

const HIDE_DONE_KEY = 'weeklie.hideDone'
function readHideDone(): boolean {
  try {
    return globalThis.localStorage?.getItem(HIDE_DONE_KEY) === '1'
  } catch {
    return false
  }
}

type AddTaskOptions = Partial<Pick<
  Task,
  'color' | 'recurrence' | 'note' | 'due_time' | 'planned_date' | 'order'
>> & {
  silent?: boolean;
};

type SaveIntentionInput = {
  weekStart: Date;
  intention: string;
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

type State = {
  tasks: Task[]
  events: TaskEvent[]
  reviews: WeekReview[]
  dayCheckins: DayCheckin[]
  currentWeekStart: Date
  isLoading: boolean
  hideDone: boolean
  quickCaptureOpen: boolean
  quickCaptureNotice: string | null
  backlogSearchFocused: boolean
  todayFocusActive: boolean
  focusedColumnId: FocusColumnId
  focusedTaskId: string | null
  keyboardHelpOpen: boolean
  habitTemplates: HabitTemplate[]
  habitInstances: HabitInstance[]
}

type Actions = {
  loadTasks: () => Promise<boolean>
  loadEvents: () => Promise<void>
  loadReviews: () => Promise<void>
  loadDayCheckinsForWeek: (weekStart: Date) => Promise<void>
  clearSessionData: () => void
  addTask: (title: string, date: string | null, options?: AddTaskOptions) => Promise<Task | null>
  updateTask: (id: string, updates: Partial<Task>) => Promise<boolean>
  toggleDone: (id: string) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  moveTask: (id: string, newDate: string | null, newOrder: number) => Promise<void>
  copyLastWeekTasks: () => Promise<number>
  generateRecurringTasksForWeek: (weekStart: Date) => Promise<void>
  setCurrentWeekStart: (date: Date) => Promise<void>
  rolloverTasks: () => Promise<number>
  saveReview: (review: WeekReview) => Promise<boolean>
  saveIntention: (input: SaveIntentionInput) => Promise<void>
  normalizeOrders: (date: string | null) => void
  setHideDone: (value: boolean) => void
  openQuickCapture: () => void
  closeQuickCapture: () => void
  clearQuickCaptureNotice: () => void
  setBacklogSearchFocused: (focused: boolean) => void
  setTodayFocusActive: (active: boolean) => void
  setFocusedColumn: (columnId: FocusColumnId) => void
  setFocusedTask: (taskId: string | null) => void
  moveFocusedTask: (direction: -1 | 1) => Promise<void>
  openKeyboardHelp: () => void
  closeKeyboardHelp: () => void
  toggleTodayFocus: () => void
  upsertDayCheckin: (date: string, updates: Partial<Pick<DayCheckin, 'energy' | 'mood' | 'note'>>) => Promise<void>
  createTaskFromQuickCapture: (input: {
    title: string;
    destination: QuickCaptureDestination;
    note: string;
    due_time: string | null;
    color: string | null;
  }) => Promise<Task | null>
  loadHabitTemplates: () => Promise<boolean>
  loadHabitInstancesForWeek: (weekStart: Date) => Promise<boolean>
  generateHabitInstancesForWeek: (weekStart: Date) => Promise<void>
  upsertHabitTemplate: (taskId: string, rule: RecurrenceRule | null, targetPerPeriod?: number) => Promise<void>
  archiveHabitTemplate: (templateId: string) => Promise<void>
  deleteHabitTemplateForTask: (taskId: string) => Promise<void>
}

function getTaskCarryoverOptions(
  task: Task,
  overrides: AddTaskOptions = {},
): AddTaskOptions {
  return {
    color: task.color,
    recurrence: task.recurrence,
    note: task.note,
    due_time: task.due_time,
    ...overrides,
  }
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

export const useStore = create<State & Actions>((set, get) => ({
  tasks: [],
  events: [],
  reviews: [],
  dayCheckins: [],
  currentWeekStart: getWeekStart(new Date()),
  isLoading: true,
  hideDone: readHideDone(),
  quickCaptureOpen: false,
  quickCaptureNotice: null,
  backlogSearchFocused: false,
  todayFocusActive: false,
  focusedColumnId: null,
  focusedTaskId: null,
  keyboardHelpOpen: false,
  habitTemplates: [],
  habitInstances: [],

  loadTasks: async () => {
    try {
      const data = await fetchAllPages<Task>((from, to) => supabase
        .from('tasks')
        .select('*')
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to))
      const tasks = data.slice().sort((a, b) => a.order - b.order)
      set({ tasks, isLoading: false })
      await get().generateRecurringTasksForWeek(get().currentWeekStart)
      return true
    } catch (error) {
      console.error('loadTasks failed', error)
      set({ isLoading: false })
      return false
    }
  },

  loadEvents: async () => {
    try {
      const events = await fetchAllPages<TaskEvent>((from, to) => supabase
        .from('task_events')
        .select('*')
        .order('id', { ascending: true })
        .range(from, to))
      set({ events })
    } catch (error) {
      console.error('loadEvents failed', error)
    }
  },

  loadReviews: async () => {
    try {
      const reviews = await fetchAllPages<WeekReview>((from, to) => supabase
        .from('week_reviews')
        .select('*')
        .order('week_id', { ascending: true })
        .range(from, to))
      set({ reviews })
    } catch (error) {
      console.error('loadReviews failed', error)
    }
  },

  loadDayCheckinsForWeek: async (weekStart) => {
    const days = getWeekDays(weekStart).map(formatDate)
    const { data, error } = await supabase
      .from('day_checkins')
      .select('*')
      .gte('date', days[0])
      .lte('date', days[6])

    if (error) {
      console.error('loadDayCheckinsForWeek failed', error)
      return
    }

    set({ dayCheckins: (data as DayCheckin[]) ?? [] })
  },

  clearSessionData: () => set({
    tasks: [],
    events: [],
    reviews: [],
    dayCheckins: [],
    quickCaptureOpen: false,
    quickCaptureNotice: null,
    backlogSearchFocused: false,
    todayFocusActive: false,
    focusedColumnId: null,
    focusedTaskId: null,
    keyboardHelpOpen: false,
    habitTemplates: [],
    habitInstances: [],
    isLoading: false,
  }),

  addTask: async (title, date, options = {}) => {
    const tasks = get().tasks
    const dayTasks = tasks.filter(t => t.date === date)
    const maxOrder = dayTasks.length > 0 ? Math.max(...dayTasks.map(t => t.order)) : 0
    const now = new Date().toISOString()
    const task: Task = {
      id: createId(),
      title,
      date,
      done: false,
      done_at: null,
      color: options.color ?? null,
      recurrence: options.recurrence ?? null,
      note: options.note ?? null,
      due_time: options.due_time ?? null,
      order: options.order ?? maxOrder + 1,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      planned_date: options.planned_date ?? date,
      rolled_over_count: 0,
      last_rolled_over_at: null,
    }
    // optimistic insert; revert on error
    set({ tasks: [...tasks, task] })
    const { error } = await supabase.from('tasks').insert(task)
    if (error) {
      console.error('addTask failed', error)
      set({ tasks: get().tasks.filter(t => t.id !== task.id) })
      return null
    }
    if (!options.silent) playChime('add')
    await logEvent(task.id, 'created', null, date)
    return task
  },

  updateTask: async (id, updates) => {
    const previous = get().tasks.find(t => t.id === id)
    if (!previous) return false
    const applied: Partial<Task> = { ...updates, updated_at: new Date().toISOString() }
    set(state => ({ tasks: state.tasks.map(t => (t.id === id ? { ...t, ...applied } : t)) }))
    const { error } = await supabase.from('tasks').update(applied).eq('id', id)
    if (error) {
      console.error('updateTask failed', error)
      set(state => ({ tasks: revertTaskUpdate(state.tasks, previous, applied) }))
      return false
    }
    return true
  },

  toggleDone: async (id) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return
    const done = !task.done
    const now = new Date().toISOString()
    const saved = await get().updateTask(id, { done, done_at: done ? now : null })
    if (!saved) return
    if (done) playChime('complete')
    await logEvent(id, done ? 'completed' : 'reopened', task.date, task.date)

    if (!done || !task.recurrence) return

    const nextDate = getNextAvailableRecurringDate(get().tasks, task)
    if (!nextDate) return

    await get().addTask(task.title, nextDate, getTaskCarryoverOptions(task, {
      planned_date: nextDate,
      silent: true,
    }))
  },

  deleteTask: async (id) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return
    const now = new Date().toISOString()
    // optimistic soft-delete: hide immediately
    set(state => ({ tasks: state.tasks.filter(t => t.id !== id) }))
    const { error } = await supabase
      .from('tasks')
      .update({ deleted_at: now, updated_at: now })
      .eq('id', id)
    if (error) {
      console.error('deleteTask failed', error)
      set(state => ({ tasks: restoreDeletedTask(state.tasks, task) }))
      return
    }
    await logEvent(id, 'deleted', task.date, null)
  },

  moveTask: async (id, newDate, newOrder) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return
    const saved = await get().updateTask(id, { date: newDate, order: newOrder })
    if (!saved) return
    await logEvent(id, 'moved', task.date, newDate)

    const dayTasks = get().tasks
      .filter(t => t.date === newDate && t.id !== id)
      .map(t => t.order)

    const needsNormalization = dayTasks.some(o => Math.abs(o - newOrder) < 0.001)
    if (needsNormalization) {
      setTimeout(() => get().normalizeOrders(newDate), 0)
    }
  },

  copyLastWeekTasks: async () => {
    const { currentWeekStart, tasks } = get()
    const previousWeekStart = subWeeks(currentWeekStart, 1)
    const previousDays = getWeekDays(previousWeekStart).map(formatDate)
    const currentDays = getWeekDays(currentWeekStart).map(formatDate)
    const copied = tasks
      .filter(task => task.date !== null && previousDays.includes(task.date) && !task.done)
      .sort((a, b) => {
        if (a.date === b.date) return a.order - b.order
        return (a.date ?? '').localeCompare(b.date ?? '')
      })

    for (const task of copied) {
      const previousDayIndex = previousDays.indexOf(task.date!)
      const targetDate = currentDays[previousDayIndex]
      if (!targetDate) continue
      await get().addTask(task.title, targetDate, getTaskCarryoverOptions(task, {
        recurrence: null,
        due_time: null,
        silent: true,
      }))
    }

    return copied.length
  },

  generateRecurringTasksForWeek: async (weekStart) => {
    const seeds = getRecurringSeedsForWeek(get().tasks, weekStart)
    for (const seed of seeds) {
      await get().addTask(seed.sourceTask.title, seed.date, getTaskCarryoverOptions(seed.sourceTask, {
        planned_date: seed.date,
        silent: true,
      }))
    }
  },

  setCurrentWeekStart: async (date) => {
    const weekDays = getWeekDays(date).map(formatDate)
    set({
      currentWeekStart: date,
      todayFocusActive: weekDays.includes(formatDate(new Date()))
        ? get().todayFocusActive
        : false,
    })
    await get().generateRecurringTasksForWeek(date)
  },

  rolloverTasks: async () => {
    const today = formatDate(new Date())
    if (findOverdueTasks(get().tasks, { today }).length === 0) return 0

    // Look habit tasks up in the database rather than in state: habit
    // templates may still be loading, and instances are only loaded for the
    // visible week.
    let habitTaskIds: Set<string>
    try {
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
      habitTaskIds = new Set([...instanceRows, ...templateRows].map(row => row.task_id))
    } catch (error) {
      console.error('rolloverTasks could not load habit tasks', error)
      return 0
    }

    const overdue = findOverdueTasks(get().tasks, { today, skipTaskIds: habitTaskIds })
    let moved = 0
    for (const task of overdue) {
      const saved = await get().updateTask(task.id, {
        date: today,
        rolled_over_count: task.rolled_over_count + 1,
        last_rolled_over_at: today,
        planned_date: task.planned_date ?? task.date,
      })
      if (!saved) continue
      moved += 1
      await logEvent(task.id, 'rolled-over', task.date, today)
    }

    return moved
  },

  saveReview: async (review) => {
    const prev = get().reviews
    // optimistic
    set({ reviews: prev.filter(r => r.week_id !== review.week_id).concat(review) })

    const persisted = await persistReviewChange({
      weekId: review.week_id,
      selectErrorMessage: 'saveReview select failed',
      updateErrorMessage: 'saveReview update failed',
      insertErrorMessage: 'saveReview insert failed',
      createUpdatePayload: now => ({ ...review, updated_at: now }),
      createInsertPayload: now => ({ ...review, created_at: now, updated_at: now }),
    })

    if (!persisted) {
      set({ reviews: prev })
    }
    return persisted
  },

  saveIntention: async ({ weekStart, intention }) => {
    const prev = get().reviews
    const weekId = getWeekId(weekStart)
    const now = new Date().toISOString()
    const existing = prev.find(review => review.week_id === weekId)
    const nextReview: WeekReview = existing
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

    set({ reviews: prev.filter(r => r.week_id !== weekId).concat(nextReview) })

    const persisted = await persistReviewChange({
      weekId,
      selectErrorMessage: 'saveIntention select failed',
      updateErrorMessage: 'saveIntention update failed',
      insertErrorMessage: 'saveIntention insert failed',
      getTimestamp: () => now,
      createUpdatePayload: timestamp => ({ intention, updated_at: timestamp }),
      createInsertPayload: timestamp => ({
        week_id: weekId,
        intention,
        viewed_at: timestamp,
        updated_at: timestamp,
      }),
    })

    if (!persisted) {
      set({ reviews: prev })
    }
  },

  normalizeOrders: (date) => {
    const { tasks, updateTask } = get()
    const dayTasks = tasks.filter(t => t.date === date).sort((a, b) => a.order - b.order)
    dayTasks.forEach((task, index) => {
      const newOrder = (index + 1) * 1000
      if (task.order !== newOrder) {
        updateTask(task.id, { order: newOrder })
      }
    })
  },

  setHideDone: (value) => {
    try {
      globalThis.localStorage?.setItem(HIDE_DONE_KEY, value ? '1' : '0')
    } catch {
      // ignore storage failures (private mode, etc.)
    }
    set({ hideDone: value })
  },

  openQuickCapture: () => set({ quickCaptureOpen: true }),

  closeQuickCapture: () => set({ quickCaptureOpen: false }),

  clearQuickCaptureNotice: () => set({ quickCaptureNotice: null }),

  setBacklogSearchFocused: (focused) => set({ backlogSearchFocused: focused }),

  setTodayFocusActive: (active) => set({ todayFocusActive: active }),

  setFocusedColumn: (columnId) => set({ focusedColumnId: columnId }),

  setFocusedTask: (taskId) => set({ focusedTaskId: taskId }),

  openKeyboardHelp: () => set({ keyboardHelpOpen: true }),

  closeKeyboardHelp: () => set({ keyboardHelpOpen: false }),

  toggleTodayFocus: () => {
    const currentWeekDays = getWeekDays(get().currentWeekStart).map(formatDate)
    const today = formatDate(new Date())
    if (!currentWeekDays.includes(today)) return
    set({ todayFocusActive: !get().todayFocusActive })
  },

  moveFocusedTask: async (direction) => {
    const { focusedTaskId, tasks, currentWeekStart } = get()
    if (!focusedTaskId) return
    const task = tasks.find(item => item.id === focusedTaskId)
    if (!task?.date) return
    const weekDays = getWeekDays(currentWeekStart).map(formatDate)
    const currentIndex = weekDays.indexOf(task.date)
    if (currentIndex === -1) return
    const targetDate = weekDays[currentIndex + direction]
    if (!targetDate) return
    await get().moveTask(task.id, targetDate, getTopOrderForDate(tasks, targetDate))
    set({ focusedColumnId: targetDate })
  },

  upsertDayCheckin: async (date, updates) => {
    const existing = get().dayCheckins.find(checkin => checkin.date === date)
    const now = new Date().toISOString()
    const applied: Partial<DayCheckin> = { ...updates, updated_at: now }
    const optimistic = existing
      ? { ...existing, ...applied }
      : {
          id: `pending-${date}`,
          user_id: '',
          date,
          energy: updates.energy ?? null,
          mood: updates.mood ?? null,
          note: updates.note ?? null,
          created_at: now,
          updated_at: now,
        }

    set(state => ({
      dayCheckins: state.dayCheckins.filter(checkin => checkin.date !== date).concat(optimistic as DayCheckin),
    }))

    const { data, error } = await supabase
      .from('day_checkins')
      .upsert({ date, ...updates }, { onConflict: 'user_id,date' })
      .select()
      .single()

    if (error) {
      console.error('upsertDayCheckin failed', error)
      set(state => ({ dayCheckins: revertDayCheckin(state.dayCheckins, date, existing, applied) }))
      return
    }

    set({
      dayCheckins: get().dayCheckins
        .filter(checkin => checkin.date !== date)
        .concat(data as DayCheckin),
    })
  },

  createTaskFromQuickCapture: async (input) => {
    const title = input.title.trim()
    if (!title) return null

    const targetDate = resolveQuickCaptureDate(input.destination, get().currentWeekStart)
    const task = await get().addTask(title, targetDate, {
      note: input.note.trim() || null,
      due_time: input.due_time,
      color: input.color,
      order: getTopOrderForDate(get().tasks, targetDate),
    })

    if (task) {
      const label = targetDate === null
        ? 'backlog'
        : input.destination === 'today'
          ? 'today'
          : input.destination
      set({
        quickCaptureOpen: false,
        quickCaptureNotice: `Added to ${label}`,
      })
    }

    return task
  },

  loadHabitTemplates: async () => {
    const { data, error } = await supabase
      .from('habit_templates')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('loadHabitTemplates failed', error)
      return false
    }

    set({ habitTemplates: (data as HabitTemplate[]) ?? [] })
    return true
  },

  loadHabitInstancesForWeek: async (weekStart) => {
    const days = getWeekDays(weekStart).map(formatDate)
    const { data, error } = await supabase
      .from('habit_instances')
      .select('*')
      .gte('for_date', days[0])
      .lte('for_date', days[6])

    if (error) {
      console.error('loadHabitInstancesForWeek failed', error)
      return false
    }

    set({ habitInstances: (data as HabitInstance[]) ?? [] })
    return true
  },

  generateHabitInstancesForWeek: async (weekStart) => {
    const { tasks, habitTemplates, habitInstances } = get()
    const periodStartKey = formatDate(weekStart)
    const todayKey = formatDate(new Date())

    for (const template of habitTemplates.filter((t) => t.active)) {
      const baseTask = tasks.find((t) => t.id === template.task_id)
      if (!baseTask) continue

      const dueDates = getDueDatesForWeek(template.recurrence, weekStart, getHabitAnchorDate(baseTask))

      for (const dueDate of dueDates) {
        const dateKey = formatDate(dueDate)
        if (dateKey < todayKey) continue

        const alreadyExists = habitInstances.some(
          (inst) => inst.habit_template_id === template.id && inst.for_date === dateKey,
        )
        if (alreadyExists) continue

        const { data, error } = await supabase.rpc('create_habit_occurrence', {
          p_template_id: template.id,
          p_task_id: createId(),
          p_instance_id: createId(),
          p_event_id: createId(),
          p_for_date: dateKey,
          p_period_start: periodStartKey,
        })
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
        }))
      }
    }
  },

  upsertHabitTemplate: async (taskId, rule, targetPerPeriod = 1) => {
    if (!rule) {
      await get().deleteHabitTemplateForTask(taskId)
      return
    }

    const existing = get().habitTemplates.find((t) => t.task_id === taskId)
    const now = new Date().toISOString()

    if (existing) {
      const { data, error } = await supabase
        .from('habit_templates')
        .update({
          recurrence: rule,
          target_per_period: targetPerPeriod,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('*')
        .single()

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

    const { data, error } = await supabase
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
      .single()

    if (error) {
      throw new Error(`Failed to save habit repeat: ${error.message}`)
    }

    set((state) => ({ habitTemplates: [...state.habitTemplates, data as HabitTemplate] }))

    await get().generateHabitInstancesForWeek(get().currentWeekStart)
  },

  archiveHabitTemplate: async (templateId) => {
    const prev = get().habitTemplates
    set({
      habitTemplates: prev.map((t) =>
        t.id === templateId ? { ...t, active: false } : t,
      ),
    })

    const { error } = await supabase
      .from('habit_templates')
      .update({ active: false })
      .eq('id', templateId)

    if (error) {
      console.error('archiveHabitTemplate failed', error)
      set({ habitTemplates: prev })
    }
  },

  deleteHabitTemplateForTask: async (taskId) => {
    const template = get().habitTemplates.find((t) => t.task_id === taskId)
    if (!template) return

    const { data, error } = await supabase.rpc('remove_habit_template_for_task', {
      p_task_id: taskId,
      p_from_date: formatDate(new Date()),
    })

    if (error) {
      throw new Error(`Failed to remove habit repeat: ${error.message}`)
    }

    const removedTaskIds = new Set((data as { deleted_task_ids: string[] }).deleted_task_ids)
    set((state) => ({
      habitTemplates: state.habitTemplates.filter((item) => item.id !== template.id),
      habitInstances: state.habitInstances.filter((item) => item.habit_template_id !== template.id),
      tasks: state.tasks.filter((task) => !removedTaskIds.has(task.id)),
    }))
  },
}))
