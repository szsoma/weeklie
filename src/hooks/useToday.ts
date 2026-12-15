import { useEffect, useState } from 'react'
import { formatDate } from '../dates'

const todayKey = () => formatDate(new Date())

/** Today's date key. Updates overnight, and when a sleeping tab wakes up. */
export function useToday(): string {
  const [today, setToday] = useState(todayKey)

  useEffect(() => {
    const refresh = () => setToday(todayKey())
    const timer = window.setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return today
}
