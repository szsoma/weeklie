import { addDays } from 'date-fns'
import { formatDate, getWeekStart, parseDateKey } from '../dates.ts'
import { AT_DAY_WORDS, findDueTimeTokens } from './due-time-token.ts'
import { parseEstimate } from './estimate.ts'
import { REPEAT_AT_END, repeatWeekdays } from './repeat-words.ts'
import { TAG, parseTagList } from './tags.ts'

// "gym fri 7am" → "gym", Friday, 07:00.
//
// Plain words count only at the very start or end of the text, so "buy sat nav"
// keeps its "sat". "@12:00" times and "@fri" days work anywhere (see
// due-time-token.ts), and so do lengths: "=0.5h". A lone "!" marks the task important, and " // " starts
// its note: "call Anna fri ! // ask about the invoice".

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
  /** Minutes from "=0.5h", or null. */
  estimate: number | null
  /** A lone "!" in the text. */
  important: boolean
  /** The text after " // ", or null. */
  note: string | null
  /** "#acme" words, lower case without "#", each once. */
  tags: string[]
  /** The "every …" words at the end, read into a rule with readRepeat once the day is known. */
  repeat: string | null
  /** Ranges of the input that were read as a day, a time, a length, a "!" or the note, in order. */
  matches: CaptureMatch[]
}

const WEEKDAYS = [
  'monday|mon', 'tuesday|tues|tue', 'wednesday|wed', 'thursday|thurs|thur|thu',
  'friday|fri', 'saturday|sat', 'sunday|sun',
]
const WEEKDAY = WEEKDAYS.join('|')
const DAY = `(?:on\\s+)?(?:today|tomorrow|tmrw|tmr|(?:this\\s+|next\\s+)?(?:${WEEKDAY}))|next\\s+week|backlog|later|someday`
const TIME = '(?:at\\s+)?\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)|(?:at\\s+)?\\d{1,2}:\\d{2}|at\\s+\\d{1,2}'

const AT_DAY = new RegExp(`(^|\\s)(@(?:${AT_DAY_WORDS.join('|')}))(?=\\s|$)`, 'gi')
const LONE_BANG = /(^|\s)(!)(?=\s|$)/g
// "=1h 30m" is one length although it has a space; every other form is one word.
const LENGTH = /(^|\s)(=(?:\d+h \d{1,2}m(?:in)?|[\d.,]\S*))(?=\s|$)/gi
const NOTE_MARK = /\s(\/\/)(?=\s|$)/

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

/** The first day from today (or from the week on screen, when planning ahead) that falls on one of `weekdays`. */
function nextWeekday(weekdays: number[], { todayKey, weekStart }: CaptureContext): string {
  const today = parseDateKey(todayKey)
  const start = weekStart > getWeekStart(today) ? weekStart : today
  for (let offset = 0; offset < 7; offset += 1) {
    const day = addDays(start, offset)
    if (weekdays.includes(day.getDay())) return formatDate(day)
  }
  return todayKey
}

export function parseCapture(input: string, context: CaptureContext): CaptureParse {
  const ignored = context.ignored ?? new Set<string>()
  const keep = (text: string) => ignored.has(text.toLowerCase())
  const matches: CaptureMatch[] = []

  // The note: everything after the first " // ". Only the part before it is
  // read for days and times.
  let body = input
  let note: string | null = null
  const mark = NOTE_MARK.exec(input)
  if (mark) {
    const start = mark.index + 1
    const text = input.slice(start + 2).trim()
    if (text && !keep(input.slice(start))) {
      note = text
      matches.push({ start, end: input.length })
      body = input.slice(0, mark.index)
    }
  }

  const tokens = (pattern: RegExp) => [...body.matchAll(pattern)]
    .map((match) => {
      const start = match.index + match[1].length
      return { start, end: start + match[2].length, text: match[2] }
    })
    .filter(({ text }) => !keep(text))

  const atTimes = findDueTimeTokens(body).filter(t => !keep(body.slice(t.start, t.end)))
  const atDays = tokens(AT_DAY)
  const bangs = tokens(LONE_BANG)
  const tagWords = tokens(TAG)
  const lengths = tokens(LENGTH).filter(({ text }) => parseEstimate(text.slice(1)) !== null)
  const lastLength = lengths.at(-1)
  const estimate = lastLength ? parseEstimate(lastLength.text.slice(1)) : null
  const tags = parseTagList(tagWords.map(({ text }) => text).join(' '))
  let dueTime = atTimes.at(-1)?.time ?? null
  let date = context.fallback
  let dayFound = false
  const lastDay = atDays.at(-1)
  if (lastDay) {
    date = readDay(lastDay.text.slice(1).replace('-', ' '), context)
    dayFound = true
  }

  // Blank out the @ words and the "!", then take words off either end until nothing fits.
  const found: CaptureMatch[] = [...atTimes, ...atDays, ...bangs, ...tagWords, ...lengths].map(({ start, end }) => ({ start, end }))
  matches.push(...found)
  let rest = body
  for (const { start, end } of found) {
    rest = rest.slice(0, start) + ' '.repeat(end - start) + rest.slice(end)
  }
  let from = 0
  let to = rest.length

  const take = (pattern: RegExp, atEnd: boolean, read: (text: string) => boolean): boolean => {
    while (from < to && /\s/.test(rest[from])) from += 1
    while (to > from && /\s/.test(rest[to - 1])) to -= 1
    const word = pattern.exec(rest.slice(from, to))?.[1]
    if (!word || keep(word) || !read(word)) return false
    const start = atEnd ? to - word.length : from
    matches.push({ start, end: start + word.length })
    if (atEnd) to = start
    else from = start + word.length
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
  let repeat: string | null = null
  const repeatWords = (text: string) => {
    repeat = text.replace(/\s+/g, ' ').toLowerCase()
    return true
  }

  let more = true
  while (more) {
    more =
      // Before the day, or "every mon" would lose its "mon" to the day.
      (repeat === null && take(REPEAT_AT_END, true, repeatWords)) ||
      (!dayFound && (take(DAY_AT_END, true, day) || take(DAY_AT_START, false, day))) ||
      (dueTime === null && (take(TIME_AT_END, true, time) || take(TIME_AT_START, false, time)))
  }

  if (repeat !== null) {
    // "gym every thu" starts on the next Thursday; a repeat needs a day, so
    // one going to the backlog starts today.
    const weekdays = repeatWeekdays(repeat)
    if (!dayFound && weekdays) date = nextWeekday(weekdays, context)
    if (date === null) date = context.todayKey
  }

  matches.sort((a, b) => a.start - b.start)
  let title = input
  for (const { start, end } of [...matches].reverse()) {
    title = `${title.slice(0, start)} ${title.slice(end)}`
  }
  title = title.replace(/\s+/g, ' ').trim()

  // "fri 3pm" on its own is a title, not a task without a name.
  if (!title) {
    return {
      title: input.replace(/\s+/g, ' ').trim(),
      date: context.fallback,
      dueTime: null,
      estimate: null,
      important: false,
      note: null,
      tags: [],
      repeat: null,
      matches: [],
    }
  }
  return { title, date, dueTime, estimate, important: bangs.length > 0, note, tags, repeat, matches }
}
