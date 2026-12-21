import { SHORTCUTS } from "../lib/shortcuts";
import { useStore } from "../store";
import { Dialog } from "../ui";

export default function KeyboardShortcutsDialog() {
  const open = useStore((s) => s.keyboardHelpOpen);
  const close = useStore((s) => s.closeKeyboardHelp);

  return (
    <Dialog open={open} onClose={close} title="Keyboard shortcuts">
      <dl>
        {SHORTCUTS.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 border-b border-rule py-2 last:border-b-0">
            <dt className="text-[14px] text-muted">{label}</dt>
            <dd className="text-right text-[13px] font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
