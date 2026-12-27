import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { getWeekStart, isDateInWeek, parseDateKey } from '../dates'
import { useTaskSeries } from '../hooks/useTaskSeries'
import { useToday } from '../hooks/useToday'
import { isAppleDevice, sendTaskToAppleReminders } from '../lib/apple-reminders'
import { dayLabel } from '../lib/day-label'
import { formatEstimate, parseEstimate } from '../lib/estimate'
import { IMPORTANT_COLOR, isImportant } from '../lib/important'
import { formatTags, parseTagList, taskTags } from '../lib/tags'
import { createEditGate, resolveTitleCommit } from '../lib/inline-edit'
import { getEndOrderForDate } from '../lib/reorder'
import { remindersNeedHomeScreen } from '../lib/install'
import { requestReminderPermission } from '../lib/reminders'
import { useStore } from '../store'
import type { Task } from '../types'
import DayPicker from './DayPicker'
import HabitRepeatPopover from './HabitRepeatPopover'
import PickerInput from './PickerInput'

const TIME_CHOICES = [
  { time: null, label: 'None' },
  { time: '09:00', label: '9:00' },
  { time: '12:00', label: '12:00' },
  { time: '17:00', label: '17:00' },
]
const LENGTH_CHOICES = [null, 15, 30, 60, 120]
const TITLE_MAX_LENGTH = 500
const NOTE_MAX_LENGTH = 2000

/** The task's title as an editable field. Enter saves, Escape restores. */
export function TitleField({ task, className = '' }: { task: Task; className?: string }) {
  const updateTask = useStore((s) => s.updateTask)
  const deleteTask = useStore((s) => s.deleteTask)
  const [draft, setDraft] = useState(task.title)
  const [gate] = useState(createEditGate)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    // On touch screens, focusing would cover the details with the keyboard.
    if (!window.matchMedia('(pointer: fine)').matches) return
    ref.current?.focus()
    ref.current?.setSelectionRange(task.title.length, task.title.length)
    // Only when the details open, not when the title changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = () => {
    if (!gate.close()) return
    const commit = resolveTitleCommit(task.title, draft)
    if (commit.kind === 'update') void updateTask(task.id, { title: commit.title })
    if (commit.kind === 'delete') {
      if (window.confirm('Delete this task?')) void deleteTask(task.id)
      else setDraft(task.title)
    }
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      value={draft}
      maxLength={TITLE_MAX_LENGTH}
      aria-label="Task title"
      name="task-title"
      autoComplete="off"
      onFocus={() => gate.open()}
      onChange={(event) => {
        gate.open()
        setDraft(event.target.value.replace(/\n/g, ' '))
      }}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          save()
        }
        if (event.key === 'Escape') {
          gate.close()
          setDraft(task.title)
        }
      }}
      className={`field-sizing-content w-full min-w-0 resize-none bg-transparent outline-none ${className}`}
    />
  )
}

/** Any length that is not among the chips, typed as "45m" or "1h 30m". */
function LengthField({ value, onPick }: { value: number | null; onPick: (minutes: number | null) => void }) {
  const saved = value === null ? '' : formatEstimate(value)
  /** What is being typed; null when the field shows the saved length. */
  const [draft, setDraft] = useState<string | null>(null)
  const showToast = useStore((s) => s.showToast)

  const save = () => {
    if (draft === null) return
    setDraft(null)
    const text = draft.trim()
    if (text === saved) return
    const minutes = parseEstimate(text)
    if (text && minutes === null) showToast('Type a length like 45m or 1h 30m, up to 24h')
    else onPick(minutes)
  }

  return (
    <input
      value={draft ?? saved}
      placeholder="Other"
      aria-label="Another length, like 45m or 1h 30m"
      name="task-length"
      autoComplete="off"
      maxLength={20}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          save()
        } else if (event.key === 'Escape') {
          setDraft(null)
        }
      }}
      className={`chip w-24 text-center tabular-nums placeholder:text-muted ${saved && draft === null ? 'chip-solid' : ''}`}
    />
  )
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <div className="section-label">{label}</div>
      {children}
    </div>
  )
}

type Props = {
  task: Task
  /** Open inside a list, where changing the day moves the task out of view. */
  inline: boolean
}

/** Everything about a task except its title. Changes save immediately. */
export default function TaskDetails({ task, inline }: Props) {
  const updateTask = useStore((s) => s.updateTask)
  const deleteTask = useStore((s) => s.deleteTask)
  const duplicateTask = useStore((s) => s.duplicateTask)
  const moveTask = useStore((s) => s.moveTask)
  const setOpenTask = useStore((s) => s.setOpenTask)
  const showToast = useStore((s) => s.showToast)
  const openAppleRemindersSetup = useStore((s) => s.openAppleRemindersSetup)
  const weekStart = useStore((s) => s.currentWeekStart)
  const series = useTaskSeries(task.id)
  const todayKey = useToday()
  const [note, setNote] = useState(task.note ?? '')
  const [noteGate] = useState(createEditGate)
  const tags = taskTags(task)
  const [tagText, setTagText] = useState(formatTags(tags))
  const [tagGate] = useState(createEditGate)
  const tagFilter = useStore((s) => s.tagFilter)
  const setTagFilter = useStore((s) => s.setTagFilter)
  const [remindersBlocked, setRemindersBlocked] = useState(
    () => !('Notification' in window) || Notification.permission === 'denied',
  )

  const important = isImportant(task)
  const isLaterOccurrence = series !== undefined && series.task_id !== task.id
  const baseDate = task.date ? parseDateKey(task.date) : getWeekStart(new Date())
  const customTime = TIME_CHOICES.some((choice) => choice.time === task.due_time) ? '' : task.due_time ?? ''

  const estimate = task.estimate_minutes ?? null
  const pickLength = (minutes: number | null) => {
    if (minutes !== estimate) void updateTask(task.id, { estimate_minutes: minutes })
  }

  const saveNote = () => {
    if (!noteGate.close()) return
    const trimmed = note.trim()
    if (trimmed !== (task.note ?? '')) void updateTask(task.id, { note: trimmed || null })
  }

  const saveTags = () => {
    if (!tagGate.close()) return
    const next = parseTagList(tagText)
    setTagText(formatTags(next))
    if (next.join(' ') !== tags.join(' ')) void updateTask(task.id, { tags: next })
  }

  const pickDay = async (date: string | null) => {
    if (date === task.date) return
    const { date: previousDate, order: previousOrder } = task
    const staysBeside = !inline && date !== null && isDateInWeek(date, weekStart)
    if (!staysBeside) setOpenTask(null)
    const moved = await moveTask(task.id, date, getEndOrderForDate(useStore.getState().tasks, date))
    if (moved && !staysBeside) {
      showToast(`Moved to ${dayLabel(date, todayKey)}`, {
        label: 'Undo',
        run: () => { void moveTask(task.id, previousDate, previousOrder) },
      })
    }
  }

  const openInstallHelp = () => useStore.getState().setInstallHelpOpen(true)

  const pickTime = (time: string | null) => {
    void updateTask(task.id, { due_time: time })
    if (!time) return
    void requestReminderPermission().then((permission) => setRemindersBlocked(permission === 'denied'))
  }

  const sendToAppleReminders = async () => {
    // Called straight from the click so the share sheet keeps its user gesture.
    if (await sendTaskToAppleReminders(task) === 'needs-setup') openAppleRemindersSetup()
  }

  return (
    <div className="grid gap-4">
      <textarea
        rows={2}
        value={note}
        maxLength={NOTE_MAX_LENGTH}
        placeholder="Add a note"
        aria-label="Task note"
        name="task-note"
        onFocus={() => noteGate.open()}
        onChange={(event) => {
          noteGate.open()
          setNote(event.target.value)
        }}
        onBlur={saveNote}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          noteGate.close()
          setNote(task.note ?? '')
        }}
        className="field field-sizing-content min-h-16 resize-none leading-snug"
      />

      <Section label="Day">
        <DayPicker value={task.date} onPick={(date) => { void pickDay(date) }} />
      </Section>

      <Section label="Time and reminder">
        <div className="flex flex-wrap gap-1.5">
          {TIME_CHOICES.map(({ time, label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={task.due_time === time}
              onClick={() => pickTime(time)}
              className="chip tabular-nums"
            >
              {label}
            </button>
          ))}
          <PickerInput
            type="time"
            value={customTime}
            aria-label="Another time"
            onPick={(time) => pickTime(time || null)}
          />
        </div>
        {task.due_time && remindersNeedHomeScreen() ? (
          <p className="text-[13px] text-muted">
            On iPhone and iPad, reminders need Weekly on your Home Screen.{' '}
            <button type="button" onClick={openInstallHelp} className="font-semibold text-accent underline-offset-2 hover:underline">
              Show me how
            </button>
          </p>
        ) : task.due_time && remindersBlocked && (
          <p className="text-[13px] text-muted">
            Notifications are blocked. Turn them on in your browser settings to get reminders.
          </p>
        )}
        {task.due_time && task.date === null && (
          <p className="text-[13px] text-muted">The reminder starts once the task has a day.</p>
        )}
      </Section>

      <Section label="Length">
        <div className="flex flex-wrap gap-1.5">
          {LENGTH_CHOICES.map((minutes) => (
            <button
              key={minutes ?? 'none'}
              type="button"
              aria-pressed={estimate === minutes}
              onClick={() => pickLength(minutes)}
              className="chip tabular-nums"
            >
              {minutes === null ? 'None' : formatEstimate(minutes)}
            </button>
          ))}
          <LengthField value={LENGTH_CHOICES.includes(estimate) ? null : estimate} onPick={pickLength} />
        </div>
      </Section>

      <Section label="Tags">
        <input
          value={tagText}
          placeholder="#client #area"
          aria-label="Task tags"
          name="task-tags"
          autoComplete="off"
          onFocus={() => tagGate.open()}
          onChange={(event) => {
            tagGate.open()
            setTagText(event.target.value)
          }}
          onBlur={saveTags}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              saveTags()
            } else if (event.key === 'Escape') {
              tagGate.close()
              setTagText(formatTags(tags))
            }
          }}
          className="field"
        />
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
            Show only
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={tagFilter === tag}
                onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                className="chip"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </Section>

      <Section label="Repeat">
        <HabitRepeatPopover
          taskId={series?.task_id ?? task.id}
          baseDate={baseDate}
          periodStart={getWeekStart(baseDate)}
          lastOccurrence={isLaterOccurrence ? task.date : null}
        />
      </Section>

      <div className="-mx-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          aria-pressed={important}
          title="Press I on a selected task to mark it important"
          onClick={() => { void updateTask(task.id, { color: important ? null : IMPORTANT_COLOR }) }}
          className={`inline-flex h-11 items-center gap-2 rounded-xl px-2.5 text-[14px] font-medium transition-colors hover:bg-ink/[0.06] lg:h-9 ${important ? 'text-warn' : 'text-muted'}`}
        >
          <span className={`size-2.5 rounded-full ${important ? 'bg-warn' : 'ring-2 ring-faint ring-inset'}`} />
          Important
        </button>
        {isAppleDevice(navigator.userAgent) && (
          <button
            type="button"
            aria-label="Add to Apple Reminders"
            onClick={() => { void sendToAppleReminders() }}
            className="h-11 rounded-xl px-2.5 text-[14px] font-medium text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink lg:h-9"
          >
            Apple Reminders
          </button>
        )}
        <button
          type="button"
          title="Press D on a selected task to duplicate it"
          onClick={() => { void duplicateTask(task.id) }}
          className="h-11 rounded-xl px-2.5 text-[14px] font-medium text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink lg:h-9"
        >
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => {
            setOpenTask(null)
            void deleteTask(task.id)
          }}
          className="h-11 rounded-xl px-2.5 text-[14px] font-medium text-muted transition-colors hover:bg-ink/[0.06] hover:text-warn lg:h-9"
        >
          Delete
        </button>
      </div>
    </div>
  )
}
