import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDate, getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { goToLogin } from '../lib/app-mode'
import { parseCapture } from '../lib/capture-parse'
import { dayLabel } from '../lib/day-label'
import { demoLimitMessage } from '../lib/demo-limits'
import { findPendingDueTimeToken } from '../lib/due-time-token'
import { IMPORTANT_COLOR } from '../lib/important'
import { requestReminderPermission } from '../lib/reminders'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'
import DayPicker from './DayPicker'
import HighlightInput from './HighlightInput'
import { CalendarIcon, CloseIcon, NoteIcon, PlusIcon } from './icons'

const NOTHING_IGNORED: ReadonlySet<string> = new Set()

/** The one place to add tasks. Plain words in the text set the day and time. */
export default function CaptureBar({ board }: { board: boolean }) {
  const addTask = useStore((s) => s.addTask)
  const deleteTask = useStore((s) => s.deleteTask)
  const showToast = useStore((s) => s.showToast)
  const dismissToast = useStore((s) => s.dismissToast)
  const weekStart = useStore((s) => s.currentWeekStart)
  const backlogOpen = useStore((s) => s.backlogOpen)
  const captureDay = useStore((s) => s.captureDay)
  const setCaptureDay = useStore((s) => s.setCaptureDay)
  const setCaptureTarget = useStore((s) => s.setCaptureTarget)
  const todayKey = useToday()

  const [text, setText] = useState('')
  const [ignored, setIgnored] = useState(NOTHING_IGNORED)
  /** Day chosen from the list. It beats any day in the text. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [pickerOpen, setPickerOpen] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const thisWeekShown = formatDate(weekStart) === formatDate(getWeekStart(parseDateKey(todayKey)))
  const usualDay = thisWeekShown && !(board && backlogOpen) ? todayKey : null
  const fallback = captureDay === undefined ? usualDay : captureDay
  const parsed = useMemo(
    () => parseCapture(text, { todayKey, weekStart, fallback, ignored }),
    [text, todayKey, weekStart, fallback, ignored],
  )
  const date = picked === undefined ? parsed.date : picked
  const adding = text.trim() !== '' || captureDay !== undefined || picked !== undefined

  // Words in progress ("@1", "@fr") are marked too, as a hint that they count.
  const pending = findPendingDueTimeToken(text)
  const ranges = pending === null || parsed.matches.some((match) => match.start <= pending && pending < match.end)
    ? parsed.matches
    : [...parsed.matches, { start: pending, end: text.length }]

  useEffect(() => {
    setCaptureTarget(adding ? date : undefined)
    return () => setCaptureTarget(undefined)
  }, [adding, date, setCaptureTarget])

  useEffect(() => {
    if (!pickerOpen) return
    const onClick = (event: MouseEvent) => {
      if (!formRef.current?.contains(event.target as Node)) setPickerOpen(false)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [pickerOpen])

  const reset = () => {
    setText('')
    setIgnored(NOTHING_IGNORED)
    setPicked(undefined)
    setPickerOpen(false)
    setCaptureDay(undefined)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const { title, dueTime, important, note } = parsed
    if (!title) {
      inputRef.current?.focus()
      return
    }
    const refusal = isDemoMode ? demoLimitMessage(useStore.getState().tasks, date) : null
    if (refusal) {
      showToast(refusal, { label: 'Sign in', run: goToLogin })
      return
    }
    reset()
    if (dueTime) void requestReminderPermission()
    const task = await addTask(title, date, { due_time: dueTime, color: important ? IMPORTANT_COLOR : null, note })
    if (task) {
      const extras = [important && 'important', note && 'with a note'].filter(Boolean).join(', ')
      showToast(`Added to ${dayLabel(date, todayKey)}${dueTime ? `, ${dueTime}` : ''}${extras ? ` · ${extras}` : ''}`, {
        label: 'Undo',
        run: () => { void deleteTask(task.id, { silent: true }) },
      })
      return
    }
    // Give the text back, unless the next task is already being typed.
    setText((current) => current || text)
    showToast("Couldn't add the task. Try again.")
  }

  return (
    <form ref={formRef} onSubmit={(event) => { void submit(event) }} className="relative min-w-0 flex-1">
      {pickerOpen && (
        <div className="floating absolute right-0 bottom-[calc(100%+0.5rem)] z-30 grid w-full max-w-[430px] gap-2 rounded-2xl p-3.5">
          <div className="section-label">Add to</div>
          <DayPicker
            value={date}
            onPick={(day) => {
              setPicked(day)
              setPickerOpen(false)
              inputRef.current?.focus()
            }}
          />
        </div>
      )}
      <div className="floating flex h-14 items-center gap-1.5 rounded-[18px] pr-2 pl-2 focus-within:outline-2 focus-within:outline-accent">
        <button
          type="submit"
          aria-label="Add task"
          className="relative grid size-9 flex-none place-items-center rounded-xl text-accent transition-colors hover:bg-ink/[0.06] after:absolute after:-inset-1 after:content-['']"
        >
          <PlusIcon className="size-[22px]" />
        </button>
        <HighlightInput
          ref={inputRef}
          value={text}
          ranges={ranges}
          markClassName="text-accent"
          name="new-task"
          autoComplete="off"
          enterKeyHint="done"
          aria-label="Add a task"
          placeholder={board ? 'Add a task, like “call Anna fri 3pm”' : 'Try “gym fri 7am”'}
          onChange={(event) => {
            setText(event.target.value)
            if (event.target.value.trim() === '') setIgnored(NOTHING_IGNORED)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            if (pickerOpen) {
              event.stopPropagation()
              setPickerOpen(false)
              return
            }
            if (text === '') setCaptureDay(undefined)
            event.currentTarget.blur()
          }}
          className="h-11 w-full min-w-0 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint"
        />
        <div
          className={`flex h-11 flex-none items-center rounded-xl lg:h-10 text-[14px] font-semibold ${
            adding ? 'bg-accent-soft text-accent' : 'bg-ink/[0.06] text-muted'
          }`}
        >
          <button
            type="button"
            aria-expanded={pickerOpen}
            aria-label={`Goes to ${dayLabel(date, todayKey)}${parsed.dueTime ? ` at ${parsed.dueTime}` : ''}${
              parsed.important ? ', important' : ''}${parsed.note ? ', with a note' : ''}. Change day`}
            onClick={() => {
              // The list opens where the phone shows the last confirmation.
              if (!board) dismissToast()
              setPickerOpen(!pickerOpen)
            }}
            className="flex h-full items-center gap-1.5 px-3 whitespace-nowrap tabular-nums"
          >
            {parsed.important && <span aria-hidden className="text-warn">!</span>}
            <CalendarIcon className="size-3.5" />
            {dayLabel(date, todayKey)}
            {parsed.dueTime && ` · ${parsed.dueTime}`}
            {parsed.note && <NoteIcon className="size-3.5" />}
          </button>
          {parsed.matches.length > 0 && (
            <button
              type="button"
              aria-label="Keep the highlighted words in the title"
              title="Keep these words in the title"
              onClick={() => {
                const words = parsed.matches.map(({ start, end }) => text.slice(start, end).toLowerCase())
                setIgnored(new Set([...ignored, ...words]))
                inputRef.current?.focus()
              }}
              className="-ml-1.5 grid h-full w-9 place-items-center"
            >
              <CloseIcon className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </form>
  )
}
