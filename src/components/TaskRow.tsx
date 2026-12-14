import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { REMINDER_PRESET_TIMES, requestReminderPermission } from "../lib/reminders";
import { getWeekStart } from "../dates";
import { createEditGate, resolveTitleCommit } from "../lib/inline-edit";
import { TASK_COLOR_TOKENS, TASK_COLOR_HEX, getTaskColorHex } from "../lib/task-colors";
import type { TaskColorToken } from "../lib/task-colors";
import { getRolloverBadge } from "../lib/task-badges";
import { isAppleDevice, sendTaskToAppleReminders } from "../lib/apple-reminders";
import { formatRecurrenceSummary } from "../lib/habits";
import { useStore } from "../store";
import HabitRepeatPopover from "./HabitRepeatPopover";
import type { Task } from "../types";
import type { ReactNode } from "react";
import { CloseIcon } from "./icons";

const TASK_ROW_BASE_CLASS =
  "group relative grid grid-cols-[1rem_minmax(0,1fr)_auto_auto_auto] items-center m-1 gap-x-2 px-2 min-h-10 text-sm leading-snug rounded-[20px] transition-colors";
const TASK_ROW_DRAGGING_CLASS = "opacity-40 cursor-grabbing";
const TASK_ROW_EDITING_CLASS = "cursor-text";
const TASK_ROW_IDLE_CLASS = "cursor-grab hover:bg-ink/[0.025]";
const TASK_TITLE_BASE_CLASS = "cursor-text line-clamp-2 break-words";
const SETTINGS_SECTION_CLASS = "space-y-2";
const SETTINGS_LABEL_CLASS =
  "font-mono text-[10px] uppercase tracking-normal text-faint";
const SETTINGS_CHOICE_ACTIVE_CLASS = "border-ink/30 bg-ink text-bg";
const SETTINGS_CHOICE_IDLE_CLASS =
  "border-rule bg-bg/40 text-muted hover:border-rule-strong hover:bg-ink/[0.035] hover:text-ink";
const SETTINGS_TEXT_INPUT_CLASS =
  "w-full rounded-xl border border-rule bg-bg/40 px-3 py-2.5 text-xs text-muted outline-none transition-colors placeholder:text-faint hover:border-rule-strong hover:bg-ink/[0.035] focus:ring-2 focus:ring-ink/10";
const SETTINGS_TIME_INPUT_CLASS =
  "min-w-0 rounded-xl border border-rule bg-bg/40 px-3 py-2 font-mono text-xs text-muted outline-none transition-colors hover:border-rule-strong hover:bg-ink/[0.035] focus:ring-2 focus:ring-ink/10";
const SETTINGS_CLEAR_BUTTON_CLASS =
  "rounded-xl border border-rule bg-bg/40 px-3 py-2 font-mono text-[10px] uppercase text-faint transition-colors hover:border-rule-strong hover:bg-ink/[0.035] hover:text-ink";

type Props = {
  task: Task;
};

type SettingsSectionProps = {
  label: string;
  action?: ReactNode;
  children: ReactNode;
};

function getTaskRowClassName(isDragging: boolean, isEditingTask: boolean): string {
  let stateClass = TASK_ROW_IDLE_CLASS;
  if (isDragging) {
    stateClass = TASK_ROW_DRAGGING_CLASS;
  } else if (isEditingTask) {
    stateClass = TASK_ROW_EDITING_CLASS;
  }
  return `${TASK_ROW_BASE_CLASS} ${stateClass}`;
}

function getTaskTitleClassName(done: boolean): string {
  const stateClass = done ? "line-through text-faint" : "text-ink";
  return `${TASK_TITLE_BASE_CLASS} ${stateClass}`;
}

function getSwatchButtonClassName(isSelected: boolean): string {
  const selectedClass = isSelected ? "border-ink/25 bg-ink/[0.04]" : "";
  return `grid h-10 place-items-center rounded-xl border border-transparent transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 ${selectedClass}`;
}

function getSettingsChoiceClassName(
  isSelected: boolean,
  sizeClass: string,
): string {
  const stateClass = isSelected
    ? SETTINGS_CHOICE_ACTIVE_CLASS
    : SETTINGS_CHOICE_IDLE_CLASS;
  return `rounded-xl border ${sizeClass} transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 ${stateClass}`;
}

function SettingsSection({ label, action, children }: SettingsSectionProps) {
  return (
    <section className={SETTINGS_SECTION_CLASS}>
      {action ? (
        <div className="flex items-center justify-between gap-3">
          <div className={SETTINGS_LABEL_CLASS}>{label}</div>
          {action}
        </div>
      ) : (
        <div className={SETTINGS_LABEL_CLASS}>{label}</div>
      )}
      {children}
    </section>
  );
}

type CollapsibleSettingsSectionProps = {
  label: string;
  value: string;
  children: ReactNode;
};

// Closed by default; the header shows the current value so nothing is hidden
// that the user needs at a glance. Content stays mounted while closed.
function CollapsibleSettingsSection({ label, value, children }: CollapsibleSettingsSectionProps) {
  return (
    <details className="group">
      <summary
        onPointerDown={(e) => e.stopPropagation()}
        className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 [&::-webkit-details-marker]:hidden"
      >
        <span className={SETTINGS_LABEL_CLASS}>{label}</span>
        <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
          {value}
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 text-faint transition-transform group-open:rotate-180"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function getHabitPopoverBaseDate(task: Task): Date {
  if (task.date) return new Date(`${task.date}T00:00:00`)
  return getWeekStart(new Date())
}

export default function TaskRow({ task }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [editNote, setEditNote] = useState(task.note ?? "");
  const [titleGate] = useState(createEditGate);
  const [noteGate] = useState(createEditGate);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(() =>
    "Notification" in window ? Notification.permission : "denied",
  );
  const settingsPopoverId = `task-settings-${task.id}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const settingsPopoverRef = useRef<HTMLDivElement>(null);
  const toggleDone = useStore((s) => s.toggleDone);
  const updateTask = useStore((s) => s.updateTask);
  const deleteTask = useStore((s) => s.deleteTask);
  const setFocusedTask = useStore((s) => s.setFocusedTask);
  const setFocusedColumn = useStore((s) => s.setFocusedColumn);
  const moveFocusedTask = useStore((s) => s.moveFocusedTask);

  useEffect(() => {
    if (isEditing) inputRef.current?.focus();
  }, [isEditing]);

  useEffect(() => {
    if (isEditingNote) noteInputRef.current?.focus();
  }, [isEditingNote]);

  const handleSave = () => {
    if (!titleGate.close()) return;
    setIsEditing(false);
    const commit = resolveTitleCommit(task.title, editTitle);
    if (commit.kind === "update") updateTask(task.id, { title: commit.title });
    if (commit.kind === "delete") {
      if (window.confirm("Delete this task?")) deleteTask(task.id);
      else setEditTitle(task.title);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSave();
    if (e.key === "Escape") {
      titleGate.close();
      setEditTitle(task.title);
      setIsEditing(false);
    }
  };

  const handleNoteSave = () => {
    if (!noteGate.close()) return;
    const trimmed = editNote.trim().slice(0, 300);
    if (trimmed === (task.note ?? "")) {
      setIsEditingNote(false);
      return;
    }
    updateTask(task.id, { note: trimmed ? trimmed : null });
    setIsEditingNote(false);
  };

  const handleNoteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleNoteSave();
    if (e.key === "Escape") {
      noteGate.close();
      setEditNote(task.note ?? "");
      setIsEditingNote(false);
    }
  };

  const closeSettingsPopover = useCallback(() => {
    const popover = settingsPopoverRef.current;
    if (popover?.matches(":popover-open")) {
      popover.hidePopover();
    }
  }, []);

  const selectColor = useCallback(
    (color: TaskColorToken) => {
      if (task.color === color) {
        updateTask(task.id, { color: null });
      } else {
        updateTask(task.id, { color });
      }
    },
    [task.color, task.id, updateTask],
  );

  const selectDueTime = useCallback(
    async (dueTime: string | null) => {
      if (dueTime) {
        const permission = await requestReminderPermission();
        setNotificationPermission(permission);
      }
      updateTask(task.id, { due_time: dueTime });
    },
    [task.id, updateTask],
  );

  const habitTemplate = useStore((s) =>
    s.habitTemplates.find((t) => t.task_id === task.id && t.active),
  );
  const repeatSummary = habitTemplate ? formatRecurrenceSummary(habitTemplate.recurrence) : "Never";

  const openAppleRemindersSetup = useStore((s) => s.openAppleRemindersSetup);
  const showAppleReminders = typeof navigator !== "undefined" && isAppleDevice(navigator.userAgent);

  const handleSendToAppleReminders = useCallback(async () => {
    // Called straight from the click so the share sheet keeps its user gesture.
    const result = await sendTaskToAppleReminders(task);
    closeSettingsPopover();
    if (result === "needs-setup") openAppleRemindersSetup();
  }, [closeSettingsPopover, openAppleRemindersSetup, task]);

  const handleDelete = useCallback(() => {
    deleteTask(task.id);
    closeSettingsPopover();
  }, [closeSettingsPopover, deleteTask, task.id]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: task.id,
      data: { type: "task", date: task.date, order: task.order },
    });

  const rowStyle = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const taskColor = getTaskColorHex(task.color);
  const rolloverBadge = getRolloverBadge(task);
  const colorBg = taskColor ? { backgroundColor: `${taskColor}18` } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={rowStyle}
      {...listeners}
      {...attributes}
      // dnd-kit marks the row role="button", but it contains its own
      // checkbox and options button; nested interactive roles confuse
      // assistive tech, so expose it as a labelled group instead.
      role="group"
      aria-label={task.title}
      data-task-id={task.id}
      data-task-column={task.date ?? "backlog"}
      tabIndex={0}
      onFocus={() => {
        setFocusedTask(task.id);
        setFocusedColumn(task.date ?? "backlog");
      }}
      onKeyDown={(event) => {
        if (isEditing || isEditingNote) return;
        if (event.target !== event.currentTarget) return;

        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          setEditTitle(task.title);
          setIsEditing(true);
        }

        if (event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          toggleDone(task.id);
        }

        if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !task.done) {
          event.preventDefault();
          event.stopPropagation();
          toggleDone(task.id);
        }

        if (event.key === "Backspace") {
          event.preventDefault();
          event.stopPropagation();
          if (window.confirm("Delete this task?")) deleteTask(task.id);
        }

        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-task-id]"));
          const currentIndex = rows.findIndex((row) => row.dataset.taskId === task.id);
          const next = rows[currentIndex + (event.key === "ArrowDown" ? 1 : -1)];
          next?.focus();
        }

        if (!event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
          event.preventDefault();
          event.stopPropagation();
          const columns = Array.from(document.querySelectorAll<HTMLElement>("[data-column-id]"));
          const currentColumnId = task.date ?? "backlog";
          const currentIndex = columns.findIndex((column) => column.dataset.columnId === currentColumnId);
          const next = columns[currentIndex + (event.key === "ArrowRight" ? 1 : -1)];
          next?.focus();
        }

        if (event.shiftKey && event.key === "ArrowLeft") {
          event.preventDefault();
          event.stopPropagation();
          moveFocusedTask(-1);
        }

        if (event.shiftKey && event.key === "ArrowRight") {
          event.preventDefault();
          event.stopPropagation();
          moveFocusedTask(1);
        }
      }}
      className={getTaskRowClassName(isDragging, isEditing || isEditingNote)}
    >
      {taskColor && (
        <div
          className="absolute inset-0 rounded-[20px] pointer-events-none"
          style={colorBg}
        />
      )}

      {/* The ::after pad grows the tap target to 28px without moving layout. */}
      <label className="relative flex-shrink-0 inline-flex w-4 h-4 cursor-pointer z-[1] after:absolute after:-inset-1.5 after:content-['']">
        <input
          type="checkbox"
          checked={task.done}
          aria-label={task.done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
          onChange={() => toggleDone(task.id)}
          onPointerDown={(e) => e.stopPropagation()}
          className="peer sr-only"
        />
        <span className="absolute inset-0 rounded-[5px] bg-ink/[0.04] ring-1 ring-inset ring-rule-strong transition-colors hover:ring-faint peer-checked:bg-ink peer-checked:ring-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink/40" />
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--bg)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none relative z-10 m-auto w-3.5 h-3.5 opacity-0 peer-checked:opacity-100 transition-opacity"
        >
          <path d="M5 12.5l4.5 4.5L19 7" />
        </svg>
      </label>

      <div className="min-w-0 z-[1] py-1">
        {isEditing ? (
          <input
            ref={inputRef}
            onFocus={() => titleGate.open()}
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onBlur={handleSave}
            onKeyDown={handleKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Edit task title"
            name="task-title"
            autoComplete="off"
            className="w-full min-w-0 bg-transparent text-sm leading-snug focus:outline-none"
          />
        ) : (
          <span
            onClick={() => {
              setEditTitle(task.title);
              setIsEditing(true);
            }}
            title={task.title}
            className={getTaskTitleClassName(task.done)}
          >
            {task.title}
          </span>
        )}

        {isEditingNote ? (
          <input
            ref={noteInputRef}
            value={editNote}
            maxLength={300}
            onFocus={() => noteGate.open()}
            onChange={(e) => {
              noteGate.open();
              setEditNote(e.target.value);
            }}
            onBlur={handleNoteSave}
            onKeyDown={handleNoteKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Edit task note"
            name="task-note"
            autoComplete="off"
            className="block w-full min-w-0 bg-transparent text-[13px] leading-snug text-muted placeholder:text-faint focus:outline-none"
            placeholder="Note"
          />
        ) : task.note ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditNote(task.note ?? "");
              setIsEditingNote(true);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            title={task.note}
            className="block w-full truncate text-left text-[13px] leading-snug text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/10 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {task.note}
          </button>
        ) : null}
      </div>

      {rolloverBadge && (
        <span
          className={`z-[1] flex-shrink-0 font-mono text-[11px] tabular-nums ${
            rolloverBadge.chronic ? "text-red-600" : "text-faint"
          }`}
          title={rolloverBadge.title}
          aria-label={rolloverBadge.title}
        >
          {rolloverBadge.label}
        </span>
      )}

      {task.due_time && (
        <span
          className="z-[1] inline-flex items-center gap-1 flex-shrink-0 font-mono text-[11px] text-faint"
          title={`Reminder at ${task.due_time}`}
        >
          <ClockIcon />
          {task.due_time}
        </span>
      )}

      <button
        popoverTarget={settingsPopoverId}
        popoverTargetAction="toggle"
        onClick={(e) => {
          e.stopPropagation();
          setEditNote(task.note ?? "");
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label="Task options"
        aria-controls={settingsPopoverId}
        aria-haspopup="dialog"
        className="relative flex-shrink-0 w-4 h-4 grid place-items-center text-faint hover:text-ink transition-colors rounded-md z-[1] after:absolute after:-inset-1.5 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>

      {createPortal(
        <div
          id={settingsPopoverId}
          ref={settingsPopoverRef}
          popover="auto"
          role="dialog"
          aria-label={`Task settings for ${task.title}`}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="task-settings-popover"
        >
          <div className="flex items-start justify-between gap-4 border-b border-rule px-4 py-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-normal text-faint">
                Task settings
              </div>
              <div className="mt-1 truncate text-sm font-medium text-ink">
                {task.title}
              </div>
            </div>
            <button
              type="button"
              popoverTarget={settingsPopoverId}
              popoverTargetAction="hide"
              aria-label="Close task settings"
              className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="flex flex-col gap-4 p-4">
            <SettingsSection
              label="Color"
              action={
                task.color ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateTask(task.id, { color: null });
                    }}
                    className="rounded-full px-2 py-1 font-mono text-[10px] uppercase text-faint transition-colors hover:bg-ink/[0.06] hover:text-ink"
                  >
                    Clear
                  </button>
                ) : null
              }
            >
              <div className="grid grid-cols-4 gap-2">
                {TASK_COLOR_TOKENS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectColor(color);
                    }}
                    aria-label={`Set color ${color}`}
                    className={getSwatchButtonClassName(task.color === color)}
                  >
                    <span
                      className="h-5 w-5 rounded-full"
                      style={{ backgroundColor: TASK_COLOR_HEX[color] }}
                    />
                  </button>
                ))}
              </div>
            </SettingsSection>

            <section className={SETTINGS_SECTION_CLASS}>
              <label className="block space-y-2">
                <span className={SETTINGS_LABEL_CLASS}>Note</span>
                <input
                  type="text"
                  value={editNote}
                  maxLength={300}
                  onFocus={() => noteGate.open()}
                  onChange={(e) => {
                    noteGate.open();
                    setEditNote(e.target.value);
                  }}
                  onBlur={handleNoteSave}
                  onKeyDown={handleNoteKeyDown}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Task note"
                  name="task-settings-note"
                  autoComplete="off"
                  placeholder="Add context..."
                  className={SETTINGS_TEXT_INPUT_CLASS}
                />
              </label>
            </section>

            <CollapsibleSettingsSection label="Repeat" value={repeatSummary}>
              <div className="rounded-xl border border-rule bg-bg/40 p-3">
                <HabitRepeatPopover
                  taskId={task.id}
                  baseDate={getHabitPopoverBaseDate(task)}
                  periodStart={task.date ? getWeekStart(getHabitPopoverBaseDate(task)) : getWeekStart(new Date())}
                />
              </div>
            </CollapsibleSettingsSection>

            <CollapsibleSettingsSection label="Remind me" value={task.due_time ?? "Off"}>
              <div className="grid grid-cols-3 gap-2">
                {REMINDER_PRESET_TIMES.map((time) => (
                  <button
                    key={time}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectDueTime(time);
                    }}
                    className={getSettingsChoiceClassName(
                      task.due_time === time,
                      "px-2 py-2 font-mono text-[11px]",
                    )}
                  >
                    <span>{time}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <input
                  type="time"
                  value={task.due_time ?? ""}
                  onChange={(e) => selectDueTime(e.target.value || null)}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Custom reminder time"
                  className={SETTINGS_TIME_INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectDueTime(null);
                  }}
                  className={SETTINGS_CLEAR_BUTTON_CLASS}
                >
                  Clear
                </button>
              </div>
              {notificationPermission === "denied" && (
                <div className="rounded-xl bg-ink/[0.035] px-3 py-2 text-[11px] leading-snug text-faint">
                  Notifications blocked. Enable them in browser settings to receive reminders.
                </div>
              )}
            </CollapsibleSettingsSection>

            {showAppleReminders && (
              <section className="border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleSendToAppleReminders();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rule bg-bg/40 px-3 py-2.5 text-xs text-ink transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15"
                >
                  Add to Apple Reminders
                </button>
              </section>
            )}

            <section className="border-t border-rule pt-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rule bg-bg/40 px-3 py-2.5 text-xs text-faint transition-colors hover:border-red-400/30 hover:bg-red-400/10 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/20"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4"
                >
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6" />
                </svg>
                Delete
              </button>
            </section>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
