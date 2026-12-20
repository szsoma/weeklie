import { useEffect, useMemo, useState } from 'react'
import { addDays } from 'date-fns'
import { fetchFeed } from '../lib/calendar-client'
import type { CalendarEvent } from '../lib/calendar-feed'
import { readFeedUrl } from '../lib/calendar-settings'
import { isDemoMode } from '../lib/supabase'

const REFRESH_MS = 15 * 60 * 1000
const NONE: ReadonlyMap<string, CalendarEvent[]> = new Map()

type Parser = typeof import('../lib/calendar-feed')

/** Events from the linked calendar for the week, by day key. Empty when no calendar is linked. */
export function useCalendarEvents(weekStart: Date): ReadonlyMap<string, CalendarEvent[]> {
  const [feedUrl, setFeedUrl] = useState(readFeedUrl)
  // Kept with its link, so a changed link never shows the old calendar.
  const [feed, setFeed] = useState<{ url: string; text: string } | null>(null)
  const [parser, setParser] = useState<Parser | null>(null)

  useEffect(() => {
    const onChange = () => setFeedUrl(readFeedUrl())
    window.addEventListener('calendar-feed-changed', onChange)
    return () => window.removeEventListener('calendar-feed-changed', onChange)
  }, [])

  useEffect(() => {
    if (isDemoMode || !feedUrl) return
    let cancelled = false
    void import('../lib/calendar-feed').then((module) => { if (!cancelled) setParser(module) })
    const load = () => {
      fetchFeed(feedUrl)
        .then((text) => { if (!cancelled) setFeed({ url: feedUrl, text }) })
        // Keeps the last events shown; the setup dialog reports errors.
        .catch((error) => console.error('Calendar feed failed', error))
    }
    load()
    const interval = window.setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [feedUrl])

  return useMemo(() => {
    if (!feed || feed.url !== feedUrl || isDemoMode || !parser) return NONE
    try {
      const byDay = new Map<string, CalendarEvent[]>()
      for (const event of parser.eventsInRange(feed.text, weekStart, addDays(weekStart, 7))) {
        byDay.set(event.dateKey, [...(byDay.get(event.dateKey) ?? []), event])
      }
      return byDay
    } catch (error) {
      console.error('Calendar feed could not be read', error)
      return NONE
    }
  }, [feed, feedUrl, parser, weekStart])
}
