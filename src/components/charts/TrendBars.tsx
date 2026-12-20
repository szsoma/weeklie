import { format } from 'date-fns'
import { parseDateKey } from '../../dates'
import { niceMax, type TrendWeek } from '../../lib/stats'
import { useChartTip } from './ChartTip'

const PLOT_HEIGHT = 112

const weekLabel = (week: TrendWeek) => `Week of ${format(parseDateKey(week.weekStart), 'MMM d')}`
const readout = (week: TrendWeek) =>
  week.source === 'none' ? 'No record' : `${week.done} of ${week.planned} done`

/** Planned as a pale column, done drawn inside it from the same baseline. */
export default function TrendBars({ weeks }: { weeks: TrendWeek[] }) {
  const { frame, bind, readout: tip } = useChartTip()
  const top = niceMax(Math.max(0, ...weeks.map((week) => Math.max(week.planned, week.done))))
  const height = (value: number) => (value / top) * PLOT_HEIGHT
  const labelled = new Set([0, Math.floor(weeks.length / 2), weeks.length - 1])

  return (
    <figure className="m-0">
      <div className="mb-3 flex gap-4 text-[12px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />Done</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent-soft ring-1 ring-inset ring-accent/25" />Planned</span>
      </div>
      <div ref={frame} className="relative flex gap-2" aria-hidden="true">
        <div className="relative w-6 shrink-0 text-right text-[11px] text-faint tabular-nums" style={{ height: PLOT_HEIGHT }}>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: 0 }}>{top}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT / 2 }}>{top / 2}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT }}>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_HEIGHT }}>
            <div className="absolute inset-x-0 top-0 h-px bg-rule" />
            <div className="absolute inset-x-0 top-1/2 h-px bg-rule" />
            <div className="absolute inset-x-0 bottom-0 h-px bg-rule-strong" />
            <div className="absolute inset-0 flex items-end">
              {weeks.map((week) => (
                <div
                  key={week.weekId}
                  tabIndex={0}
                  className="group flex h-full flex-1 items-end justify-center outline-none"
                  {...bind(readout(week), weekLabel(week))}
                >
                  {week.source === 'none' ? (
                    <span className="mb-[-1px] h-[3px] w-[min(24px,60%)] rounded-full bg-rule-strong" />
                  ) : (
                    <span
                      className="relative w-[min(24px,60%)] rounded-t-[4px] bg-accent-soft ring-1 ring-inset ring-accent/25 transition group-hover:brightness-95 group-focus-visible:outline-2 group-focus-visible:outline-accent"
                      style={{ height: Math.max(height(Math.max(week.planned, week.done)), 2) }}
                    >
                      <span
                        className="absolute inset-x-0 bottom-0 rounded-t-[4px] bg-accent"
                        style={{ height: height(week.done) }}
                      />
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex text-[11px] text-faint">
            {weeks.map((week, i) => (
              <span key={week.weekId} className="flex-1 text-center whitespace-nowrap">
                {labelled.has(i) ? format(parseDateKey(week.weekStart), 'MMM d') : ''}
              </span>
            ))}
          </div>
        </div>
        {tip}
      </div>
      <table className="sr-only">
        <caption>Tasks planned and done per week</caption>
        <thead><tr><th scope="col">Week</th><th scope="col">Done</th><th scope="col">Planned</th></tr></thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.weekId}>
              <th scope="row">{weekLabel(week)}</th>
              <td>{week.source === 'none' ? 'No record' : week.done}</td>
              <td>{week.source === 'none' ? 'No record' : week.planned}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
