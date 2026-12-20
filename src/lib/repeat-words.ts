import { presetToRule } from './habits.ts'
import type { RecurrenceRule } from '../types.ts'

// "standup every weekday", "gym every mon wed", "rent every month".
// Only "every …" counts, so a title like "team weekly" stays as it is.

const DAY_NAMES: [pattern: string, jsDay: number][] = [
  ['sunday|sun', 0], ['monday|mon', 1], ['tuesday|tues|tue', 2], ['wednesday|wed', 3],
  ['thursday|thurs|thur|thu', 4], ['friday|fri', 5], ['saturday|sat', 6],
]
const DAY_NAME = DAY_NAMES.map(([pattern]) => pattern).join('|')
const DAY_LIST = `(?:${DAY_NAME})(?:(?:\\s*,\\s*|\\s+and\\s+|\\s+)(?:${DAY_NAME}))*`
const REPEAT = `every\\s+(?:day|weekday|weekend|week|other\\s+week|2\\s+weeks|month|year|${DAY_LIST})`

/** An "every …" phrase at the end of the text. */
export const REPEAT_AT_END = new RegExp(`(?:^|\\s)(${REPEAT})$`, 'i')
const WHOLE = new RegExp(`^${REPEAT}$`, 'i')

/** "every weekday" → a rule; null when the words are not a repeat. `baseDate` is the first copy's day. */
export function readRepeat(words: string, baseDate: Date): RecurrenceRule | null {
  const text = words.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!WHOLE.test(text)) return null
  const rest = text.slice('every '.length)
  switch (rest) {
    case 'day': return presetToRule('daily', baseDate)
    case 'weekday': return presetToRule('weekdays', baseDate)
    case 'weekend': return presetToRule('weekends', baseDate)
    case 'week': return presetToRule('weekly', baseDate)
    case 'other week':
    case '2 weeks': return presetToRule('biweekly', baseDate)
    case 'month': return presetToRule('monthly', baseDate)
    case 'year': return presetToRule('yearly', baseDate)
  }
  const days = rest.split(/\s*,\s*|\s+and\s+|\s+/).map((name) =>
    DAY_NAMES.find(([pattern]) => pattern.split('|').includes(name))?.[1])
  if (days.some((day) => day === undefined)) return null
  return { freq: 'weekly', interval: 1, byWeekdays: [...new Set(days as number[])].sort((a, b) => a - b) }
}

/**
 * The weekdays a repeat is tied to whatever its first day is (JS numbering):
 * "every weekday", "every weekend", "every mon wed". Null for repeats that
 * follow their first day, like "every week" or "every month".
 */
export function repeatWeekdays(words: string): number[] | null {
  const rest = words.trim().toLowerCase().replace(/\s+/g, ' ').slice('every '.length)
  if (['day', 'week', 'other week', '2 weeks', 'month', 'year'].includes(rest)) return null
  return readRepeat(words, new Date())?.byWeekdays ?? null
}
