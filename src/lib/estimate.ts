// How long a task should take, stored as whole minutes.

/** One day; also the limit in the database (see 20261227000000_task_estimate.sql). */
export const MAX_ESTIMATE_MINUTES = 24 * 60

/** 45 → "45m", 90 → "1h 30m". */
export function formatEstimate(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours > 0 && `${hours}h`, rest > 0 && `${rest}m`].filter(Boolean).join(' ')
}

const HOURS = 'h|hrs?|hours?'
const MINUTES = 'm|mins?|minutes?'
const ONLY_MINUTES = new RegExp(`^(\\d+)\\s*(?:${MINUTES})?$`)
const DECIMAL_HOURS = new RegExp(`^(\\d*[.,]?\\d+)\\s*(?:${HOURS})$`)
const HOURS_AND_MINUTES = new RegExp(`^(\\d+)\\s*(?::|(?:${HOURS})\\s*)([0-5]?\\d)\\s*(?:${MINUTES})?$`)

/** "45", "45m", "1h 30m", "1h30", "1.5h" or "1:30" → minutes. Null when it is not a length up to a day. */
export function parseEstimate(input: string): number | null {
  const text = input.trim().toLowerCase()
  let minutes: number
  let match: RegExpExecArray | null
  if ((match = ONLY_MINUTES.exec(text))) minutes = Number(match[1])
  else if ((match = DECIMAL_HOURS.exec(text))) minutes = Math.round(Number(match[1].replace(',', '.')) * 60)
  else if ((match = HOURS_AND_MINUTES.exec(text))) minutes = Number(match[1]) * 60 + Number(match[2])
  else return null
  return minutes >= 1 && minutes <= MAX_ESTIMATE_MINUTES ? minutes : null
}
