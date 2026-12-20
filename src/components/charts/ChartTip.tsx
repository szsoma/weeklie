import { useRef, useState, type ReactNode } from 'react'

type Tip = { x: number; y: number; value: string; label: string }

/**
 * One hover and focus readout per chart. Marks call `bind(value, label)`;
 * the value leads, the label follows. Every value is also in the chart's
 * text equivalent, so the readout never gates anything.
 */
export function useChartTip() {
  const frame = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const show = (target: Element, value: string, label: string) => {
    const box = frame.current?.getBoundingClientRect()
    if (!box) return
    const mark = target.getBoundingClientRect()
    setTip({ x: mark.left + mark.width / 2 - box.left, y: mark.top - box.top, value, label })
  }
  const hide = () => setTip(null)

  const bind = (value: string, label: string) => ({
    onPointerEnter: (event: React.PointerEvent) => show(event.currentTarget, value, label),
    onPointerLeave: hide,
    onFocus: (event: React.FocusEvent) => show(event.currentTarget, value, label),
    onBlur: hide,
  })

  const readout: ReactNode = tip && (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-bg shadow-lg"
      style={{ left: tip.x, top: tip.y - 6 }}
    >
      <span className="block text-[13px] font-semibold tabular-nums">{tip.value}</span>
      <span className="block text-[12px] text-toast-muted">{tip.label}</span>
    </div>
  )

  return { frame, bind, readout }
}
