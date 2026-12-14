import { useEffect } from "react";
import { CloseIcon } from "./icons";

type Props = {
  onClose: () => void;
};

type FeatureGroup = {
  title: string;
  items: { name: string; desc: string }[];
};

const shortcuts: [string, string][] = [
  ["Quick capture", "Cmd/Ctrl + K"],
  ["Focus backlog", "/"],
  ["Focus on today", "T"],
  ["Add task", "N"],
  ["Mark done", "Space"],
  ["Move task", "Shift + Arrow"],
  ["Close", "Esc"],
];

const groups: FeatureGroup[] = [
  {
    title: "Planning the week",
    items: [
      {
        name: "Week grid and backlog",
        desc: "Monday to Sunday columns plus a backlog. Drag tasks to reorder them within a day or move them across days.",
      },
      {
        name: "Copy last week",
        desc: "Pull last week's undone tasks onto the matching weekdays, with their color and note. Repeating tasks and backlog items are skipped.",
      },
      {
        name: "Repeating tasks",
        desc: "Set a task to repeat daily, on weekdays, on weekends, weekly, every two weeks, monthly, yearly, or on a custom schedule. Presets save as soon as you pick them; custom schedules have their own Save. Each week gets its own copies.",
      },
      {
        name: "Quick capture",
        desc: "Add a task from anywhere with the + button or Cmd/Ctrl + K, and pick its day and color as you type.",
      },
    ],
  },
  {
    title: "Day-to-day",
    items: [
      {
        name: "Today focus",
        desc: "Collapse the grid to just today with the Focus button or T. Only available while you're looking at the current week.",
      },
      {
        name: "Automatic rollover",
        desc: "Unfinished tasks from past days move to today, and the notice lets you send them to the backlog instead. A ↻ count on a task shows how many times it has moved. Repeating tasks stay where they were.",
      },
      {
        name: "Hide done",
        desc: "Hide finished tasks to see only what's left.",
      },
      {
        name: "Reminders",
        desc: "Set a reminder time on a task to get a notification with a Mark done action.",
      },
      {
        name: "Apple Reminders",
        desc: "On an iPhone, iPad or Mac, send a task to Reminders from its ⋮ menu. A one-time Shortcut adds the due date and notes; see Apple Reminders in the menu.",
      },
      {
        name: "Notes and colors",
        desc: "Add a short note under any task and color it to group related work.",
      },
      {
        name: "Backlog search",
        desc: "Filter the backlog by title as you type.",
      },
      {
        name: "Chimes",
        desc: "A soft sound when you add or complete a task.",
      },
    ],
  },
  {
    title: "Weekly review",
    items: [
      {
        name: "Completion and streak",
        desc: "See how much of the week you finished and how many weeks in a row you've done a review.",
      },
      {
        name: "Slipped tasks",
        desc: "Tasks that rolled over three or more times are flagged with a \"Still relevant?\" nudge. Any rolled-over task can be moved to next week, sent to the backlog, or deleted from the review.",
      },
      {
        name: "Reflection",
        desc: "Write a short note on how the week went.",
      },
      {
        name: "Plan next week",
        desc: "Finish a review with \"Save & plan next week\" to jump straight into the coming week.",
      },
    ],
  },
];

export default function FeaturesScreen({ onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink/40 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Weekly features"
    >
      <div
        className="w-[min(36rem,calc(100vw-2rem))] max-h-[85dvh] overflow-y-auto bg-surface border border-rule-strong rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-mono font-semibold text-[20px] tracking-tight">
            Features
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close features"
            className="grid place-items-center w-8 h-8 -mr-1 rounded-full text-muted hover:text-ink hover:bg-ink/[0.06] transition"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.title}>
              <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint mb-3">
                {group.title}
              </h3>
              <dl className="space-y-3">
                {group.items.map((item) => (
                  <div key={item.name}>
                    <dt className="text-[14px] font-medium text-ink">
                      {item.name}
                    </dt>
                    <dd className="text-[13px] leading-relaxed text-muted mt-0.5">
                      {item.desc}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <section className="mt-6 pt-5 border-t border-rule">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint mb-3">
            Keyboard shortcuts
          </h3>
          <dl className="space-y-1">
            {shortcuts.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-rule py-1.5"
              >
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className="font-mono text-[12px] text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] leading-relaxed text-faint">
            Shortcuts don't fire while typing. Press{" "}
            <kbd className="font-mono text-[11px] text-muted">?</kbd> anywhere
            to open this reference again.
          </p>
        </section>

      </div>
    </div>
  );
}
