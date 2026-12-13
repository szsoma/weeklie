import { useEffect, useRef, useState } from 'react'
import type { ToastAction } from '../store'

type Props = {
  message: string
  action?: ToastAction
  onDismiss: () => void
  duration?: number
}

export default function Toast({ message, action, onDismiss, duration = 5000 }: Props) {
  const [visible, setVisible] = useState(true)
  // Read through a ref so a parent re-render (a new callback identity) does
  // not restart the timer and keep the toast on screen indefinitely.
  const onDismissRef = useRef(onDismiss)
  useEffect(() => {
    onDismissRef.current = onDismiss
  })

  useEffect(() => {
    let fadeTimer: number | undefined
    const timer = window.setTimeout(() => {
      setVisible(false)
      fadeTimer = window.setTimeout(() => onDismissRef.current(), 300)
    }, duration)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(fadeTimer)
    }
  }, [duration])

  return (
    <div
      role="status"
      // Sits above the floating nav pill (16px inset + 64px tall) with a gap.
      className={`fixed bottom-[calc(env(safe-area-inset-bottom,0px)+6.5rem)] left-1/2 -translate-x-1/2 max-w-[calc(100vw-2rem)] bg-ink text-bg pl-4 pr-1.5 py-1.5 rounded-full shadow-lg z-[65] flex items-center gap-2 transition-opacity ${visible ? 'opacity-100' : 'opacity-0'}`}
    >
      <span className="text-[14px] truncate">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run()
            onDismissRef.current()
          }}
          className="rounded-full px-2 py-1 font-mono text-[12px] uppercase underline underline-offset-2 whitespace-nowrap hover:bg-bg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg/20"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismissRef.current()}
        aria-label="Dismiss"
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full text-bg/70 hover:bg-bg/10 hover:text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg/20"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}
