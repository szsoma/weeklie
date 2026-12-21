import { useEffect, useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { fetchFeed, readFeed } from '../lib/calendar-client'
import type { CalendarEvent } from '../lib/calendar-feed'
import { readFeedUrl } from '../lib/calendar-settings'
import { isDemoMode } from '../lib/supabase'
import { useStore } from '../store'

const REFRESH_MS = 15 * 60 * 1000

type EventsByDay = ReadonlyMap<string, CalendarEvent[]>
const NONE: EventsByDay = new Map()

/** Events from the linked calendar by day key, for the week and its neighbours. Empty when no calendar is linked. */
export function useCalendarEvents(weekStart: Date): EventsByDay {
  const [feedUrl, setFeedUrl] = useState(readFeedUrl)
  // Both kept with their link, so a changed link never shows the old calendar.
  const [feed, setFeed] = useState<{ url: string; text: string } | null>(null)
  const [shown, setShown] = useState<{ url: string; byDay: EventsByDay } | null>(null)
  const showToast = useStore((s) => s.showToast)
  const unreadable = useRef<typeof feed>(null)

  useEffect(() => {
    const onChange = () => setFeedUrl(readFeedUrl())
    window.addEventListener('calendar-feed-changed', onChange)
    return () => window.removeEventListener('calendar-feed-changed', onChange)
  }, [])

  useEffect(() => {
    if (isDemoMode || !feedUrl) return
    let cancelled = false
    const refresh = () => fetchFeed(feedUrl).then((text) => { if (!cancelled) setFeed({ url: feedUrl, text }) })
    const load = () => {
      refresh().catch((error: Error) => {
        console.error('Calendar feed failed', error)
        // Without a word, a busy day would look free.
        if (!cancelled) showToast(error.message, { label: 'Retry', run: load })
      })
    }
    load()
    // A refresh that fails keeps the last events on screen.
    const interval = window.setInterval(() => {
      refresh().catch((error) => console.error('Calendar refresh failed', error))
    }, REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [feedUrl, showToast])

  useEffect(() => {
    if (!feed || feed.url !== feedUrl) return
    let cancelled = false
    // The weeks beside this one too, so stepping to them shows no gap.
    readFeed(feed.text, addDays(weekStart, -7), addDays(weekStart, 14))
      .then((events) => {
        if (cancelled) return
        const byDay = new Map<string, CalendarEvent[]>()
        for (const event of events) byDay.set(event.dateKey, [...(byDay.get(event.dateKey) ?? []), event])
        setShown({ url: feed.url, byDay })
      })
      .catch((error: Error) => {
        if (cancelled) return
        console.error('Calendar feed could not be read', error)
        // Once per download, not for every week looked at.
        if (unreadable.current !== feed) showToast(error.message)
        unreadable.current = feed
      })
    return () => { cancelled = true }
  }, [feed, feedUrl, weekStart, showToast])

  return shown && shown.url === feedUrl ? shown.byDay : NONE
}
