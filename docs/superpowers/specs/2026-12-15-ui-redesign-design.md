# UI redesign: week board on desktop, week list on phone

**Status:** approved and built
**Prototype:** `docs/design/ui-concepts/chosen.html` (open in a browser). Where the prototype and this spec differ, this spec wins.
**Branch:** `design/ui-redesign`

## Goal

Someone opening Weekly should know what to do next without choosing a mode, a view or a destination first. Planning keeps the app's main strength: the whole week on one screen.

## Decisions already made

| Topic | Decision |
|---|---|
| Phone | One scrolling list for the week, today first |
| Desktop | All seven days on one screen, Saturday stacked above Sunday |
| Backlog on desktop | A button beside the input that opens a popover |
| Adding tasks | One bar at the bottom of every screen |
| Colors | The task colors become one "important" mark |
| Unfinished tasks | They wait for a decision instead of moving by themselves |
| Look | Calm: small day labels, a thin green outline on today, light input bar. A bolder version was tried and dropped |

## Layout

The board shows at 1024 px and wider. Below that, the phone list shows, centered at a maximum of 680 px. Today's 768 px switch would leave columns about 120 px wide on a tablet. Only one layout is mounted at a time, as now.

### Desktop board

- **Header:** date range, week number, previous and next arrows, **Wrap up**, and a ⋯ menu. **This week** appears next to the arrows only when another week is showing.
- **Columns:** Monday to Friday, then one column with Saturday above Sunday at equal heights. The column containing today is 1.45 times as wide. Each day scrolls on its own.
- **Day header:** weekday, date number, and a **+** that points the input bar at that day. Past days have no **+**.
- **Past days:** quieter colors, finished tasks shown directly.
- **Dock:** the Backlog button with its count, then the input bar.

### Phone list

From top to bottom:

1. Header with the week title, arrows and ⋯ menu.
2. "Earlier this week", collapsed, with a count of finished tasks.
3. Today, starting with unfinished tasks from earlier.
4. The remaining days. An empty day is a single line with **+ Add**.
5. A "Wrap up the week" card at the end of Sunday.
6. Backlog, which can be collapsed.

When another week is showing, there is no Today section. All seven days are listed in order, and the title becomes "Week 52".

## Behavior

### Input bar

Plain words set the day and time. The result shows in a chip before saving, and on desktop the matching day lights up.

- **Days:** today, tomorrow, weekday names and their short forms, next week, backlog, later, someday.
- **Times:** `7am`, `3pm`, `15:30`, `at 9`, plus every `@` form that works today, such as `@12:00` and `@noon`.
- **Where words count:** words without `@` count only at the start or end of the text. "Call Anna fri 3pm" works, and "buy sat nav" stays as typed. `@` times work anywhere, as now.
- **Never empties the title:** if removing the words would leave nothing, they stay as the title.
- **Undoing a match:** matched words are highlighted, and the chip has an × that keeps them as plain text until the bar is cleared. This covers cases like "plan next week".
- **Weekday meaning:** in the current or a past week, a weekday means its next occurrence, with today counting. In a future week, it means that week's day. "Next week" means Monday of the week after the current one.
- **Default destination:** today when the current week is showing, otherwise the backlog. The backlog is also the default while its popover is open. **+** on a day overrides this for one task.
- **Choosing by hand:** clicking the chip lists the days and Backlog.
- New tasks go to the end of their day. A toast confirms with **Undo**.
- If saving fails, the text returns to the bar with an error message.

The bar replaces the quick capture dialog and the "Add task…" line in every column.

### Unfinished tasks from earlier

Automatic rollover is removed. At the top of today, a group lists every unfinished task dated before today, most often moved first.

| Button | Result |
|---|---|
| Today | Moves to today and adds one to its moved count |
| Backlog | Moves to the backlog |
| × | Deletes, with Undo |
| All to today | Applies Today to the whole group |

- Missed occurrences of repeating tasks are never listed, because the app already creates the next one. They stay on their own day, unfinished. This matches today's rule.
- The group waits until the app knows which tasks repeat. If that lookup fails, the group stays hidden and is retried on the next load, so a repeating task is never listed by mistake.
- A listed task appears only in this group while the current week is showing. In a past week, it appears on its original day.
- Tasks moved three or more times show "still needed?".
- **Changed consequence:** an undecided task is not dated today, so its reminder does not fire until **Today** is pressed.

### Tasks

- **Check off:** the task stays in place, struck through, for about a second, then folds into "N done". This replaces Hide done.
- **Order:** manual order stays. A time does not reorder the list. (The prototype sorts by time, which is a simplification.)
- **Details:** clicking a task opens title, note, day, time, repeat, important and delete. They open in place on phone and in the backlog, and beside the task on the desktop board. Changes save immediately.
- **Day:** the visible week's remaining days, Next week, Backlog, and a date picker for anything further away.
- **Time:** None, 9:00, 12:00, 17:00, or any other time. Setting one asks for notification permission, as now.
- **Repeat:** Never, Daily, Weekdays, Weekly and Monthly are visible. **More** holds Weekends, Biweekly, Yearly and Custom, so no option is lost.
- **Apple Reminders:** stays in the details on Apple devices.
- **Delete:** the button deletes at once with Undo. Backspace and clearing a title still ask first, as now.

### Important

One orange dot replaces the colors. It uses the existing `color` field: `red` means important. Marking writes `red`, and unmarking clears the field.

Existing orange, yellow and green tasks keep their stored value but show no mark, so nothing is deleted and the change can be reversed.

### Backlog on desktop

- The popover has a Find box, the list, and finished tasks folded at the end.
- It closes with the button, Escape, or a click elsewhere.
- Dragging inside it reorders the backlog. Once a drag leaves it, the popover fades so every day can be reached.
- Dropping a task on the button sends it to the backlog.

### Drag and drop

Tasks can be dragged between days, within a day, and to or from the backlog. Phone keeps the long press. In the current week, past days do not accept drops, because the task would go straight to the unfinished group.

### Wrap up

Available at any time. It replaces both Review and Copy last week.

- **Progress:** finished tasks out of the week's total, and the review streak.
- **Still open:** unfinished, non-repeating tasks dated up to today, or up to Sunday for a past week. Days still ahead are not listed.
- **Choices:** Next week, Backlog or ×. Next week keeps the weekday, so Monday does not fill up, and adds one to the moved count. If that date has already passed, the task goes to today.
- **Reflection:** the existing free-text field.
- **Saving:** "Save and plan next week" saves and opens the next week. "Save" only saves.
- The totals are fixed when wrap-up opens. Otherwise, moving unfinished tasks away would turn "4 of 9" into "4 of 4".

### Keyboard

| Key | Action |
|---|---|
| N or Cmd/Ctrl + K | Go to the input bar |
| B | Open or close the backlog |
| / | Open the backlog and go to Find |
| T | Go to today |
| ? | Show shortcuts |
| Escape | Close whatever is open |

Arrow keys, Shift + arrows, Space, Enter and Backspace on a focused task keep working as now. Saturday and Sunday count as two separate days for the arrow keys. **B** does nothing on the phone layout, where `/` scrolls to the backlog.

## Look

- **Font:** Geist replaces Google Sans. Numbers use fixed-width figures.
- **Green** means now, done or selected target. It is used for text, outlines and finished checkboxes, never for large areas.
- **Orange** means needs attention: important, or still open from earlier.
- The input bar is a floating surface like the backlog button. Only toasts are inverted.
- The paper grain is removed.
- System, light and dark themes stay.

| Token | Light | Dark |
|---|---|---|
| Background | `#F5F5F3` | `#0E1012` |
| Surface | `#FFFFFF` | `#171A1D` |
| Text | `#15171A` | `#ECEEF0` |
| Secondary text | `#5C626C` | `#A2A8B1` |
| Faint text | `#676B71` | `#8D96A3` |
| Green | `#0B7A5D` | `#38D3A3` |
| Green background | `#E1F3EC` | `#11322A` |
| Orange | `#AD551A` | `#F0A262` |
| Orange background | `#FBF1E8` | `#2A1F16` |

Text has at least 4.5:1 contrast. Today is also labelled in words, and important has a text label for screen readers, so neither relies on color alone. Touch targets are at least 44 px on phone. Reduced motion is respected.

## What goes away

Focus mode, Hide done, Copy last week, automatic rollover, the quick capture dialog, per-column add lines, the phone's bottom menu pill, the centered task settings window, and the color picker.

Everything in today's menu stays in ⋯: About, Theme, Features, Keyboard shortcuts, Apple Reminders and Forget this device. The logo moves there too. The Features page and README are updated to match. The unlock, About and Features screens get the new colors and font, with no layout change.

## Code structure

No database change is needed.

**New logic in `src/lib/`, each with its own tests:**

| File | Job |
|---|---|
| `capture-parse.ts` | Text and context in; title, date, time and matched ranges out. Builds on `due-time-token.ts` |
| `open-earlier.ts` | Which tasks are waiting for a decision |
| `week-sections.ts` | What each day shows for a given week and today |
| `wrap-up.ts` | The still-open list and next-week dates |

**New components:** `WeekBoard`, `WeekFlow`, `DaySection`, `OpenEarlier`, `CaptureBar`, `BacklogPopover`, `TaskDetails`, `WrapUp`.

**Reworked:** `TaskRow` shrinks to the row itself, since details move out of its 698 lines. `App`, `WeekHeader` and `AppMenu` are simplified.

**Removed:** `WeekGrid`, `DayColumn`, `BacklogPanel`, `NewTaskLine`, `QuickCaptureDialog`, `FloatingNav`, `ReviewScreen`, `useRollover`, `useHideOnScroll`.

**Store:** `rolloverTasks` becomes an action on chosen tasks and a target date. It still records the `rolled-over` event, so review history and counts stay correct. The set of repeating task ids is loaded into state. `hideDone`, `todayFocusActive`, quick capture and `copyLastWeekTasks` are removed.

## Testing

- **Logic:** unit tests for each new `src/lib` file. These include the false matches above, week and year boundaries, today falling on Saturday or Sunday, repeating tasks, and an empty week.
- **Existing tests:** 15 test files read source text directly. Those describing removed UI are replaced with tests of the new behavior. Tests for habits, sign-in, database and reminders must pass unchanged.
- **In the browser:** the demo at 390, 820, 1024, 1280 and 1600 px, in light and dark, with real drags and keyboard only.
- **Demo data:** gains an unfinished task from yesterday, so the new group can be seen.
- **Gate:** `npm run test:all` and `npm run build` pass.

## Risks

- **Undecided tasks can be ignored.** If the group grows, it pushes today's list down. It shows five at first on the list and two on the board, where five filled the column in testing, with a "Show all" link.
- **Wrong word matches.** Highlighting and × make them visible and reversible, but this needs real use to judge.
- **Busy weekends.** Saturday and Sunday each have half the height and will scroll sooner.

## Not included

Languages other than English in the input bar, week sharing, calendar sync, and changes to sign-in, habits or reminders beyond those described above. One exception: a repeating task no longer creates a second copy on its own day.
