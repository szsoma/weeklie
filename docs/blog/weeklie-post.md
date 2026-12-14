# Weeklie: my week, on one quiet page

![Weeklie cover](./weeklie-cover.png)

My weeks used to start with good intentions and end in ambiguity. Tasks scattered across Slack, notes and email; the week happened to me; and unfinished things accumulated on lists that never shrank, quietly making me feel behind.

Weeklie is the small app I built to fix that: one calm, paper-coloured screen, Monday to Sunday plus a backlog. No dashboards, no setup wizard, no streak to protect.

## The rhythm

I set a week intention, copy over what I didn't finish last week, and let recurring habits generate their own copies. During the week I drag tasks between days, press `T` to see just today, and hit `Cmd/Ctrl+K` to capture a stray thought onto the right day. A due time can fire a notification with a "Mark done" action.

On Friday I review. Nothing is scored: I see what got done, and tasks that slipped three or more times get a gentle "Still relevant?" nudge. I do them or let them go — the list is allowed to end.

## What's under the hood

React 19 and TypeScript on Vite, with Tailwind CSS v4 semantic tokens that follow the system light/dark theme over a near-white `#fffdfc` paper grain. Zustand holds state; `@dnd-kit` handles drag-and-drop, persisting fractional order values so a drop between two tasks sticks. Supabase stores the planner behind a PIN-based device unlock, with each device remembering its own session. A `vite-plugin-pwa` service worker makes it installable and bridges notification taps. The Notifications and Web Audio APIs handle reminders and quiet chimes; `date-fns` does the week math.

It isn't a productivity system. It's seven columns, a backlog, and a way to close the week — so I can feel done by Friday instead of merely busy.
