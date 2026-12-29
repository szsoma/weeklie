// Demo mode: a tiny in-browser stand-in for the Supabase client.
// Implements only the query-builder surface the store uses and keeps every
// row in this visitor's localStorage. Nothing leaves the browser.
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { addDays, differenceInCalendarDays, format, startOfDay, startOfWeek } from 'date-fns'
import { SAMPLE_ID_PREFIX } from './demo-limits'
import { computeWeekStats } from './week-stats'

type Row = Record<string, unknown>
type Db = Record<string, Row[]>
type Result = { data: unknown; error: { message: string } | null }

// v4: sample tasks have their own ids, so they don't count toward the limit.
const STORAGE_KEY = 'weeklie.demo.v4'
export const DEMO_EMAIL = 'demo@weekly.local'
const DEMO_USER_ID = 'demo-user'
const TABLES = ['tasks', 'task_events', 'week_reviews', 'habit_templates', 'habit_instances']

const randomId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
const nowIso = () => new Date().toISOString()

function seed(): Db {
  // Days are capped at Sunday so every sample is in the visible week, except
  // yesterday's, which shows that an unfinished task stays on its day.
  const today = startOfDay(new Date())
  const sunday = addDays(startOfWeek(today, { weekStartsOn: 1 }), 6)
  const daysLeft = differenceInCalendarDays(sunday, today)
  const day = (n: number) => format(addDays(today, Math.min(n, daysLeft)), 'yyyy-MM-dd')
  const samples: Row[] = [
    { title: 'Unfinished yesterday: it stays here until you tick it', date: day(-1) },
    { title: 'Welcome to Weekly, this is a demo', date: day(0), done: true },
    { title: 'Click a task to change its day, time, length or note', date: day(0), color: 'red' },
    { title: 'Drag a task to another day', date: day(0), note: 'On a computer: select it and press 1 to 7 for Monday to Sunday, E to rename, D to duplicate. Press ? for every shortcut.' },
    { title: 'Type “gym fri 7am” in the bar below', date: day(1), note: 'Plain words set the day and time. A lone ! marks it important, and // starts a note: “call Anna @fri ! // the invoice”.' },
    { title: 'Team lunch', date: day(2), due_time: '12:30', estimate_minutes: 60, tags: ['demo'], note: 'Tags group tasks: type #acme in the bar. Open a task and press its tag to see only those.' },
    { title: 'Plan the weekend', date: day(4), note: 'End a task with “every sat” to repeat it: “plan the weekend every sat”. Press P to plan the week one task at a time.' },
    { title: 'Ideas wait here until you give them a day', date: null, note: 'Tip: paste a list into the bar to add one task per line.' },
    { title: 'Renew passport', date: null, rolled_over_count: 3 },
  ]
  const tasks = samples.map((sample, i) => tableDefaults('tasks', {
    id: `${SAMPLE_ID_PREFIX}${i + 1}`, order: i + 1, planned_date: sample.date,
    done_at: sample.done ? nowIso() : null, ...sample,
  }))
  return { ...sampleHistory(today, tasks), habit_templates: [], habit_instances: [] }
}

export const HISTORY_ID_PREFIX = `${SAMPLE_ID_PREFIX}history-`
const HISTORY_TITLES = ['Weekly groceries', 'Gym', 'Reply to emails', 'Pay rent', 'Call Mum', 'Tidy the desk', 'Read a chapter', 'Water the plants']
// Done tasks per week, oldest first, and the weekdays they land on (0 = Monday).
const HISTORY_DONE = [4, 6, 5, 7, 3, 6, 8, 5, 6, 7]
const HISTORY_DAYS = [1, 2, 0, 3, 1, 4, 2, 5, 1, 2, 6, 3]

/**
 * Ten finished weeks before this one, so Stats has something to show: done
 * tasks in past weeks (never open ones, which Plan mode would ask about),
 * "Renew passport" carried three times, and a few finished wrap-ups.
 */
function sampleHistory(today: Date, tasks: Row[]): Pick<Db, 'tasks' | 'task_events' | 'week_reviews'> {
  const thisWeek = startOfWeek(today, { weekStartsOn: 1 })
  const weekStart = (ago: number) => addDays(thisWeek, -7 * ago)
  const key = (date: Date) => format(date, 'yyyy-MM-dd')
  const history: Row[] = []
  HISTORY_DONE.forEach((count, i) => {
    const ago = HISTORY_DONE.length - i
    for (let n = 0; n < count; n += 1) {
      const date = key(addDays(weekStart(ago), HISTORY_DAYS[(i + n) % HISTORY_DAYS.length]))
      history.push(tableDefaults('tasks', {
        id: `${HISTORY_ID_PREFIX}${ago}-${n + 1}`, title: HISTORY_TITLES[(i * 3 + n) % HISTORY_TITLES.length],
        date, planned_date: date, done: true, done_at: `${date}T17:00:00.000Z`, order: n + 1,
        created_at: `${date}T08:00:00.000Z`,
      }))
    }
  })

  const passport = `${SAMPLE_ID_PREFIX}9`
  const event = (type: string, from: Date, to: Date | null) => tableDefaults('task_events', {
    id: randomId(), task_id: passport, type, from_date: key(from), to_date: to && key(to),
    created_at: `${key(addDays(from, 1))}T09:00:00.000Z`,
  })
  const task_events = [
    event('rolled-over', addDays(weekStart(4), 3), addDays(weekStart(3), 1)),
    event('rolled-over', addDays(weekStart(3), 1), addDays(weekStart(2), 4)),
    event('rolled-over', addDays(weekStart(2), 4), addDays(weekStart(1), 2)),
    event('moved', addDays(weekStart(1), 2), null),
  ]

  const allTasks = [...tasks, ...history]
  const stats = new Map(computeWeekStats(allTasks as never, task_events as never, key(today)).map((row) => [row.week_id, row]))
  const notes: [number, string, string][] = [
    [5, 'Get the tax papers together', 'Slow start, strong finish.'],
    [3, 'Finish the portfolio update', 'Did less than planned, but the right things.'],
    [2, 'Rest more', 'Kept the evenings free. Worth repeating.'],
  ]
  const week_reviews = notes.map(([ago, intention, reflection]) => {
    const start = weekStart(ago)
    const weekId = format(start, "RRRR-'W'II")
    const counts = stats.get(weekId)
    const sunday = `${key(addDays(start, 6))}T19:00:00.000Z`
    return tableDefaults('week_reviews', {
      id: randomId(), week_id: weekId, intention, reflection,
      completed_count: counts?.done ?? 0, planned_count: counts?.planned ?? 0, rolled_over_count: counts?.carried ?? 0,
      viewed_at: sunday, reviewed_at: sunday, streak: 1, completed_task_ids: [], rolled_over_task_ids: [],
      created_at: sunday, updated_at: sunday,
    })
  })
  return { tasks: allTasks, task_events, week_reviews }
}

function load(): Db {
  try {
    localStorage.removeItem('weeklie.demo.v1')
    localStorage.removeItem('weeklie.demo.v2')
    localStorage.removeItem('weeklie.demo.v3')
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const db = JSON.parse(raw) as Db
      for (const t of TABLES) db[t] ??= []
      return db
    }
  } catch { /* storage unavailable: fall through to a fresh in-memory db */ }
  const db = seed()
  save(db)
  return db
}

let db: Db | null = null
const getDb = () => (db ??= load())
function save(next: Db) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* in-memory only */ }
}
const persist = () => save(getDb())

function tableDefaults(table: string, row: Row): Row {
  const now = nowIso()
  const base: Row = { user_id: DEMO_USER_ID, created_at: now }
  if (table === 'tasks') Object.assign(base, {
    done: false, done_at: null, color: null, note: null, due_time: null, order: 1,
    updated_at: now, deleted_at: null, planned_date: null, rolled_over_count: 0,
    last_rolled_over_at: null, tags: [], estimate_minutes: null,
  })
  if (table === 'week_reviews') Object.assign(base, { updated_at: now, reviewed_at: null, intention: null })
  if (table === 'habit_templates') Object.assign(base, { updated_at: now, active: true, target_per_period: 1 })
  return { ...base, ...row }
}

type Filter = (row: Row) => boolean

class Query implements PromiseLike<Result> {
  private filters: Filter[] = []
  private sort: { col: string; asc: boolean } | null = null
  private span: [number, number] | null = null
  private returning = false
  private mode: 'many' | 'single' | 'maybe' = 'many'
  private table: string
  private op: 'select' | 'insert' | 'update'
  private payload: Row | Row[] | undefined

  constructor(table: string, op: 'select' | 'insert' | 'update', payload?: Row | Row[]) {
    this.table = table
    this.op = op
    this.payload = payload
  }

  select() { this.returning = true; return this }
  eq(col: string, v: unknown) { this.filters.push(r => r[col] === v); return this }
  is(col: string, v: unknown) { this.filters.push(r => (r[col] ?? null) === v); return this }
  gte(col: string, v: string) { this.filters.push(r => String(r[col]) >= v); return this }
  lte(col: string, v: string) { this.filters.push(r => String(r[col]) <= v); return this }
  order(col: string, opts?: { ascending?: boolean }) { this.sort = { col, asc: opts?.ascending !== false }; return this }
  range(from: number, to: number) { this.span = [from, to]; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  private run(): Result {
    // The demo has no rollup job: its weekly counts are worked out on read.
    const rows = this.table === 'week_stats' && this.op === 'select'
      ? computeWeekStats(getDb().tasks as never, getDb().task_events as never, format(new Date(), 'yyyy-MM-dd')) as unknown as Row[]
      : (getDb()[this.table] ??= [])
    let out: Row[]
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}]
      out = list.map(r => tableDefaults(this.table, structuredClone(r)))
      rows.push(...out)
      persist()
      if (!this.returning) return { data: null, error: null }
    } else if (this.op === 'update') {
      out = rows.filter(r => this.filters.every(f => f(r)))
      for (const r of out) Object.assign(r, structuredClone(this.payload))
      persist()
      if (!this.returning) return { data: null, error: null }
    } else {
      out = rows.filter(r => this.filters.every(f => f(r)))
    }
    if (this.sort) {
      const { col, asc } = this.sort
      out = [...out].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1))
    }
    if (this.span) out = out.slice(this.span[0], this.span[1] + 1)
    const copy = structuredClone(out)
    if (this.mode === 'many') return { data: copy, error: null }
    if (copy.length === 0) return this.mode === 'maybe' ? { data: null, error: null } : { data: null, error: { message: 'No rows' } }
    return { data: copy[0], error: null }
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(ok, fail)
  }
}

function rpc(name: string, args: Record<string, string>): Promise<Result> {
  const d = getDb()
  if (name === 'create_habit_occurrence') {
    const template = d.habit_templates.find(t => t.id === args.p_template_id && t.active)
    const base = template && d.tasks.find(t => t.id === template.task_id && !t.deleted_at)
    if (!template || !base) return Promise.resolve({ data: null, error: { message: 'Habit template unavailable' } })
    if (d.habit_instances.some(i => i.habit_template_id === args.p_template_id && i.for_date === args.p_for_date)) {
      return Promise.resolve({ data: null, error: null })
    }
    const sameDay = d.tasks.filter(t => t.date === args.p_for_date && !t.deleted_at).map(t => Number(t.order))
    const task = tableDefaults('tasks', {
      id: args.p_task_id, title: base.title, date: args.p_for_date, color: base.color,
      note: base.note, due_time: base.due_time, tags: base.tags ?? [],
      estimate_minutes: base.estimate_minutes ?? null, planned_date: args.p_for_date,
      order: sameDay.length ? Math.max(...sameDay) + 1 : 1,
    })
    const instance = tableDefaults('habit_instances', {
      id: args.p_instance_id, habit_template_id: args.p_template_id, task_id: args.p_task_id,
      for_date: args.p_for_date, period_start: args.p_period_start,
    })
    const event = tableDefaults('task_events', {
      id: args.p_event_id, task_id: args.p_task_id, type: 'created', from_date: null, to_date: args.p_for_date,
    })
    d.tasks.push(task); d.habit_instances.push(instance); d.task_events.push(event)
    persist()
    return Promise.resolve({ data: structuredClone({ task, instance, event }), error: null })
  }
  if (name === 'remove_habit_template_for_task') {
    const template = d.habit_templates.find(t => t.task_id === args.p_task_id)
    if (!template) return Promise.resolve({ data: { deleted_task_ids: [] }, error: null })
    const ids = new Set(d.habit_instances
      .filter(i => i.habit_template_id === template.id && String(i.for_date) >= args.p_from_date)
      .map(i => i.task_id))
    const removed: string[] = []
    for (const t of d.tasks) {
      if (ids.has(t.id) && !t.deleted_at) {
        t.deleted_at = nowIso()
        removed.push(String(t.id))
        d.task_events.push(tableDefaults('task_events', { id: randomId(), task_id: t.id, type: 'deleted', from_date: t.date, to_date: null }))
      }
    }
    d.habit_templates = d.habit_templates.filter(t => t.id !== template.id)
    d.habit_instances = d.habit_instances.filter(i => i.habit_template_id !== template.id)
    persist()
    return Promise.resolve({ data: { deleted_task_ids: removed }, error: null })
  }
  return Promise.resolve({ data: null, error: { message: `Unknown rpc ${name}` } })
}

const session = {
  access_token: 'demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 3600,
  user: { id: DEMO_USER_ID, email: DEMO_EMAIL, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: nowIso() },
} as unknown as Session

/** "Sign out" in the demo wipes this visitor's data and starts fresh. */
export function resetDemo() {
  try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
  db = null
  window.location.reload()
}

export const demoClient = {
  from: (table: string) => ({
    select: () => new Query(table, 'select'),
    insert: (payload: Row | Row[]) => new Query(table, 'insert', payload),
    update: (payload: Row) => new Query(table, 'update', payload),
  }),
  rpc,
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => { resetDemo(); return { error: null } },
  },
} as unknown as SupabaseClient
