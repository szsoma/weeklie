import { useEffect, useMemo, useRef, useState } from "react";
import { addDaysToDateKey, formatDate } from "../dates";
import {
  formatRecurrenceSummary,
  getHabitProgress,
  getWeekdayLabel,
  presetToRule,
  WEEKDAYS_FROM_MONDAY,
} from "../lib/habits";
import { useStore } from "../store";
import type { RecurrencePreset, RecurrenceRule } from "../types";

const PRESETS: { value: RecurrencePreset; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const MORE_PRESETS: { value: RecurrencePreset; label: string }[] = [
  { value: "weekends", label: "Weekends" },
  { value: "biweekly", label: "Biweekly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom…" },
];

const ALL_PRESETS = [...PRESETS, ...MORE_PRESETS];

const FREQ_LABELS: Record<RecurrenceRule["freq"], string> = {
  daily: "days",
  weekly: "weeks",
  monthly: "months",
  yearly: "years",
};

function isPresetRule(
  rule: RecurrenceRule | null,
  preset: RecurrencePreset,
  baseDate: Date,
): boolean {
  if (preset === "never" && rule === null) return true;
  if (!rule) return false;
  if (preset === "custom") return false;

  const presetRule = presetToRule(preset, baseDate);
  if (!presetRule) return false;

  return (
    presetRule.freq === rule.freq &&
    presetRule.interval === rule.interval &&
    presetRule.byWeekdays.length === rule.byWeekdays.length &&
    presetRule.byWeekdays.every((d) => rule.byWeekdays.includes(d))
  );
}

const MAX_COUNT = 999;

/** A whole number from 1 up. It may be empty while typing; left that way, the last number returns. */
function CountInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      type="number"
      min={1}
      max={MAX_COUNT}
      aria-label={label}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = parseInt(event.target.value, 10);
        if (next >= 1) onChange(Math.min(next, MAX_COUNT));
      }}
      onBlur={() => setText(String(value))}
      className="field w-16! bg-surface! text-center"
    />
  );
}

/** Notes the day a custom repeat falls on, so it stays the same if its first task moves on. */
function withStartDay(rule: RecurrenceRule, baseDate: Date): RecurrenceRule {
  if (rule.freq !== "monthly" && rule.freq !== "yearly") return rule;
  return {
    ...rule,
    startDayOfMonth: rule.startDayOfMonth ?? baseDate.getDate(),
    startMonth: rule.startMonth ?? baseDate.getMonth() + 1,
  };
}

type Props = {
  taskId: string;
  baseDate: Date;
  periodStart?: Date;
  /**
   * Set when the settings are opened from a later occurrence. "Never" then
   * keeps that occurrence and removes only the ones after it.
   */
  lastOccurrence?: string | null;
};

export default function HabitRepeatPopover({
  taskId,
  baseDate,
  periodStart,
  lastOccurrence = null,
}: Props) {
  const templates = useStore((s) => s.habitTemplates);
  const tasks = useStore((s) => s.tasks);
  const instances = useStore((s) => s.habitInstances);
  const upsertHabitTemplate = useStore((s) => s.upsertHabitTemplate);
  const template = useMemo(
    () => templates.find((t) => t.task_id === taskId && t.active),
    [templates, taskId],
  );

  const [preset, setPreset] = useState<RecurrencePreset>(() => {
    if (!template) return "never";
    const found = ALL_PRESETS.find((p) => isPresetRule(template.recurrence, p.value, baseDate));
    return found?.value ?? "custom";
  });

  const [showMore, setShowMore] = useState(() => MORE_PRESETS.some((p) => p.value === preset));

  const [rule, setRule] = useState<RecurrenceRule | null>(() =>
    template ? template.recurrence : null,
  );

  const [target, setTarget] = useState(() => template?.target_per_period ?? 1);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const resetTimer = useRef<number | undefined>(undefined);
  const isSaving = saveState === "saving";

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const save = async (nextRule: RecurrenceRule | null) => {
    window.clearTimeout(resetTimer.current);
    // Never earlier than today: past occurrences are history, not plans.
    const today = formatDate(new Date());
    const dayAfter = lastOccurrence ? addDaysToDateKey(lastOccurrence, 1) : today;
    const stopFrom = dayAfter > today ? dayAfter : today;
    setSaveState("saving");
    try {
      await upsertHabitTemplate(
        taskId,
        nextRule,
        Math.max(1, target),
        stopFrom,
      );
      setSaveState("saved");
      resetTimer.current = window.setTimeout(() => setSaveState("idle"), 1500);
    } catch {
      setSaveState("error");
    }
  };

  const handlePreset = (value: RecurrencePreset) => {
    if (isSaving) return;
    setPreset(value);
    if (value === "custom") {
      // Custom rules span several fields; they save with the Save button.
      setRule(
        rule ?? { freq: "weekly", interval: 1, byWeekdays: [baseDate.getDay()] },
      );
      return;
    }
    const nextRule = value === "never" ? null : presetToRule(value, baseDate);
    setRule(nextRule);
    void save(nextRule);
  };

  const toggleWeekday = (day: number) => {
    if (!rule || rule.freq !== "weekly") return;
    const next = rule.byWeekdays.includes(day)
      ? rule.byWeekdays.filter((d) => d !== day)
      : [...rule.byWeekdays, day].sort((a, b) => a - b);
    setRule({ ...rule, byWeekdays: next });
  };

  const progress =
    template && periodStart
      ? getHabitProgress(template, periodStart, tasks, instances)
      : null;

  const statusParts = [
    rule && formatRecurrenceSummary(rule),
    progress && progress.total > 0 && `${progress.completed} of ${progress.total} done this week`,
    saveState === "saving" && "Saving…",
    saveState === "saved" && "Saved",
    saveState === "error" && "Couldn't save. Try again.",
  ].filter(Boolean);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-1.5">
        {(showMore ? ALL_PRESETS : PRESETS).map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={isSaving}
            aria-pressed={preset === option.value}
            onClick={() => handlePreset(option.value)}
            className="chip"
          >
            {option.label}
          </button>
        ))}
        {!showMore && (
          <button type="button" onClick={() => setShowMore(true)} className="chip">
            More…
          </button>
        )}
      </div>

      {rule && preset === "custom" && (
        <div className="grid gap-3 rounded-xl bg-ink/[0.04] p-3">
          <div className="flex items-center gap-2 text-[14px] text-muted">
            Every
            <CountInput label="Repeat interval" value={rule.interval} onChange={(interval) => setRule({ ...rule, interval })} />
            <select
              aria-label="Repeat unit"
              value={rule.freq}
              onChange={(e) => setRule({ ...rule, freq: e.target.value as RecurrenceRule["freq"] })}
              className="field bg-surface!"
            >
              {Object.entries(FREQ_LABELS).map(([freq, label]) => (
                <option key={freq} value={freq}>{label}</option>
              ))}
            </select>
          </div>

          {rule.freq === "weekly" && (
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS_FROM_MONDAY.map((day) => (
                <button
                  key={day}
                  type="button"
                  aria-pressed={rule.byWeekdays.includes(day)}
                  aria-label={getWeekdayLabel(day)}
                  onClick={() => toggleWeekday(day)}
                  className="chip px-0!"
                >
                  {getWeekdayLabel(day).slice(0, 1)}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 text-[14px] text-muted">
            Target per period
            <CountInput label="Target per period" value={target} onChange={setTarget} />
          </div>

          <button type="button" disabled={isSaving} onClick={() => void save(withStartDay(rule, baseDate))} className="chip chip-solid">
            Save repeat
          </button>
        </div>
      )}

      <p className="text-[13px] text-muted empty:hidden" role="status">
        {statusParts.join(" · ")}
      </p>
    </div>
  );
}
