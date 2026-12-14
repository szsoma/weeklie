import { useEffect, useState } from "react";
import type { ThemeMode } from "../hooks/useTheme";
import { useStore } from "../store";
import AppMenu from "./AppMenu";
import { MenuIcon } from "./icons";
import {
  formatDate,
  formatWeekLabel,
  formatWeekMeta,
  getWeekDays,
  getWeekStart,
  nextWeek,
  prevWeek,
} from "../dates";
import { countHiddenDone, planCopyLastWeek } from "../lib/week-tasks";

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`w-[20px] h-[20px] ${direction === "left" ? "" : "rotate-180"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[20px] h-[20px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="2.4" />
      {hidden && <path d="M4 4l16 16" />}
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[20px] h-[20px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v4M16 3v4" />
    </svg>
  );
}

function ReviewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[20px] h-[20px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="3.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[20px] h-[20px]"
      fill="currentColor"
      stroke="none"
      aria-hidden
    >
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

const NAV_BUTTON_CLASS =
  "grid place-items-center w-10 h-8 rounded-lg text-muted hover:text-ink hover:bg-ink/[0.06] active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
// Sits beside the week title, so it is narrower than the toolbar buttons.
const WEEK_STEP_BUTTON_CLASS =
  "grid place-items-center w-8 h-8 rounded-lg text-muted hover:text-ink hover:bg-ink/[0.06] active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15";
const DESKTOP_ACTION_BASE_CLASS =
  "h-8 w-auto font-mono text-[12px] uppercase rounded-md border active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const DESKTOP_ACTION_BUTTON_CLASS = `${DESKTOP_ACTION_BASE_CLASS} border-rule-strong text-muted hover:text-ink hover:bg-ink/[0.06]`;
const MOBILE_MENU_ITEM_CLASS =
  "flex items-center gap-3 w-full px-4 py-3 font-mono text-[12px] text-ink hover:bg-ink/[0.06] transition";
const DISABLED_FADE_CLASS = "group-disabled:opacity-40";
const DISABLED_ACTION_CLASS = "disabled:opacity-40 disabled:cursor-not-allowed";

function getShowDoneLabel(doneCount: number): string {
  if (doneCount === 0) return "Show done tasks";
  return `Show ${doneCount} done task${doneCount === 1 ? "" : "s"}`;
}

function getHideDoneAriaLabel(hideDone: boolean, doneCount: number): string {
  return hideDone ? getShowDoneLabel(doneCount) : "Hide done tasks";
}

function getHideDoneButtonClassName(hideDone: boolean): string {
  const stateClass = hideDone
    ? "bg-ink text-bg border-ink"
    : "border-rule-strong text-muted hover:text-ink hover:bg-ink/[0.06]";
  return `relative ${DESKTOP_ACTION_BASE_CLASS} ${stateClass}`;
}

function getHideDoneText(
  hideDone: boolean,
  doneCount: number,
  countStyle: "plain" | "parenthesized",
): string {
  if (!hideDone) return "Hide done";
  if (doneCount === 0) return "Show done";
  return countStyle === "parenthesized"
    ? `Show done (${doneCount})`
    : `Show done ${doneCount}`;
}

function getCopyLastWeekTitle(previousUndoneCount: number): string {
  return previousUndoneCount === 0
    ? "No tasks to copy"
    : "Copy undone tasks from last week";
}

type Props = {
  onShowReview?: () => void;
  onShowAbout?: () => void;
  onShowFeatures?: () => void;
  onForgetDevice?: () => void;
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
};

export default function WeekHeader({
  onShowReview,
  onShowAbout,
  onShowFeatures,
  onForgetDevice,
  theme,
  onThemeChange,
}: Props) {
  const currentWeekStart = useStore((s) => s.currentWeekStart);
  const setCurrentWeekStart = useStore((s) => s.setCurrentWeekStart);
  const hideDone = useStore((s) => s.hideDone);
  const setHideDone = useStore((s) => s.setHideDone);
  const todayFocusActive = useStore((s) => s.todayFocusActive);
  const toggleTodayFocus = useStore((s) => s.toggleTodayFocus);
  const tasks = useStore((s) => s.tasks);
  const habitTemplates = useStore((s) => s.habitTemplates);
  const habitInstances = useStore((s) => s.habitInstances);
  const copyLastWeekTasks = useStore((s) => s.copyLastWeekTasks);
  const [menuOpen, setMenuOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const openQuickCapture = useStore((s) => s.openQuickCapture);
  const openKeyboardHelp = useStore((s) => s.openKeyboardHelp);

  useEffect(() => {
    if (!appMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAppMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [appMenuOpen]);
  const [isCopyingLastWeek, setIsCopyingLastWeek] = useState(false);

  const doneCount = countHiddenDone(tasks, currentWeekStart);
  const habitTaskIds = new Set([
    ...habitTemplates.map((h) => h.task_id),
    ...habitInstances.map((h) => h.task_id),
  ]);
  const copyableCount = planCopyLastWeek(tasks, currentWeekStart, habitTaskIds).length;
  const today = formatDate(new Date());
  const visibleWeekIncludesToday = getWeekDays(currentWeekStart)
    .map(formatDate)
    .includes(today);
  const copyLastWeekDisabled = isCopyingLastWeek || copyableCount === 0;
  const copyLastWeekLabel = isCopyingLastWeek ? "Copying" : "Copy last week";
  const hideDoneDesktopLabel = getHideDoneText(hideDone, doneCount, "plain");
  const hideDoneMobileLabel = getHideDoneText(
    hideDone,
    doneCount,
    "parenthesized",
  );

  const handleCopyLastWeek = async () => {
    if (copyLastWeekDisabled) return;
    setIsCopyingLastWeek(true);
    await copyLastWeekTasks();
    setIsCopyingLastWeek(false);
  };

  return (
    <header className="flex items-center justify-between gap-3 px-4 sm:px-6 md:px-8 py-4 border-b-2 border-rule">
        <div className="flex flex-col min-w-0 items-start text-left lg:min-w-[280px]">
          <span className="font-mono text-[14px] uppercase text-muted tracking-[0.08em] leading-none mb-1.5">
            {formatWeekMeta(currentWeekStart)}
          </span>
          <div className="flex max-w-full items-center gap-2">
            <h1 className="min-w-0 truncate font-mono font-semibold text-[24px] md:text-[22px] tracking-tight leading-none whitespace-nowrap">
              {formatWeekLabel(currentWeekStart)}
            </h1>
            <div className="flex flex-shrink-0 items-center">
              <button
                onClick={() => setCurrentWeekStart(prevWeek(currentWeekStart))}
                aria-label="Previous week"
                className={WEEK_STEP_BUTTON_CLASS}
              >
                <Chevron direction="left" />
              </button>
              <button
                onClick={() => setCurrentWeekStart(nextWeek(currentWeekStart))}
                aria-label="Next week"
                className={WEEK_STEP_BUTTON_CLASS}
              >
                <Chevron direction="right" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {!visibleWeekIncludesToday && (
            <button
              onClick={() => setCurrentWeekStart(getWeekStart(new Date()))}
              aria-label="Go to this week"
              title="Go to this week"
              className={`${NAV_BUTTON_CLASS} lg:w-auto lg:px-3 lg:border lg:border-rule-strong lg:rounded-md font-mono text-[12px] uppercase whitespace-nowrap`}
            >
              <span className="lg:hidden">
                <CalendarIcon />
              </span>
              <span className="hidden lg:inline">This week</span>
            </button>
          )}

          <div className="hidden lg:flex items-center gap-2">
            <button
              onClick={toggleTodayFocus}
              disabled={!visibleWeekIncludesToday}
              aria-pressed={todayFocusActive}
              aria-label="Focus on today"
              className={`relative h-8 font-mono text-[12px] uppercase rounded-md border transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
                todayFocusActive
                  ? "bg-ink text-bg border-ink"
                  : "border-rule-strong text-muted hover:text-ink hover:bg-ink/[0.06]"
              } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg`}
            >
              <span className="hidden md:inline px-4">Focus</span>
            </button>

            <button
              onClick={() => setHideDone(!hideDone)}
              aria-pressed={hideDone}
              aria-label={getHideDoneAriaLabel(hideDone, doneCount)}
              className={getHideDoneButtonClassName(hideDone)}
            >
              <span className="hidden md:inline px-4">
                {hideDoneDesktopLabel}
              </span>
            </button>

            <button
              onClick={handleCopyLastWeek}
              disabled={copyLastWeekDisabled}
              title={getCopyLastWeekTitle(copyableCount)}
              className={`${DESKTOP_ACTION_BUTTON_CLASS} ${DISABLED_ACTION_CLASS}`}
            >
              <span className="hidden md:inline px-4">{copyLastWeekLabel}</span>
            </button>


            <button
              onClick={onShowReview}
              aria-label="Open weekly review"
              className={DESKTOP_ACTION_BUTTON_CLASS}
            >
              <span className="hidden md:inline px-4">Review</span>
            </button>
          </div>

          <div className="relative lg:hidden">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label="More actions"
              className={NAV_BUTTON_CLASS}
            >
              <MoreIcon />
            </button>

            {menuOpen && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
                aria-hidden
              />
            )}

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 z-[45] w-52 bg-surface border border-rule-strong rounded-xl shadow-lg overflow-hidden">
                <button
                  onClick={() => {
                    toggleTodayFocus();
                    setMenuOpen(false);
                  }}
                  disabled={!visibleWeekIncludesToday}
                  aria-pressed={todayFocusActive}
                  className="flex items-center gap-3 w-full px-4 py-3 font-mono text-[12px] text-ink hover:bg-ink/[0.06] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <CalendarIcon />
                  <span>Focus on today</span>
                </button>

                <button
                  onClick={() => {
                    setHideDone(!hideDone);
                    setMenuOpen(false);
                  }}
                  className={MOBILE_MENU_ITEM_CLASS}
                >
                  <EyeIcon hidden={hideDone} />
                  <span>{hideDoneMobileLabel}</span>
                </button>

                <button
                  onClick={async () => {
                    await handleCopyLastWeek();
                    setMenuOpen(false);
                  }}
                  disabled={copyLastWeekDisabled}
                  className={`group ${MOBILE_MENU_ITEM_CLASS} disabled:cursor-not-allowed`}
                >
                  <span className={`shrink-0 ${DISABLED_FADE_CLASS}`}>
                    <CalendarIcon />
                  </span>
                  <span className="flex flex-col items-start text-left">
                    <span className={DISABLED_FADE_CLASS}>{copyLastWeekLabel}</span>
                    {copyableCount === 0 && !isCopyingLastWeek && (
                      <span className="text-[11px] normal-case text-faint">
                        Nothing to copy from last week
                      </span>
                    )}
                  </span>
                </button>


                <button
                  onClick={() => {
                    onShowReview?.();
                    setMenuOpen(false);
                  }}
                  className={MOBILE_MENU_ITEM_CLASS}
                >
                  <ReviewIcon />
                  <span>Review</span>
                </button>
              </div>
            )}
          </div>

          {/* Wrapper owns visibility: putting hidden/md:grid on the button
              itself would fight the `grid` it needs for centering. */}
          <div className="hidden md:block">
            <button
              type="button"
              onClick={openQuickCapture}
              aria-label="Open quick capture"
              title="Quick capture (Cmd/Ctrl + K)"
              className="grid place-items-center w-10 h-8 rounded-lg bg-ink text-bg text-[20px] leading-none hover:opacity-85 active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
            >
              +
            </button>
          </div>

          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setAppMenuOpen((v) => !v)}
              aria-expanded={appMenuOpen}
              aria-label={appMenuOpen ? "Close menu" : "Open menu"}
              className={NAV_BUTTON_CLASS}
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            {appMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAppMenuOpen(false)} aria-hidden />
                <div className="absolute right-0 top-full mt-1 z-[45] w-80 bg-surface border border-rule-strong rounded-xl shadow-lg overflow-hidden px-5 py-1">
                  <AppMenu
                    theme={theme}
                    onThemeChange={onThemeChange}
                    onShowAbout={onShowAbout}
                    onShowFeatures={onShowFeatures}
                    onShowShortcuts={openKeyboardHelp}
                    onForgetDevice={onForgetDevice}
                    onDone={() => setAppMenuOpen(false)}
                  />
                </div>
              </>
            )}
          </div>
        </div>
    </header>
  );
}
