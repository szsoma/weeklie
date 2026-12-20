import { useEffect, useRef } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { SHORTCUTS } from "../lib/shortcuts";
import { useStore } from "../store";
import { CloseIcon } from "./icons";

export default function KeyboardShortcutsDialog() {
  const open = useStore((s) => s.keyboardHelpOpen);
  const close = useStore((s) => s.closeKeyboardHelp);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    const returnTo = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => returnTo?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/40 p-4"
      onMouseDown={close}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        className="mx-auto mt-[8dvh] max-h-[84dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl outline-none border border-rule-strong bg-surface p-5 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-mono text-[18px] font-semibold">Keyboard shortcuts</h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close keyboard shortcuts"
            className="grid h-8 w-8 place-items-center rounded-full text-faint transition hover:bg-ink/[0.06] hover:text-ink"
          >
            <CloseIcon />
          </button>
        </div>
        <dl>
          {SHORTCUTS.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 border-b border-rule py-2 last:border-b-0">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-right text-[13px] font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
