import type { ReactNode } from 'react'
import { CloseIcon } from '../components/icons'
import { cn } from './cn'

type ToastCardProps = {
  message: ReactNode
  action?: { label: string; run: () => void }
  onDismiss: () => void
  className?: string
}

/**
 * How a toast looks: inverted (ink behind, bg on top), one line of text,
 * an optional action such as Undo, and a close button.
 * Placement and timing belong to whoever shows it; see components/Toast.tsx.
 */
export function ToastCard({ message, action, onDismiss, className }: ToastCardProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex max-w-[calc(100vw-2rem)] items-center gap-1 rounded-2xl bg-ink py-1 pr-1 pl-4 text-bg shadow-[var(--shadow)]',
        className,
      )}
    >
      <span className="line-clamp-2 text-[14px]">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run()
            onDismiss()
          }}
          className="h-11 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap text-toast-accent hover:bg-bg/10 lg:h-9"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="grid size-11 flex-none place-items-center rounded-xl text-toast-muted hover:bg-bg/10 hover:text-bg lg:size-9"
      >
        <CloseIcon />
      </button>
    </div>
  )
}
