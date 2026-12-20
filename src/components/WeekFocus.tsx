import { useRef, useState } from 'react'
import { formatDate, getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { getWeekFocus } from '../lib/week-focus'
import { useStore } from '../store'

const MAX_LENGTH = 120

/** The week's focus under its title: one line, edited in place. */
export default function WeekFocus({ weekStart, focus }: { weekStart: Date; focus: string | null }) {
  const saveIntention = useStore((s) => s.saveIntention)
  const showToast = useStore((s) => s.showToast)
  const todayKey = useToday()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  // Enter and Esc finish the edit; the blur that follows must not save again.
  const finished = useRef(false)

  const isPast = formatDate(weekStart) < formatDate(getWeekStart(parseDateKey(todayKey)))
  if (!editing && !focus && isPast) return null

  const start = () => {
    finished.current = false
    setDraft(focus ?? '')
    setEditing(true)
  }

  const save = async () => {
    if (finished.current) return
    finished.current = true
    if (draft.trim() === (focus ?? '')) {
      setEditing(false)
      return
    }
    setEditing(false)
    // Reads the latest rows: the week may have changed while typing.
    const before = getWeekFocus(useStore.getState().reviews, weekStart)
    if (!await saveIntention(weekStart, draft)) {
      showToast("Couldn't save the focus. Try again.")
      finished.current = false
      setEditing(true)
      return
    }
    if (before !== null && draft.trim() === '') showToast('Focus removed')
  }

  if (editing) {
    return (
      <input
        autoFocus
        name="week-focus"
        value={draft}
        maxLength={MAX_LENGTH}
        autoComplete="off"
        enterKeyHint="done"
        aria-label="The week's focus"
        placeholder="What matters most this week?"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => { void save() }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void save()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            finished.current = true
            setEditing(false)
          }
        }}
        className="-mx-1.5 h-8 w-full max-w-[36rem] rounded-lg bg-ink/[0.06] px-1.5 text-[14px] font-medium text-ink outline-none placeholder:text-faint focus:outline-2 focus:outline-accent"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={start}
      title={focus ?? undefined}
      aria-label={focus ? `Focus: ${focus}. Change the focus` : 'Add a focus for this week'}
      className="-mx-1.5 flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-left text-[14px] font-medium transition-colors hover:bg-ink/[0.06]"
    >
      {focus ? (
        <>
          <span className="flex-none text-faint">Focus</span>
          <span className="truncate text-ink">{focus}</span>
        </>
      ) : (
        <span className="text-faint">Add a focus</span>
      )}
    </button>
  )
}
