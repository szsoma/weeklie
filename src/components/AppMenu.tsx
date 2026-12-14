import type { ThemeMode } from "../hooks/useTheme";
import { isDemoMode } from "../lib/supabase";
import { isAppleDevice } from "../lib/apple-reminders";
import { useStore } from "../store";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const ITEM_CLASS =
  "block w-full text-left font-mono text-[13px] uppercase opacity-70 hover:opacity-100 py-3 transition focus-visible:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ink/10 focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

type Props = {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onShowAbout?: () => void;
  onShowFeatures?: () => void;
  onShowShortcuts?: () => void;
  onForgetDevice?: () => void;
  /** Called after any item that should close the surrounding menu. */
  onDone: () => void;
};

/** App-level menu items, shared by the mobile pill and the desktop header. */
export default function AppMenu({
  theme,
  onThemeChange,
  onShowAbout,
  onShowFeatures,
  onShowShortcuts,
  onForgetDevice,
  onDone,
}: Props) {
  const openAppleRemindersSetup = useStore((s) => s.openAppleRemindersSetup);
  const showAppleReminders = typeof navigator !== "undefined" && isAppleDevice(navigator.userAgent);
  const run = (action?: () => void) => () => {
    action?.();
    onDone();
  };

  return (
    <div className="flex flex-col">
      <button type="button" onClick={run(onShowAbout)} className={ITEM_CLASS}>
        About
      </button>
      <div className="flex items-center justify-between gap-3 py-3">
        <span className="font-mono text-[13px] uppercase opacity-70">Theme</span>
        <div className="grid grid-cols-3 rounded-full bg-ink/[0.055] p-1" aria-label="Theme mode">
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onThemeChange(option.value)}
                aria-pressed={active}
                aria-label={`Set theme to ${option.label}`}
                className={`rounded-full px-2.5 py-1.5 font-mono text-[11px] uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 ${
                  active
                    ? "bg-ink text-bg shadow-sm"
                    : "text-muted hover:bg-ink/[0.06] hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={run(onShowFeatures)} className={ITEM_CLASS}>
        Features
      </button>
      <button type="button" onClick={run(onShowShortcuts)} className={ITEM_CLASS}>
        Keyboard shortcuts
      </button>
      {showAppleReminders && (
        <button type="button" onClick={run(openAppleRemindersSetup)} className={ITEM_CLASS}>
          Apple Reminders
        </button>
      )}
      <div className="h-px bg-rule my-1" />
      <button type="button" onClick={run(onForgetDevice)} className={ITEM_CLASS}>
        {isDemoMode ? <>Reset demo data</> : <>Forget this device</>}
      </button>
    </div>
  );
}
