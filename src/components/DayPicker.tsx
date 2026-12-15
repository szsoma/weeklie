import { addDays, format } from 'date-fns'
import { formatDate, getWeekDays, getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { useStore } from '../store'

type Props = {
  value: string | null
  onPick: (date: string | null) => void
}

/** The days still ahead in the visible week, the backlog, and any other date. */
export default function DayPicker({ value, onPick }: Props) {
  const weekStart = useStore((s) => s.currentWeekStart)
  const todayKey = useToday()
  const today = parseDateKey(todayKey)
  const thisWeek = getWeekStart(today)
  const tomorrowKey = formatDate(addDays(today, 1))

  const ahead = getWeekDays(weekStart).map(formatDate).filter((day) => day >= todayKey)
  const choices: { date: string | null; label: string }[] = (ahead.length > 0 ? ahead : [todayKey])
    .map((date) => ({
      date,
      label: date === todayKey ? 'Today'
        : date === tomorrowKey ? 'Tomorrow'
          : format(parseDateKey(date), weekStart > thisWeek ? 'EEE d' : 'EEE'),
    }))
  if (weekStart <= thisWeek) {
    choices.push({ date: formatDate(addDays(thisWeek, 7)), label: 'Next week' })
  }
  choices.push({ date: null, label: 'Backlog' })
  const otherDate = choices.some((choice) => choice.date === value) ? '' : value ?? ''

  return (
    <div className="flex flex-wrap gap-1.5">
      {choices.map(({ date, label }) => (
        <button
          key={label}
          type="button"
          aria-pressed={date === value}
          onClick={() => onPick(date)}
          className="chip"
        >
          {label}
        </button>
      ))}
      <input
        type="date"
        aria-label="Another date"
        min={todayKey}
        value={otherDate}
        // Typing a year passes through dates like 0002-12-18; wait for a real one.
        onChange={(event) => {
          if (event.target.value >= todayKey) onPick(event.target.value)
        }}
        className="chip"
      />
    </div>
  )
}
