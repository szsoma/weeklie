import { useState } from 'react'
import { fetchFeed, forgetFeed } from '../lib/calendar-client'
import { looksLikeFeedUrl, readFeedUrl, writeFeedUrl } from '../lib/calendar-settings'
import { useStore } from '../store'
import { Button, Dialog, Field, Input } from '../ui'

const HOW_TO: [name: string, steps: string][] = [
  ['Google Calendar', 'On a computer, open Google Calendar settings, pick your calendar under “Settings for my calendars”, then copy “Secret address in iCal format”.'],
  ['Apple Calendar (iCloud)', 'In the Calendar app, Control-click the calendar, choose Share Calendar, turn on Public Calendar and copy the link.'],
  ['Outlook', 'In Outlook on the web, open Settings → Calendar → Shared calendars, publish a calendar and copy the ICS link.'],
]

/** Links one calendar by its .ics address. Its events show beside tasks; Weekly never changes them. */
export default function CalendarSetup() {
  const open = useStore((s) => s.calendarSetupOpen)
  return open ? <CalendarSetupDialog /> : null
}

function CalendarSetupDialog() {
  const setOpen = useStore((s) => s.setCalendarSetupOpen)
  const showToast = useStore((s) => s.showToast)
  const linked = readFeedUrl()
  const [url, setUrl] = useState(linked)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = () => setOpen(false)

  const save = async () => {
    const next = url.trim()
    if (!looksLikeFeedUrl(next)) {
      setError('Paste a link that starts with https:// or webcal://.')
      return
    }
    setChecking(true)
    setError(null)
    try {
      const text = await fetchFeed(next, { fresh: true })
      const { eventsInRange } = await import('../lib/calendar-feed')
      eventsInRange(text, new Date(), new Date())
    } catch (caught) {
      setChecking(false)
      setError(caught instanceof Error ? caught.message : "Couldn't read that calendar.")
      return
    }
    setChecking(false)
    writeFeedUrl(next)
    showToast('Calendar linked')
    close()
  }

  const remove = () => {
    forgetFeed()
    writeFeedUrl('')
    showToast('Calendar removed')
    close()
  }

  return (
    <Dialog
      open
      onClose={close}
      onSubmit={() => { void save() }}
      busy={checking}
      size="md"
      title="Show your calendar"
      description="Meetings and events appear above each day's tasks. Weekly only reads them, and never changes your calendar."
      footer={<>
        {linked && <Button onClick={remove} disabled={checking} className="mr-auto">Remove</Button>}
        <Button onClick={close} disabled={checking}>Cancel</Button>
        <Button type="submit" variant="primary" loading={checking}>{linked ? 'Save' : 'Link calendar'}</Button>
      </>}
    >
      <Field
        label="Calendar link (.ics)"
        hint="The link stays on this device. Link it again on your other devices."
        error={error ?? undefined}
      >
        <Input
          autoFocus
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          name="calendar-url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
        />
      </Field>
      <div className="grid gap-1">
        {HOW_TO.map(([name, steps]) => (
          <details key={name} className="rounded-xl px-3 py-2 ring-1 ring-rule">
            <summary className="cursor-pointer text-[14px] font-medium">Where to find it in {name}</summary>
            <p className="pt-1.5 text-[14px] text-muted">{steps}</p>
          </details>
        ))}
      </div>
      <p className="text-[13px] text-muted">
        Treat a secret calendar link like a password. Anyone who has it can see your events.
      </p>
    </Dialog>
  )
}
