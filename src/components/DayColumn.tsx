import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useStore } from "../store";
import { useShallow } from "zustand/shallow";
import { formatDate, isToday } from "../dates";
import { collapsedDayLabel, shouldCollapseDay } from "../lib/week-layout";
import TaskRow from "./TaskRow";
import NewTaskLine from "./NewTaskLine";

type Props = {
  date: Date;
  /** Phone layout: let an empty past day shrink to its header. */
  collapsible?: boolean;
};

export default function DayColumn({ date, collapsible = false }: Props) {
  const dateKey = formatDate(date);
  const tasks = useStore(
    useShallow((s) =>
      s.tasks
        .filter((t) => t.date === dateKey && !(s.hideDone && t.done))
        .sort((a, b) => a.order - b.order),
    ),
  );
  const hiddenDoneCount = useStore((s) =>
    s.hideDone ? s.tasks.filter((t) => t.date === dateKey && t.done).length : 0,
  );
  const setFocusedColumn = useStore((s) => s.setFocusedColumn);

  const { setNodeRef } = useDroppable({
    id: `day-${dateKey}`,
    data: { date: dateKey },
  });

  const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
  const monthName = date.toLocaleDateString("en-US", { month: "short" });
  const dayNum = date.getDate();
  const today = isToday(date);
  const [expanded, setExpanded] = useState(false);
  const collapsed =
    collapsible && !expanded && shouldCollapseDay(dateKey, formatDate(new Date()), tasks.length);

  if (collapsed) {
    const summary = collapsedDayLabel(hiddenDoneCount);
    return (
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`${dayName} ${dayNum} ${monthName}: ${summary.toLowerCase()}. Show day`}
        className="weeklie-focus-ring w-full px-2 min-h-[44px] flex items-center justify-between gap-2 bg-bg text-left"
      >
        <span className="flex items-baseline gap-1.5 opacity-60">
          <span className="font-mono font-semibold text-[22px] md:max-xl:text-[18px] leading-none tabular-nums text-ink">
            {String(dayNum).padStart(2, "0")}
          </span>
          <span className="font-mono font-semibold text-[22px] md:max-xl:text-[18px] uppercase text-ink leading-none">
            {monthName}
          </span>
        </span>
        <span className="font-mono text-[12px] text-faint">{summary} · {dayName}</span>
      </button>
    );
  }

  return (
    <div
      ref={setNodeRef}
      data-column-id={dateKey}
      tabIndex={0}
      onFocus={() => setFocusedColumn(dateKey)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;

        if (event.key === "Enter") {
          event.preventDefault();
          document
            .querySelector<HTMLInputElement>(`[data-new-task-column="${dateKey}"]`)
            ?.focus();
        }
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const columns = Array.from(document.querySelectorAll<HTMLElement>("[data-column-id]"));
          const currentIndex = columns.findIndex((column) => column.dataset.columnId === dateKey);
          const next = columns[currentIndex + (event.key === "ArrowRight" ? 1 : -1)];
          next?.focus();
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          document
            .querySelector<HTMLElement>(`[data-task-column="${dateKey}"]`)
            ?.focus();
        }
      }}
      className={`weeklie-focus-ring relative flex flex-col min-h-0 md:h-full ${today ? "bg-today" : "bg-bg"}`}
    >
      <div
        className="sticky top-0 z-10 md:static px-2 min-h-[44px] flex items-center justify-between gap-2 border-b border-rule"
        style={{ backgroundColor: today ? "var(--today)" : "var(--bg)" }}
      >
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="font-mono font-semibold text-[22px] md:max-xl:text-[18px] leading-none tabular-nums text-ink">
            {String(dayNum).padStart(2, "0")}
          </span>
          <span className="font-mono font-semibold text-[22px] md:max-xl:text-[18px] uppercase text-ink leading-none">
            {monthName}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {today && (
            <span className="md:max-xl:hidden rounded-full bg-ink px-2 py-1 font-mono text-[10px] uppercase leading-none text-bg">
              Today
            </span>
          )}
          <span className="font-mono text-[22px] md:max-xl:text-[18px] leading-none text-muted">
            {dayName}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-5 md:pb-24">
        <SortableContext
          id={`day-${dateKey}`}
          items={tasks.map((task) => task.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </SortableContext>

        <NewTaskLine date={dateKey} />
      </div>
    </div>
  );
}
