import { useLayoutEffect, useRef } from 'react'
import { format } from 'date-fns'
import { parseDateKey } from '../../dates'
import type { YearDay } from '../../lib/stats'
import { useChartTip } from './ChartTip'

// One hue, more is darker: steps of the accent mixed into the surface.
const LEVEL_CLASS = [
  'bg-rule',
  'bg-[color-mix(in_oklab,var(--accent)_30%,var(--surface))]',
  'bg-[color-mix(in_oklab,var(--accent)_55%,var(--surface))]',
  'bg-[color-mix(in_oklab,var(--accent)_80%,var(--surface))]',
  'bg-accent',
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A column per week, Monday at the top. Scrolls sideways on a phone. */
export default function YearGrid({ weeks, todayKey }: { weeks: YearDay[][]; todayKey: string }) {
  const { frame, bind, readout } = useChartTip()
  const scroller = useRef<HTMLDivElement>(null)
  const today = useRef<HTMLSpanElement>(null)
  // On a narrow screen the grid scrolls; start with today at the right edge.
  useLayoutEffect(() => {
    const el = scroller.current
    const cell = today.current
    if (el && cell) el.scrollLeft = cell.offsetLeft - el.offsetLeft + cell.offsetWidth + 8 - el.clientWidth
  }, [])
  const monthStarts = weeks.map((week) => week.find((day) => day.inYear && day.date.endsWith('-01')))

  const byMonth = MONTHS.map((_, month) => weeks.flat()
    .filter((day) => day.inYear && Number(day.date.slice(5, 7)) === month + 1)
    .reduce((sum, day) => sum + day.count, 0))

  return (
    <figure className="m-0">
      <div ref={frame} className="relative" aria-hidden="true">
        <div ref={scroller} className="-mx-1 overflow-x-auto px-1 pb-1 pt-1">
          <div className="inline-grid grid-flow-col gap-[2px]" style={{ gridTemplateRows: 'auto repeat(7, 8px)' }}>
            {weeks.map((week, column) => (
              <div key={week[0].date} className="contents">
                <span className="h-4 w-0 overflow-visible whitespace-nowrap text-[10px] leading-none text-faint">
                  {monthStarts[column] ? format(parseDateKey(monthStarts[column]!.date), 'MMM') : ''}
                </span>
                {week.map((day) => (
                  day.inYear && day.date <= todayKey ? (
                    <span
                      key={day.date}
                      ref={day.date === todayKey ? today : undefined}
                      className={`size-[8px] rounded-[2px] ${LEVEL_CLASS[day.level]} hover:outline-1 hover:outline-ink`}
                      {...bind(day.count === 1 ? '1 done' : `${day.count} done`, format(parseDateKey(day.date), 'EEE, MMM d'))}
                    />
                  ) : (
                    <span key={day.date} className="size-[8px]" />
                  )
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-faint">
          Less
          {LEVEL_CLASS.map((level) => <span key={level} className={`size-[10px] rounded-[2px] ${level}`} />)}
          More
        </div>
        {readout}
      </div>
      <table className="sr-only">
        <caption>Tasks done per month this year</caption>
        <tbody>
          {MONTHS.map((month, i) => <tr key={month}><th scope="row">{month}</th><td>{byMonth[i]}</td></tr>)}
        </tbody>
      </table>
    </figure>
  )
}
