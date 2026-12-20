import { useEffect } from "react";
import { SHORTCUTS } from "../lib/shortcuts";
import { CloseIcon } from "./icons";

type Props = {
  onClose: () => void;
};

type FeatureGroup = {
  title: string;
  items: { name: string; desc: string }[];
};

const groups: FeatureGroup[] = [
  {
    title: "Adding tasks",
    items: [
      {
        name: "Type it as you would say it",
        desc: "The bar at the bottom reads days and times at the start or end of a task: “gym fri 7am”, “tomorrow pay rent”, “renew passport later”. Times like @12:30 work anywhere in the text.",
      },
      {
        name: "Always your choice",
        desc: "The bar shows where a task will go before you save it. Press the day to change it, or × to keep the words in the title.",
      },
    ],
  },
  {
    title: "Planning the week",
    items: [
      {
        name: "Plan the week",
        desc: "Write down what matters most this week, see how full each day is, and give backlog tasks a day. Press P, or choose Plan.",
      },
      {
        name: "Your calendar beside your tasks",
        desc: "Paste a calendar's .ics link under Show your calendar in the menu. Its events appear above each day's tasks. Weekly only reads them. Needs an account.",
      },
      {
        name: "The whole week at once",
        desc: "On a computer, every day is on one screen. On a phone, the week is one list that starts with today.",
      },
      {
        name: "Drag and drop",
        desc: "Move tasks between days, reorder them, or drop them on Backlog. On a phone, press and hold first.",
      },
      {
        name: "Backlog",
        desc: "A place for tasks without a day, with a Find box.",
      },
      {
        name: "Repeating tasks",
        desc: "Repeat a task daily, on weekdays or weekends, weekly, every two weeks, monthly, yearly, or on your own schedule.",
      },
    ],
  },
  {
    title: "Day to day",
    items: [
      {
        name: "Still open from earlier",
        desc: "Unfinished tasks wait at the top of today until you decide: today, backlog or delete. Nothing moves by itself. Missed repeating tasks stay on their day.",
      },
      {
        name: "Task details",
        desc: "Open a task to change its note, day, time or repeat, or to mark it important.",
      },
      {
        name: "Reminders",
        desc: "A task with a time sends a notification on its day, with a Mark done action, while Weekly is open. On iPhone and iPad, add Weekly to your Home Screen first; see Install app in the menu.",
      },
      {
        name: "Apple Reminders",
        desc: "On an iPhone, iPad or Mac, send a task to Reminders from its details. A one-time Shortcut adds the due date and notes; see Apple Reminders in the menu.",
      },
      {
        name: "Print week",
        desc: "Print the week you are viewing from the menu: an A4 landscape table with a checkbox for every task. Needs an account.",
      },
    ],
  },
  {
    title: "Ending the week",
    items: [
      {
        name: "Wrap up",
        desc: "See how much you finished, send what is left to next week or the backlog, and write a short note. Then plan the next week.",
      },
      {
        name: "Past weeks",
        desc: "Every week you planned or wrapped up, with what you aimed for, what got done and what you noted.",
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
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40"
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
              <h3 className="mb-3 text-[13px] font-semibold text-muted">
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
          <h3 className="mb-3 text-[13px] font-semibold text-muted">
            Keyboard shortcuts
          </h3>
          <dl className="space-y-1">
            {SHORTCUTS.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-rule py-1.5"
              >
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className="text-right text-[13px] font-medium text-ink">{value}</dd>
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
