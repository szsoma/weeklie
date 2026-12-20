import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { formatDate, formatWeekLabel, getWeekDays, getWeekId, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { getEndOrderForDate } from '../lib/reorder'
import { useStore } from '../store'
import { Button, Dialog, Field, Input, Select } from '../ui'

/** Starts a week: one thing that matters, a look at each day, and the backlog to pull from. */
export default function PlanWeek() {
  const open = useStore((s) => s.planOpen)
  return open ? <PlanWeekDialog /> : null
}

function PlanWeekDialog() {
  const weekStart = useStore((s) => s.currentWeekStart)
  const tasks = useStore((s) => s.tasks)
  const reviews = useStore((s) => s.reviews)
  const saveIntention = useStore((s) => s.saveIntention)
  const moveTask = useStore((s) => s.moveTask)
  const setPlanOpen = useStore((s) => s.setPlanOpen)
  const showToast = useStore((s) => s.showToast)
  const todayKey = useToday()

  const weekId = getWeekId(weekStart)
  const [intention, setIntention] = useState(() => reviews.find((r) => r.week_id === weekId)?.intention ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const days = useMemo(() => getWeekDays(weekStart).map((date) => {
    const dateKey = formatDate(date)
    return {
      dateKey,
      label: format(date, 'EEE'),
      longLabel: format(date, 'EEEE'),
      isPast: dateKey < todayKey,
      isToday: dateKey === todayKey,
      open: tasks.filter((t) => t.date === dateKey && !t.done).length,
    }
  }), [weekStart, tasks, todayKey])
  const plannable = days.filter((day) => !day.isPast)
  const backlog = useMemo(
    () => tasks.filter((t) => t.date === null && !t.done).sort((a, b) => a.order - b.order),
    [tasks],
  )
  const busiest = Math.max(1, ...days.map((day) => day.open))

  const close = () => setPlanOpen(false)
  const save = async () => {
    setSaving(true)
    setError(null)
    const saved = await saveIntention(weekId, intention)
    setSaving(false)
    if (!saved) {
      setError("Couldn't save. Check your connection and try again.")
      return
    }
    close()
  }

  const schedule = async (taskId: string, dateKey: string) => {
    await moveTask(taskId, dateKey, getEndOrderForDate(useStore.getState().tasks, dateKey))
    const moved = useStore.getState().tasks.find((t) => t.id === taskId)?.date === dateKey
    if (!moved) showToast("Couldn't move the task. Try again.")
  }

  return (
    <Dialog
      open
      onClose={close}
      onSubmit={() => { void save() }}
      busy={saving}
      size="md"
      title="Plan the week"
      description={formatWeekLabel(weekStart)}
      footer={<>
        <Button onClick={close} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="primary" loading={saving}>Save plan</Button>
      </>}
    >
      <Field
        label="What matters most this week?"
        hint="One line. It stays at the top of the week."
        error={error ?? undefined}
      >
        <Input
          autoFocus
          name="intention"
          maxLength={140}
          value={intention}
          onChange={(event) => setIntention(event.target.value)}
          placeholder="Finish the draft, rest on Sunday"
        />
      </Field>

      <section aria-label="Open tasks per day" className="grid gap-2">
        <h3 className="text-[14px] font-medium">How full each day is</h3>
        <ol className="grid grid-cols-7 gap-1.5">
          {days.map((day) => (
            <li
              key={day.dateKey}
              aria-label={`${day.longLabel}: ${day.open} open`}
              className={`grid justify-items-center gap-1 rounded-xl px-1 py-2 text-center ${day.isToday ? 'bg-accent-soft' : 'bg-ink/[0.04]'} ${day.isPast ? 'opacity-50' : ''}`}
            >
              <span className="text-[12px] font-semibold text-muted">{day.label}</span>
              <span className="text-[18px] leading-none font-semibold tabular-nums">{day.open}</span>
              <span className="h-1 w-full overflow-hidden rounded-full bg-rule" aria-hidden>
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(day.open / busiest) * 100}%` }} />
              </span>
            </li>
          ))}
        </ol>
      </section>

      {plannable.length > 0 && (
        <section aria-label="From the backlog" className="grid gap-2">
          <h3 className="text-[14px] font-medium">From the backlog</h3>
          {backlog.length === 0 ? (
            <p className="text-[14px] text-muted">The backlog is empty.</p>
          ) : (
            <ul className="grid max-h-64 gap-1 overflow-y-auto overscroll-contain">
              {backlog.map((task) => (
                <li key={task.id} className="flex items-center gap-2 rounded-xl py-1 pl-3 ring-1 ring-rule">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{task.title}</span>
                  <Select
                    aria-label={`Give "${task.title}" a day`}
                    value=""
                    size="sm"
                    variant="filled"
                    className="w-32"
                    onChange={(event) => { if (event.target.value) void schedule(task.id, event.target.value) }}
                  >
                    <option value="">Add to…</option>
                    {plannable.map((day) => (
                      <option key={day.dateKey} value={day.dateKey}>
                        {day.isToday ? 'Today' : `${day.longLabel} ${format(parseDateKey(day.dateKey), 'd')}`}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </Dialog>
  )
}
