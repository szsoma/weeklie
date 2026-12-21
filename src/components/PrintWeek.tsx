import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { formatWeekLabel, formatWeekMeta, parseDateKey } from '../dates'
import { useWeekSections } from '../hooks/useWeekSections'
import { isImportant } from '../lib/important'
import { taskTags } from '../lib/tags'
import { getWeekFocus } from '../lib/week-focus'
import type { DaySection } from '../lib/week-sections'
import { useStore } from '../store'

function DayHeading({ dateKey }: { dateKey: string }) {
  const date = parseDateKey(dateKey)
  return <th scope="col">{format(date, 'EEE')} <span>{format(date, 'd')}</span></th>
}

function DayTasks({ section }: { section: DaySection }) {
  const { openEarlier, open, done, dateKey } = section
  return [...openEarlier, ...open, ...done].map((task) => (
    <div key={task.id} className="print-week-task">
      {/* Drawn as SVG: prints the same in every browser. */}
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden>
        <circle cx="8" cy="8" r="7" strokeWidth="1.2" />
        {task.done && <path d="M4.5 8.5l2.5 2.5L11.5 5.5" strokeWidth="2" />}
      </svg>
      <div>
        <div className={task.done ? 'print-week-done' : undefined}>
          {isImportant(task) && <strong className="print-week-important">! </strong>}
          {task.title}
        </div>
        {task.date && task.date !== dateKey && <small>From {format(parseDateKey(task.date), 'EEE, MMM d')}</small>}
        {task.due_time && <small>{task.due_time}</small>}
        {task.note && <small>{task.note}</small>}
        {taskTags(task).length > 0 && <small>{taskTags(task).map((tag) => `#${tag}`).join(' ')}</small>}
      </div>
    </div>
  ))
}

/** Shrinks the text step by step until the whole week fits on the sheet. */
function fitToPage(sheet: HTMLElement) {
  const page = sheet.firstElementChild as HTMLElement
  sheet.dataset.measuring = ''
  for (let scale = 1; scale > 0.2; scale *= 0.96) {
    page.style.setProperty('--print-scale', String(scale))
    if (page.scrollHeight <= sheet.clientHeight) break
  }
  delete sheet.dataset.measuring
}

/**
 * Paper version of the visible week. Hidden on screen; the print styles in
 * index.css show it in place of the app. It lives directly under <body> so
 * those styles can hide everything else, open popovers included.
 */
export default function PrintWeek() {
  const weekStart = useStore((s) => s.currentWeekStart)
  const focus = useStore((s) => getWeekFocus(s.reviews, s.currentWeekStart))
  const sections = useWeekSections()
  const weekdays = sections.slice(0, 5)
  const [saturday, sunday] = sections.slice(5)
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onBeforePrint = () => { if (sheetRef.current) fitToPage(sheetRef.current) }
    window.addEventListener('beforeprint', onBeforePrint)
    return () => window.removeEventListener('beforeprint', onBeforePrint)
  }, [])

  return createPortal(
    <div ref={sheetRef} className="print-week">
      <div className="print-week-page">
        <div className="print-week-title">
          <strong>{formatWeekLabel(weekStart)}</strong>
          {focus && <span>Focus: {focus}</span>}
          <span>{formatWeekMeta(weekStart)}</span>
        </div>
        <table>
          <thead>
            <tr>
              {[...weekdays, saturday].map(({ dateKey }) => <DayHeading key={dateKey} dateKey={dateKey} />)}
            </tr>
          </thead>
          {/* As on the board, Sunday sits under Saturday; weekdays span both. */}
          <tbody>
            <tr>
              {weekdays.map((section) => (
                <td key={section.dateKey} rowSpan={3}><DayTasks section={section} /></td>
              ))}
              <td><div className="print-week-weekend"><DayTasks section={saturday} /></div></td>
            </tr>
            <tr><DayHeading dateKey={sunday.dateKey} /></tr>
            <tr>
              <td><div className="print-week-weekend"><DayTasks section={sunday} /></div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>,
    document.body,
  )
}

/** What Cmd+P prints in the demo: browsers don't let a page block printing. */
export function PrintSignIn() {
  return createPortal(
    <div className="print-week">Sign in to Weekly to print your week.</div>,
    document.body,
  )
}
