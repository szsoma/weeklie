import { useEffect, useRef, useState } from 'react'
import type { ToastAction } from '../store'
import { CloseIcon } from './icons'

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
      data-toast
      // Above the input bar, within reach of a thumb. The board has free space
      // at the top, where it covers neither task details nor the day list.
      className={`fixed bottom-[calc(env(safe-area-inset-bottom,0px)+6rem)] left-1/2 z-[65] lg:top-5 lg:bottom-auto flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1 rounded-2xl bg-ink py-1 pr-1 pl-4 text-bg shadow-[var(--shadow)] transition-opacity ${visible ? 'opacity-100' : 'opacity-0'}`}
    >
      <span className="line-clamp-2 text-[14px]">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run()
            onDismissRef.current()
          }}
          className="h-11 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap text-toast-accent hover:bg-bg/10 lg:h-9"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismissRef.current()}
        aria-label="Dismiss"
        className="grid size-11 flex-none place-items-center rounded-xl text-toast-muted hover:bg-bg/10 hover:text-bg lg:size-9"
      >
        <CloseIcon />
      </button>
    </div>
  )
}
