/// <reference lib="webworker" />
// Reads a calendar feed away from the page. A large feed takes a moment, and a
// repeat rule that matches nothing never finishes; a worker can be stopped.
import { parseFeed, type CalendarEvent, type ReadFeed } from './calendar-feed'

declare const self: DedicatedWorkerGlobalScope

/** Only the first request carries the feed; later ones ask for other days of it. */
export type FeedRequest = { id: number; text?: string; from: Date; to: Date }
/** No events (null) means the feed could not be read. */
export type FeedReply = { id: number; events: CalendarEvent[] | null }

let read: ReadFeed | null = null

self.onmessage = ({ data }: MessageEvent<FeedRequest>) => {
  let events: CalendarEvent[] | null = null
  try {
    if (data.text !== undefined) read = parseFeed(data.text)
    events = read && read(data.from, data.to)
  } catch (error) {
    console.error('Calendar feed could not be read', error)
  }
  self.postMessage({ id: data.id, events } satisfies FeedReply)
}
