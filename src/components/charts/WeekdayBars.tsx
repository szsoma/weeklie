import { useChartTip } from './ChartTip'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PLOT_HEIGHT = 72

/** Done tasks per weekday, value on each cap. */
export default function WeekdayBars({ counts }: { counts: number[] }) {
  const { frame, bind, readout } = useChartTip()
  const max = Math.max(1, ...counts)

  return (
    <figure className="m-0">
      <div ref={frame} className="relative" aria-hidden="true">
        <div className="flex items-end border-b border-rule-strong" style={{ height: PLOT_HEIGHT + 18 }}>
          {counts.map((count, i) => (
            <div key={DAYS[i]} className="flex h-full flex-1 flex-col items-center justify-end" {...bind(`${count} done`, DAYS[i])}>
              <span className="mb-1 text-[11px] font-medium text-muted tabular-nums">{count}</span>
              <span
                className="w-[min(24px,55%)] rounded-t-[4px] bg-accent transition hover:brightness-110"
                style={{ height: count === 0 ? 0 : Math.max((count / max) * PLOT_HEIGHT, 3) }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex text-[11px] text-faint">
          {DAYS.map((day) => <span key={day} className="flex-1 text-center">{day.slice(0, 3)}</span>)}
        </div>
        {readout}
      </div>
      <table className="sr-only">
        <caption>Tasks done per weekday</caption>
        <tbody>
          {counts.map((count, i) => <tr key={DAYS[i]}><th scope="row">{DAYS[i]}</th><td>{count}</td></tr>)}
        </tbody>
      </table>
    </figure>
  )
}
