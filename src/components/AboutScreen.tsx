import { useEffect } from "react";
import { CloseIcon } from "./icons";

type Props = {
  onClose: () => void;
};

export default function AboutScreen({ onClose }: Props) {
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
      aria-label="About Weekly"
    >
      <div
        className="w-[min(32rem,calc(100vw-2rem))] bg-surface border border-rule-strong rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="tracking-tight">
            <img src="/weekly-logo-light.svg" alt="Weekly" className="logo-on-light-theme h-6 w-auto" />
            <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-dark-theme h-6 w-auto" />
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about"
            className="grid place-items-center w-8 h-8 -mr-1 rounded-full text-muted hover:text-ink hover:bg-ink/[0.06] transition"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-muted">
          Weekly is a calm planner for one week at a time. Type a task in plain
          words, give the week one focus, drag tasks to the days that suit,
          decide what happens to anything unfinished, wrap up the week when it
          ends, and look back on how your weeks went.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Nothing moves without you: unfinished tasks wait for your decision
          instead of piling up. Try the demo without an account, then sign in
          with Google to keep your planner on every device.
        </p>
      </div>
    </div>
  );
}
