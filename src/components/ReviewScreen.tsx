import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useStore } from "../store";
import { getWeekId, nextWeek } from "../dates";
import { calculateReviewStreak, isCompletedReview } from "../lib/streak";
import { computeWeekReviewStats, getNextWeekStartKey } from "../lib/week-review";
import { getTopOrderForDate } from "../lib/quick-capture";
import RingChart from "./RingChart";
import type { WeekReview } from "../types";
import { CloseIcon } from "./icons";

type Props = {
  onClose: () => void;
};

export default function ReviewScreen({ onClose }: Props) {
  const tasks = useStore((s) => s.tasks);
  const events = useStore((s) => s.events);
  const reviews = useStore((s) => s.reviews);
  const weekStart = useStore((s) => s.currentWeekStart);
  const saveReview = useStore((s) => s.saveReview);
  const deleteTask = useStore((s) => s.deleteTask);
  const moveTask = useStore((s) => s.moveTask);
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart);

  const weekId = getWeekId(weekStart);
  const nextWeekStartKey = getNextWeekStartKey(weekStart);
  const existingReview = reviews.find((review) => review.week_id === weekId);
  const { weekTasks, completed, rolledOver, completedTaskIds, rolledOverTaskIds } =
    computeWeekReviewStats(tasks, events, weekStart);
  const completedReviews = reviews.filter(isCompletedReview);

  const [reflection, setReflection] = useState(existingReview?.reflection ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">("idle");

  const streak = calculateReviewStreak(
    completedReviews.map((review) => review.week_id),
    weekStart,
  );
  // `streak` counts this week as reviewed (it is what gets saved). Until this
  // week's review is actually saved, show only the weeks already earned.
  const reviewedThisWeek = existingReview ? isCompletedReview(existingReview) : false;
  const displayStreak = reviewedThisWeek ? streak : streak - 1;

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && saveState !== "saving") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saveState]);

  const handleSave = async (planNextWeek: boolean) => {
    const now = new Date().toISOString();
    const review: WeekReview = {
      week_id: weekId,
      completed_count: completed.length,
      planned_count: weekTasks.length,
      rolled_over_count: rolledOver.length,
      reflection,
      intention: existingReview?.intention ?? null,
      viewed_at: now,
      reviewed_at: now,
      streak,
      completed_task_ids: completedTaskIds,
      rolled_over_task_ids: rolledOverTaskIds,
      created_at: existingReview?.created_at ?? now,
      updated_at: now,
    };
    setSaveState("saving");
    if (await saveReview(review)) {
      onClose();
      if (planNextWeek) void setCurrentWeekStart(nextWeek(weekStart));
    } else {
      setSaveState("error");
    }
  };

  return (
    <div className="fixed inset-0 bg-bg z-50 overflow-y-auto p-4 sm:p-6 md:p-8">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Weekly review"
        tabIndex={-1}
        className="outline-none bg-surface max-w-lg mx-auto px-5 sm:px-6 py-6 sm:py-8 border border-rule-strong rounded-2xl shadow-sm">
        <div className="flex justify-between items-center mb-6">
          <div className="flex flex-col">
            <span className="font-mono text-[11px] uppercase text-faint tracking-[0.08em] leading-none mb-1.5">
              Retrospective
            </span>
            <h2 className="font-mono font-semibold text-[22px] tracking-tight leading-none">
              Weekly Review
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            disabled={saveState === "saving"}
            className="disabled:opacity-50 grid place-items-center w-9 h-9 rounded-md text-muted hover:text-ink hover:bg-ink/[0.06] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Streak */}
        {displayStreak > 0 && (
          <div className="text-sm text-muted mb-4 font-mono">
            🔥 {displayStreak}-week review streak
          </div>
        )}

        {/* Stats */}
        <div className="flex items-center gap-5 mb-6">
          <RingChart completed={completed.length} total={weekTasks.length} />
          <div>
            {weekTasks.length === 0 ? (
              <div className="text-sm text-muted">No tasks planned this week.</div>
            ) : (
              <>
                <div className="text-2xl font-mono font-semibold tabular-nums">
                  {completed.length} of {weekTasks.length}
                </div>
                <div className="text-sm text-muted">tasks completed</div>
              </>
            )}
          </div>
        </div>

        {/* Done list */}
        <div className="mb-6">
          <h3 className="font-mono text-[12px] uppercase text-faint mb-3">
            Completed
          </h3>
          {completed.length === 0 && (
            <p className="text-sm text-faint">Nothing completed yet.</p>
          )}
          {completed.map((task) => (
            <div
              key={task.id}
              className="text-[17px] line-through text-faint py-1 border-b border-rule"
            >
              {task.title}
            </div>
          ))}
        </div>

        {/* Rolled over */}
        {rolledOver.length > 0 && (
          <div className="mb-6">
            <h3 className="font-mono text-[12px] uppercase text-faint mb-3">
              Slipped
            </h3>
            {rolledOver.map((task) => {
              const chronic = task.rolled_over_count >= 3;
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-2 py-1.5 border-b border-rule"
                >
                  <span className="text-[16px] flex-1 min-w-[10rem]">{task.title}</span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded font-mono tabular-nums ${
                      chronic
                        ? "bg-red-500/10 text-red-600"
                        : "bg-ink/[0.06] text-muted"
                    }`}
                  >
                    moved {task.rolled_over_count}x
                  </span>
                  {chronic && (
                    <span className="font-mono text-[11px] uppercase text-red-600/80">
                      Still relevant?
                    </span>
                  )}
                  <button
                    onClick={() =>
                      moveTask(task.id, nextWeekStartKey, getTopOrderForDate(tasks, nextWeekStartKey))
                    }
                    className="text-[11px] font-mono uppercase text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/10 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    Next wk
                  </button>
                  <button
                    onClick={() => moveTask(task.id, null, getTopOrderForDate(tasks, null))}
                    className="text-[11px] font-mono uppercase text-muted hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/10 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    Backlog
                  </button>
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="text-[11px] font-mono uppercase text-muted hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/10 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    Delete
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Reflection */}
        <div className="mb-6">
          <h3 className="font-mono text-[12px] uppercase text-faint mb-3">
            Reflection
          </h3>
          <textarea
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="How was your week? What would you change next week?"
            name="reflection"
            aria-label="Weekly reflection"
            rows={3}
            className="w-full resize-y rounded-xl border border-rule-strong bg-transparent p-3 text-[16px] leading-relaxed outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/15 transition-colors"
          />
        </div>

        {saveState === "error" && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            Couldn't save your review. Check your connection and try again.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            onClick={() => handleSave(false)}
            disabled={saveState === "saving"}
            className="w-full py-3.5 rounded-md border border-rule-strong font-mono text-[14px] uppercase text-ink hover:bg-ink/[0.06] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            {saveState === "saving" ? "Saving…" : "Done"}
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={saveState === "saving"}
            className="w-full py-3.5 bg-ink text-bg rounded-md font-mono text-[14px] uppercase hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Save & plan next week
          </button>
        </div>
      </div>
    </div>
  );
}
