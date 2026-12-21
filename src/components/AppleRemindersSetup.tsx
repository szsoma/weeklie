import { useState } from "react";
import { useStore } from "../store";
import { Button, Dialog } from "../ui";
import { toLocalDateKey } from "../dates";
import {
  APPLE_SHORTCUT_NAME,
  buildReminderPayload,
  buildShortcutUrl,
  isAppleShortcutEnabled,
  setAppleShortcutEnabled,
} from "../lib/apple-reminders";

const SECTION_TITLE_CLASS =
  "mb-3 text-[13px] font-semibold text-muted";
const BODY_CLASS = "text-[13px] leading-relaxed text-muted";
const KEY_CLASS = "font-mono text-[12px] text-ink";

const steps = [
  <>
    Open the Shortcuts app on your iPhone or Mac and create a new shortcut named{" "}
    <span className={KEY_CLASS}>{APPLE_SHORTCUT_NAME}</span>, spelled exactly like this.
  </>,
  <>
    Add <b className="font-medium text-ink">Get Dictionary from Input</b> and set its input to{" "}
    <b className="font-medium text-ink">Shortcut Input</b>.
  </>,
  <>
    Add three <b className="font-medium text-ink">Get Value for Key</b> actions. In each, type the key as
    plain text (<span className={KEY_CLASS}>title</span>, <span className={KEY_CLASS}>notes</span> and{" "}
    <span className={KEY_CLASS}>due</span>), not a variable, and set "in" to the{" "}
    <b className="font-medium text-ink">Dictionary</b> from step 2.
  </>,
  <>
    Add <b className="font-medium text-ink">If</b> <span className={KEY_CLASS}>due</span> has any value.
    Inside it, add <b className="font-medium text-ink">Add New Reminder</b> with the title, turn on its
    alert, set the date to <span className={KEY_CLASS}>due</span>, and put{" "}
    <span className={KEY_CLASS}>notes</span> in Notes. Under Otherwise, add another Add New Reminder
    with just the title and notes. Backlog tasks have no date and take this path.
  </>,
  <>
    Open the shortcut's details and turn on <b className="font-medium text-ink">Show in Share Sheet</b>{" "}
    with <b className="font-medium text-ink">Text</b> as the input type, so it can receive tasks from Weekly.
  </>,
];

export default function AppleRemindersSetup() {
  const open = useStore((s) => s.appleRemindersSetupOpen);
  const close = useStore((s) => s.closeAppleRemindersSetup);
  // Mounting only while open makes the toggle read storage fresh each time.
  return open ? <SetupDialog close={close} /> : null;
}

function SetupDialog({ close }: { close: () => void }) {
  const [shortcutEnabled, setShortcutEnabled] = useState(isAppleShortcutEnabled);

  const toggleShortcut = (enabled: boolean) => {
    setAppleShortcutEnabled(enabled);
    setShortcutEnabled(enabled);
  };

  const sendTest = () => {
    window.location.href = buildShortcutUrl(
      buildReminderPayload({
        title: "Weekly test reminder",
        note: "Sent from Weekly to check the Shortcut.",
        date: toLocalDateKey(new Date()),
        due_time: null,
      }),
    );
  };

  return (
    <Dialog open onClose={close} size="lg" title="Apple Reminders">
      <p className={BODY_CLASS}>
        Open a task and choose <b className="font-medium text-ink">Apple Reminders</b> to turn it
        into a reminder on your iPhone, iPad or Mac.
      </p>

      <section className="mt-2">
        <h3 className={SECTION_TITLE_CLASS}>Without setup</h3>
        <p className={BODY_CLASS}>
          Weekly opens the share sheet and you pick Reminders. You get the task title only, with no date.
          This works in Safari; other browsers on a Mac may not offer it.
        </p>
      </section>

      <section className="mt-2">
        <h3 className={SECTION_TITLE_CLASS}>With a Shortcut: title, due date and notes</h3>
        <p className={`${BODY_CLASS} mb-3`}>
          Build this once. Shortcuts syncs through iCloud, so it then works on all your Apple devices. The
          reminder is due at the task's reminder time, or 09:00 on its day if it has none.
        </p>
        <ol className="space-y-2 list-decimal pl-5 marker:text-faint marker:font-mono marker:text-[12px]">
          {steps.map((step, index) => (
            <li key={index} className={BODY_CLASS}>
              {step}
            </li>
          ))}
        </ol>

        <label className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-rule bg-bg/40 px-4 py-3">
          <span className="text-[14px] font-medium text-ink">Use my Shortcut on this device</span>
          <input
            type="checkbox"
            checked={shortcutEnabled}
            onChange={(e) => toggleShortcut(e.target.checked)}
            className="h-5 w-5 accent-[var(--ink)]"
          />
        </label>
        <Button fullWidth className="mt-3" onClick={sendTest}>Send a test reminder</Button>
        <p className="mt-2 text-[12px] leading-relaxed text-faint">
          The first time, your device asks whether Weekly may open Shortcuts. If nothing happens, check
          that the Shortcut's name matches exactly.
        </p>
      </section>
    </Dialog>
  );
}
