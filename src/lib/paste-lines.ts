// Several lines pasted into the empty input bar become one task each.

export const MAX_PASTED_TASKS = 50

const LIST_MARK = /^(?:[-*•–]|\d{1,3}[.)])(?=\s|$)\s*/
const CHECKBOX = /^(?:\[[ xX]?\]|[☐☑✓✔])(?=\s|$)\s*/

/** The task lines in pasted text, or null when it is not a list (fewer than two lines). */
export function readPastedLines(text: string): { lines: string[]; skipped: number } | null {
  const all = text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LIST_MARK, '').replace(CHECKBOX, '').trim())
    .filter((line) => line !== '')
  if (all.length < 2) return null
  return { lines: all.slice(0, MAX_PASTED_TASKS), skipped: Math.max(all.length - MAX_PASTED_TASKS, 0) }
}
