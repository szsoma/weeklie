// Apple Reminders–style inline time: "Lunch @12:00" → title "Lunch", due 12:00.
// Accepts @H, @HH, @H:MM, @H.MM (each optionally followed by am/pm) and the
// named times below. A token must start a word ("bob@12.com" is not one) and
// end at a space or the end of the text.
export const NAMED_DUE_TIMES: Record<string, string> = {
  morning: '09:00',
  noon: '12:00',
  afternoon: '15:00',
  evening: '20:00',
}

/** Words that set the day after an @, anywhere in the text: "call @fri". */
export const AT_DAY_WORDS = [
  'today', 'tomorrow', 'tmrw', 'tmr',
  'monday', 'mon', 'tuesday', 'tues', 'tue', 'wednesday', 'wed', 'thursday', 'thurs', 'thur', 'thu',
  'friday', 'fri', 'saturday', 'sat', 'sunday', 'sun',
  'next-week', 'backlog', 'later', 'someday',
]

const NAMES = Object.keys(NAMED_DUE_TIMES).join('|')
const TOKEN = new RegExp(
  `(^|\\s)(@(?:(${NAMES})|(\\d{1,2})(?:[:.](\\d{2}))?(am|pm)?))(?=\\s|$)`,
  'gi',
)

export type DueTimeToken = { start: number; end: number; time: string }
export type DueTimeParse = { title: string; dueTime: string | null }

function toTime(
  name: string | undefined,
  hourText: string | undefined,
  minuteText: string | undefined,
  meridiem: string | undefined,
): string | null {
  if (name) return NAMED_DUE_TIMES[name.toLowerCase()] ?? null
  if (hourText === undefined) return null
  let hour = Number(hourText)
  const minute = minuteText === undefined ? 0 : Number(minuteText)
  if (minute > 59) return null
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    const pm = meridiem.toLowerCase() === 'pm'
    hour = (hour % 12) + (pm ? 12 : 0)
  } else if (hour > 23) {
    return null
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Every valid time token in the text, with the range it covers (the "@…" part). */
export function findDueTimeTokens(input: string): DueTimeToken[] {
  const tokens: DueTimeToken[] = []
  for (const match of input.matchAll(TOKEN)) {
    const [, lead, token, name, h, m, mer] = match
    const time = toTime(name, h, m, mer)
    if (!time) continue
    const start = match.index + lead.length
    tokens.push({ start, end: start + token.length, time })
  }
  return tokens
}

const PARTIAL_NUMBER = /^\d{1,2}(?:[:.]\d{0,2})?(?:a|am|p|pm)?$/i

/**
 * The "@…" the user is still typing at the end of the text, if it could
 * still become a token: "@", "@1", "@12:", "@mor". Returns its start index.
 */
export function findPendingDueTimeToken(input: string): number | null {
  const match = /(^|\s)@([^\s@]*)$/.exec(input)
  if (!match) return null
  const rest = match[2].toLowerCase()
  const possible =
    rest === '' ||
    PARTIAL_NUMBER.test(rest) ||
    Object.keys(NAMED_DUE_TIMES).some((name) => name.startsWith(rest)) ||
    AT_DAY_WORDS.some((word) => word.startsWith(rest))
  return possible ? match.index + match[1].length : null
}

/** Strips every valid token from the title; the last one sets the due time. */
export function parseDueTimeToken(input: string): DueTimeParse {
  const tokens = findDueTimeTokens(input)
  if (tokens.length === 0) return { title: input, dueTime: null }
  let stripped = input
  for (const token of [...tokens].reverse()) {
    stripped = stripped.slice(0, token.start) + stripped.slice(token.end)
  }
  const title = stripped.replace(/\s+/g, ' ').trim()
  if (!title) return { title: input, dueTime: null }
  return { title, dueTime: tokens[tokens.length - 1].time }
}
