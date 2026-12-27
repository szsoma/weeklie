import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDate, getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { goToLogin } from '../lib/app-mode'
import { parseCapture } from '../lib/capture-parse'
import { dayLabel } from '../lib/day-label'
import { demoLimitMessage } from '../lib/demo-limits'
import { findPendingDueTimeToken } from '../lib/due-time-token'
import { formatEstimate } from '../lib/estimate'
import { remindersNeedHomeScreen, takeInstallHint } from '../lib/install'
import { IMPORTANT_COLOR } from '../lib/important'
import { formatRecurrenceShort } from '../lib/habits'
import { readPastedLines } from '../lib/paste-lines'
import { readRepeat } from '../lib/repeat-words'
import { formatTags } from '../lib/tags'
import { requestReminderPermission } from '../lib/reminders'
import { runSlashCommand } from '../lib/run-slash-command'
import { SLASH_MENU_ID, matchSlash, readSlash, slashOptionId } from '../lib/slash-commands'
import { playChime } from '../lib/sound'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'
import DayPicker from './DayPicker'
import HighlightInput from './HighlightInput'
import SlashMenu from './SlashMenu'
import { CalendarIcon, CloseIcon, NoteIcon, PlusIcon, RepeatIcon } from './icons'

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
  const upsertHabitTemplate = useStore((s) => s.upsertHabitTemplate)
  const todayKey = useToday()

  const [text, setText] = useState('')
  const [ignored, setIgnored] = useState(NOTHING_IGNORED)
  /** Day chosen from the list. It beats any day in the text. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const thisWeekShown = formatDate(weekStart) === formatDate(getWeekStart(parseDateKey(todayKey)))
  const usualDay = thisWeekShown && !(board && backlogOpen) ? todayKey : null
  const fallback = captureDay === undefined ? usualDay : captureDay
  const parsed = useMemo(
    () => parseCapture(text, { todayKey, weekStart, fallback, ignored }),
    [text, todayKey, weekStart, fallback, ignored],
  )
  const chosen = picked === undefined ? parsed.date : picked
  // A repeat needs a day; one sent to the backlog starts today.
  const date = chosen === null && parsed.repeat ? todayKey : chosen
  // "/" at the start makes the bar a command list instead.
  const slash = readSlash(text)
  const slashMatches = useMemo(() => matchSlash(text), [text])
  const active = Math.min(activeIndex, Math.max(slashMatches.length - 1, 0))
  const adding = !slash && (text.trim() !== '' || captureDay !== undefined || picked !== undefined)

  // Words in progress ("@1", "@fr") are marked too, as a hint that they count.
  const pending = findPendingDueTimeToken(text)
  const ranges = slash ? [{ start: 0, end: text.length }] : pending === null || parsed.matches.some((match) => match.start <= pending && pending < match.end)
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
    setActiveIndex(0)
    setIgnored(NOTHING_IGNORED)
    setPicked(undefined)
    setPickerOpen(false)
    setCaptureDay(undefined)
  }

  const runCommand = (index: number) => {
    const match = slashMatches[index]
    if (!match) return
    if (match.command.takesText && !match.text) {
      setText(`/${match.command.name} `)
      inputRef.current?.focus()
      return
    }
    reset()
    void runSlashCommand(match.command.id, match.text, { board })
  }

  /** Sets the repeat typed after a task. The rule, or null if it could not be saved. */
  const saveRepeat = async (taskId: string, words: string, day: string) => {
    const rule = readRepeat(words, parseDateKey(day))
    if (!rule) return null
    try {
      await upsertHabitTemplate(taskId, rule)
      return rule
    } catch (error) {
      console.error('saveRepeat failed', error)
      return null
    }
  }

  /** One task per pasted line, each read like typed text. */
  const addPastedList = async (lines: string[], skipped: number) => {
    const added: string[] = []
    let refusal: string | null = null
    let failed = false
    let repeatsFailed = 0
    reset()
    for (const line of lines) {
      const read = parseCapture(line, { todayKey, weekStart, fallback })
      const pickedDay = picked === undefined ? read.date : picked
      const day = pickedDay === null && read.repeat ? todayKey : pickedDay
      refusal = isDemoMode ? demoLimitMessage(useStore.getState().tasks, day) : null
      if (refusal) break
      const task = await addTask(read.title, day, {
        due_time: read.dueTime,
        estimate_minutes: read.estimate,
        color: read.important ? IMPORTANT_COLOR : null,
        note: read.note,
        tags: read.tags,
        silent: true,
      })
      if (!task) {
        failed = true
        break
      }
      added.push(task.id)
      if (read.dueTime) void requestReminderPermission()
      if (read.repeat && day && !await saveRepeat(task.id, read.repeat, day)) repeatsFailed += 1
    }

    if (added.length === 0) {
      if (refusal) showToast(refusal, { label: 'Sign in', run: goToLogin })
      else showToast("Couldn't add the tasks. Try again.")
      return
    }
    playChime('add')
    const total = lines.length + skipped
    let message = added.length === total ? `Added ${total} tasks`
      : skipped > 0 && added.length === lines.length ? `Added the first ${added.length} tasks`
        : `Added ${added.length} of ${total} tasks`
    if (refusal) message += `. ${refusal}`
    else if (failed) message += ". Couldn't add the rest."
    if (repeatsFailed > 0) message += ". Some repeats couldn't be set."
    showToast(message, {
      label: 'Undo',
      run: () => { for (const id of added) void deleteTask(id, { silent: true }) },
    })
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (slash) {
      runCommand(active)
      return
    }
    const { title, dueTime, estimate, important, note, tags, repeat } = parsed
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
    const task = await addTask(title, date, {
      due_time: dueTime, estimate_minutes: estimate, color: important ? IMPORTANT_COLOR : null, note, tags,
    })
    if (task) {
      const rule = repeat && date ? await saveRepeat(task.id, repeat, date) : null
      if (repeat && !rule) {
        showToast("Added, but couldn't set the repeat. Set it in the task's details.")
        return
      }
      const extras = [
        estimate && formatEstimate(estimate),
        important && 'important',
        note && 'with a note',
        tags.length > 0 && formatTags(tags),
        rule && `repeats ${formatRecurrenceShort(rule).toLowerCase()}`,
      ].filter(Boolean).join(', ')
      if (dueTime && remindersNeedHomeScreen() && takeInstallHint()) {
        showToast('Reminders on iPhone need Weekly on your Home Screen', {
          label: 'How',
          run: () => useStore.getState().setInstallHelpOpen(true),
        })
        return
      }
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
      {slash && (
        <SlashMenu query={slash.raw} matches={slashMatches} activeIndex={active} onPick={runCommand} />
      )}
      {pickerOpen && !slash && (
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
          placeholder={board ? 'Add a task like “call Anna fri 3pm”, or / for commands' : 'Try “gym fri 7am”'}
          role="combobox"
          aria-expanded={slash !== null}
          aria-controls={slash ? SLASH_MENU_ID : undefined}
          aria-autocomplete="list"
          aria-activedescendant={slash && slashMatches.length > 0 ? slashOptionId(active) : undefined}
          onPaste={(event) => {
            // Pasting into text already typed stays the browser's own paste.
            if (text.trim() !== '') return
            const list = readPastedLines(event.clipboardData.getData('text'))
            if (!list) return
            event.preventDefault()
            void addPastedList(list.lines, list.skipped)
          }}
          onChange={(event) => {
            setText(event.target.value)
            setActiveIndex(0)
            if (event.target.value.trim() === '') setIgnored(NOTHING_IGNORED)
          }}
          onKeyDown={(event) => {
            if (slash && (event.key === 'ArrowDown' || event.key === 'ArrowUp') && slashMatches.length > 0) {
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              setActiveIndex((active + step + slashMatches.length) % slashMatches.length)
              return
            }
            if (slash && event.key === 'Tab' && !event.shiftKey && slashMatches[active]) {
              event.preventDefault()
              const { command } = slashMatches[active]
              setText(`/${command.name}${command.takesText ? ' ' : ''}`)
              return
            }
            if (slash && event.key === 'Escape') {
              event.stopPropagation()
              reset()
              return
            }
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
        {!slash && <div
          className={`flex h-11 flex-none items-center rounded-xl lg:h-10 text-[14px] font-semibold ${
            adding ? 'bg-accent-soft text-accent' : 'bg-ink/[0.06] text-muted'
          }`}
        >
          <button
            type="button"
            aria-expanded={pickerOpen}
            aria-label={`Goes to ${dayLabel(date, todayKey)}${parsed.dueTime ? ` at ${parsed.dueTime}` : ''}${
              parsed.estimate ? `, takes ${formatEstimate(parsed.estimate)}` : ''}${
              parsed.important ? ', important' : ''}${parsed.note ? ', with a note' : ''}${
              parsed.tags.length ? `, tagged ${formatTags(parsed.tags)}` : ''}${parsed.repeat ? `, ${parsed.repeat}` : ''}. Change day`}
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
            {parsed.estimate && (
              // Beside a time it would leave no room for the text on a phone.
              <span className={parsed.dueTime ? 'hidden lg:inline' : ''}>· {formatEstimate(parsed.estimate)}</span>
            )}
            {parsed.repeat && <RepeatIcon className="size-3.5" />}
            {parsed.note && <NoteIcon className="size-3.5" />}
            {parsed.tags.length > 0 && (
              <span className="max-w-24 truncate font-medium">
                #{parsed.tags[0]}{parsed.tags.length > 1 && ` +${parsed.tags.length - 1}`}
              </span>
            )}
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
        </div>}
      </div>
    </form>
  )
}
