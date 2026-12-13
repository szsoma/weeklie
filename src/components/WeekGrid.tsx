import { useRef, useEffect } from "react";
import { useStore } from "../store";
import { getWeekDays, isToday } from "../dates";
import { useIsDesktop } from "../hooks/useIsDesktop";
import DayColumn from "./DayColumn";
import BacklogPanel from "./BacklogPanel";

export default function WeekGrid() {
  const currentWeekStart = useStore((s) => s.currentWeekStart);
  const todayFocusActive = useStore((s) => s.todayFocusActive);
  const isDesktop = useIsDesktop();
  const days = getWeekDays(currentWeekStart);
  const visibleDays = todayFocusActive
    ? days.filter((day) => isToday(day))
    : days;
  const todayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDesktop && todayRef.current) {
      todayRef.current.scrollIntoView({ behavior: "smooth" });
    }
    // Only on first render: later week changes shouldn't yank the scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only one layout is mounted at a time. Rendering both and hiding one with
  // CSS mounted every task twice, which broke keyboard navigation and let the
  // hidden copy's settings popover overwrite newer edits.
  if (!isDesktop) {
    return (
      // Mobile: single scrolling column of stacked days, then backlog
      <div className="weekgrid flex-1 min-h-0 overflow-y-auto divide-y divide-rule pb-24">
        {visibleDays.map((day) => (
          <div
            key={day.toISOString()}
            ref={isToday(day) ? todayRef : undefined}
          >
            <DayColumn date={day} collapsible />
          </div>
        ))}
        <BacklogPanel />
      </div>
    );
  }

  if (todayFocusActive && visibleDays[0]) {
    return (
      <div className="mx-6 grid flex-1 min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-px bg-rule">
        <DayColumn date={visibleDays[0]} />
        <BacklogPanel />
      </div>
    );
  }

  const weekdays = days.slice(0, 5); // Mon-Fri
  const saturday = days[5];
  const sunday = days[6];

  /*
    Desktop: a 6-column × 2-row grid.
    Row 1: Mon Tue Wed Thu Fri | Sat
    Row 2: Backlog (spans 5 cols) | Sun
    Sat sits directly above Sun — each weekend day gets a full row of height.
    gap-px + bg-rule draws hairline dividers between every cell.
  */
  return (
    <div className="mx-6 grid flex-1 min-h-0 grid-cols-6 grid-rows-2 gap-px bg-rule">
      {weekdays.map((day) => (
        <div key={day.toISOString()} className="min-w-0">
          <DayColumn date={day} />
        </div>
      ))}
      <div key={saturday.toISOString()} className="min-w-0">
        <DayColumn date={saturday} />
      </div>

      <div className="col-start-1 col-end-6 row-start-2 min-w-0">
        <BacklogPanel />
      </div>
      <div
        key={sunday.toISOString()}
        className="col-start-6 row-start-2 min-w-0"
      >
        <DayColumn date={sunday} />
      </div>
    </div>
  );
}
