// Kept apart from calendar-feed.ts so the iCalendar parser loads only for people who link a calendar.

const FEED_KEY = 'weeklie.calendarFeed'

/** The feed link stays on this device only: it is a private address. */
export function readFeedUrl(): string {
  try { return localStorage.getItem(FEED_KEY) ?? '' } catch { return '' }
}

export function writeFeedUrl(url: string) {
  try {
    if (url) localStorage.setItem(FEED_KEY, url)
    else localStorage.removeItem(FEED_KEY)
  } catch { /* storage unavailable: the link lasts until reload */ }
  window.dispatchEvent(new Event('calendar-feed-changed'))
}

/** True for links that could be a feed; the server makes the real check. */
export function looksLikeFeedUrl(url: string): boolean {
  return /^(https|webcals?):\/\/[^\s/]+\.[^\s]+$/i.test(url.trim())
}
