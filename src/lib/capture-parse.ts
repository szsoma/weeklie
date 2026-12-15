import { addDays } from 'date-fns'
import { formatDate, getWeekStart, parseDateKey } from '../dates.ts'
import { findDueTimeTokens } from './due-time-token.ts'

// "gym fri 7am" → "gym", Friday, 07:00.
//
// Plain words count only at the very start or end of the text, so "buy sat nav"
// keeps its "sat". "@12:00"-style times work anywhere (see due-time-token.ts).

export type CaptureContext = {
  todayKey: string
  /** Monday of the week on screen. */
  weekStart: Date
  /** Day used when the text names none; null is the backlog. */
  fallback: string | null
  /** Matched words (lower case) the user asked to keep as plain text. */
  ignored?: ReadonlySet<string>
}

export type CaptureMatch = { start: number; end: number }

export type CaptureParse = {
  title: string
  date: string | null
  dueTime: string | null
  /** Ranges of the input that were read as a day or a time, in order. */
  matches: CaptureMatch[]
}

const WEEKDAYS = [
  'monday|mon', 'tuesday|tues|tue', 'wednesday|wed', 'thursday|thurs|thur|thu',
  'friday|fri', 'saturday|sat', 'sunday|sun',
]
const WEEKDAY = WEEKDAYS.join('|')
const DAY = `(?:on\\s+)?(?:today|tomorrow|tmrw|tmr|(?:this\\s+|next\\s+)?(?:${WEEKDAY}))|next\\s+week|backlog|later|someday`
const TIME = '(?:at\\s+)?\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)|(?:at\\s+)?\\d{1,2}:\\d{2}|at\\s+\\d{1,2}'

const DAY_AT_END = new RegExp(`(?:^|\\s)(${DAY})$`, 'i')
const DAY_AT_START = new RegExp(`^(${DAY})(?=\\s|$)`, 'i')
const TIME_AT_END = new RegExp(`(?:^|\\s)(${TIME})$`, 'i')
const TIME_AT_START = new RegExp(`^(${TIME})(?=\\s|$)`, 'i')

function readDay(text: string, { todayKey, weekStart }: CaptureContext): string | null {
  const word = text.toLowerCase().replace(/\s+/g, ' ').replace(/^on /, '')
  if (word === 'backlog' || word === 'later' || word === 'someday') return null

  const today = parseDateKey(todayKey)
  const thisWeek = getWeekStart(today)
  if (word === 'today') return todayKey
  if (word === 'tomorrow' || word === 'tmrw' || word === 'tmr') return formatDate(addDays(today, 1))
  if (word === 'next week') return formatDate(addDays(thisWeek, 7))

  const name = word.replace(/^(?:this|next) /, '')
  const index = WEEKDAYS.findIndex(names => names.split('|').includes(name))
  if (word.startsWith('next ')) return formatDate(addDays(thisWeek, 7 + index))
  // Planning a future week: "fri" means the Friday on screen.
  if (weekStart > thisWeek) return formatDate(addDays(weekStart, index))
  const todayIndex = (today.getDay() + 6) % 7
  return formatDate(addDays(today, (index - todayIndex + 7) % 7))
}

function readTime(text: string): string | null {
  const match = /(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/i.exec(text)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2] ?? 0)
  if (minute > 59) return null
  if (match[3]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0)
  } else if (hour > 23) {
    return null
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function parseCapture(input: string, context: CaptureContext): CaptureParse {
  const ignored = context.ignored ?? new Set<string>()
  const keep = (text: string) => ignored.has(text.toLowerCase())

  const atTokens = findDueTimeTokens(input).filter(t => !keep(input.slice(t.start, t.end)))
  const matches: CaptureMatch[] = atTokens.map(({ start, end }) => ({ start, end }))
  let dueTime = atTokens.at(-1)?.time ?? null
  let date = context.fallback
  let dayFound = false

  // Blank out the @ times, then take words off either end until nothing fits.
  let rest = input
  for (const { start, end } of matches) {
    rest = rest.slice(0, start) + ' '.repeat(end - start) + rest.slice(end)
  }
  let from = 0
  let to = rest.length

  const take = (pattern: RegExp, atEnd: boolean, read: (text: string) => boolean): boolean => {
    while (from < to && /\s/.test(rest[from])) from += 1
    while (to > from && /\s/.test(rest[to - 1])) to -= 1
    const found = pattern.exec(rest.slice(from, to))?.[1]
    if (!found || keep(found) || !read(found)) return false
    const start = atEnd ? to - found.length : from
    matches.push({ start, end: start + found.length })
    if (atEnd) to = start
    else from = start + found.length
    return true
  }
  const day = (text: string) => {
    date = readDay(text, context)
    dayFound = true
    return true
  }
  const time = (text: string) => {
    dueTime = readTime(text)
    return dueTime !== null
  }

  let found = true
  while (found) {
    found =
      (!dayFound && (take(DAY_AT_END, true, day) || take(DAY_AT_START, false, day))) ||
      (dueTime === null && (take(TIME_AT_END, true, time) || take(TIME_AT_START, false, time)))
  }

  matches.sort((a, b) => a.start - b.start)
  let title = input
  for (const { start, end } of [...matches].reverse()) {
    title = `${title.slice(0, start)} ${title.slice(end)}`
  }
  title = title.replace(/\s+/g, ' ').trim()

  // "fri 3pm" on its own is a title, not a task without a name.
  if (!title) {
    return { title: input.replace(/\s+/g, ' ').trim(), date: context.fallback, dueTime: null, matches: [] }
  }
  return { title, date, dueTime, matches }
}
