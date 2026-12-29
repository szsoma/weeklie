import { SHORTCUTS } from "../lib/shortcuts";
import { Dialog, Kbd } from "../ui";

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
        desc: "The bar at the bottom reads days and times as you type: “gym fri 7am”, “tomorrow pay rent”, “renew passport later”. Plain words count at the start or end; @fri, @tomorrow and @12:30 work anywhere.",
      },
      {
        name: "Always your choice",
        desc: "The bar shows where a task will go before you save it. Press the day to change it, or × to keep the words in the title. Changed your mind? Undo in the confirmation takes it back.",
      },
      {
        name: "Important and notes",
        desc: "A lone ! marks a task important: “invoice client !”. Anything after // becomes its note: “call Anna fri // ask about the invoice”.",
      },
      {
        name: "Tags",
        desc: "Add #words to group tasks: “homepage hero #acme”. Open a task and press its tag, or type /tag acme, to see only those tasks.",
      },
      {
        name: "Length",
        desc: "Add = and how long a task should take, anywhere in the text: “gym =0.5h”, “write report =1h30”, “call Anna =15m”. The length shows at the right of the task. Change it under Length in the task's details.",
      },
      {
        name: "Repeats as you type",
        desc: "End a task with “every weekday”, “every mon wed” or “every month” to repeat it.",
      },
      {
        name: "Paste a list",
        desc: "Paste several lines into the empty bar to add one task per line. Bullets and checkboxes are removed, and each line is read for its own day and time.",
      },
      {
        name: "Slash commands",
        desc: "Type / at the start of the bar for commands: /next week, /plan, /stats, /wrap up, /focus, /tag and more. Start with a space to add a task that begins with /.",
      },
    ],
  },
  {
    title: "Planning the week",
    items: [
      {
        name: "A focus for the week",
        desc: "One line for what matters most. Wrap up asks for next week's; change it any time under the week's title.",
      },
      {
        name: "Plan mode",
        desc: "Go through leftovers and the backlog one task at a time. Press 1 to 7 for a day, B for the backlog, X to let it go. Open it with P, the Plan button, or from wrap-up.",
      },
      {
        name: "Your calendar beside your tasks",
        desc: "Paste a calendar's .ics link under Show your calendar in the menu. Its events appear above each day's tasks. Weekly only reads them. Needs an account.",
      },
      {
        name: "The whole week at once",
        desc: "On a computer, every day is on one screen. On a phone, the week is one list: today, with earlier days above it while something there is unticked.",
      },
      {
        name: "Drag and drop",
        desc: "Move tasks between days, reorder them, or drop them on Backlog. On a phone, press and hold first.",
      },
      {
        name: "Backlog",
        desc: "A place for tasks without a day, with a Find box. Type “later” or “someday” at the end of a task to send it there.",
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
        name: "Unfinished tasks stay put",
        desc: "A task you don't tick stays on the day you planned it, and you can tick it later. Nothing moves by itself. Plan mode and wrap-up ask where leftovers should go.",
      },
      {
        name: "Task details",
        desc: "Open a task to change its note, day, time, length or repeat, to mark it important, or to duplicate it. On a selected task, E renames it and D duplicates it.",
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
        desc: "See how much you finished, send what is left to next week or the backlog, write a short note and choose next week's focus. Then plan the next week. Wrap up every week to keep your streak going.",
      },
    ],
  },
  {
    title: "Looking back",
    items: [
      {
        name: "Stats",
        desc: "Your last 12 weeks, the tasks that keep slipping, your best days, a year of finished tasks, and every focus and note you wrote. Open it from the menu or with /stats. Kept as counts per week, without task titles.",
      },
    ],
  },
  {
    title: "Your planner",
    items: [
      {
        name: "Try it first",
        desc: "The demo needs no account: 3 tasks a day, no printing, and everything stays in this browser. Reset demo data in the menu starts it over.",
      },
      {
        name: "Your account",
        desc: "Sign in with Google to keep your planner on every device. Delete account in the menu erases it and everything in it.",
      },
      {
        name: "Light or dark",
        desc: "Pick System, Light or Dark under Theme in the menu.",
      },
      {
        name: "Install it",
        desc: "Install Weekly from your browser to open it like an app, in its own window.",
      },
      {
        name: "Past weeks",
        desc: "Every week you planned or wrapped up, with what you aimed for, what got done and what you noted.",
      },
    ],
  },
];

export default function FeaturesScreen({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} size="lg" title="Features">
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.title}>
            <h3 className="mb-3 text-[13px] font-semibold text-muted">{group.title}</h3>
            <dl className="space-y-3">
              {group.items.map((item) => (
                <div key={item.name}>
                  <dt className="text-[14px] font-medium text-ink">{item.name}</dt>
                  <dd className="mt-0.5 text-[13px] leading-relaxed text-muted">{item.desc}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <section className="mt-2 border-t border-rule pt-5">
        <h3 className="mb-3 text-[13px] font-semibold text-muted">Keyboard shortcuts</h3>
        <dl className="space-y-1">
          {SHORTCUTS.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 border-b border-rule py-1.5">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className="text-right text-[13px] font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Shortcuts don't fire while typing. Press <Kbd>?</Kbd> anywhere to open this reference again.
        </p>
      </section>
    </Dialog>
  );
}
