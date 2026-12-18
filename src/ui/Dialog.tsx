import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from '../components/icons'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { IconButton } from './Button'
import { cn } from './cn'
import { LAYER } from './styles'

const WIDTHS = {
  sm: 'max-w-[26rem]',
  md: 'max-w-[32rem]',
  lg: 'max-w-[40rem]',
}

type DialogProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Buttons, right-aligned. Put the main action last. */
  footer?: ReactNode
  size?: keyof typeof WIDTHS
  /** While true, Escape, the backdrop and the close button do nothing (a request is running). */
  busy?: boolean
  /** Makes the panel a <form>: Enter submits, and a submit button in the footer works. */
  onSubmit?: () => void
  /** Hides the × in the corner, for dialogs that must be answered. */
  hideClose?: boolean
  /** For dialogs that open on top of another one. */
  stacked?: boolean
  className?: string
}

/**
 * A modal dialog. It traps focus, closes on Escape and on the backdrop,
 * locks page scroll and gives focus back to whatever opened it.
 */
export function Dialog({
  open, onClose, title, description, children, footer, size = 'sm', busy = false,
  onSubmit, hideClose = false, stacked = false, className,
}: DialogProps) {
  const panelRef = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  useFocusTrap(panelRef, open)

  // Read through refs so a new callback each render doesn't re-run the effects.
  const closeRef = useRef(onClose)
  const busyRef = useRef(busy)
  useEffect(() => {
    closeRef.current = onClose
    busyRef.current = busy
  })

  useEffect(() => {
    if (!open) return
    const returnTo = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    // autoFocus on a field wins; otherwise the panel takes focus.
    if (panel && !panel.contains(document.activeElement)) panel.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      returnTo?.focus?.()
    }
  }, [open])

  if (!open) return null

  const dismiss = () => {
    if (!busyRef.current) closeRef.current()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy) onSubmit?.()
  }

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-1.5 pt-1">
          <h2 id={titleId} className="text-[20px] leading-tight font-semibold tracking-tight">{title}</h2>
          {description && <p id={descriptionId} className="text-[15px] text-muted">{description}</p>}
        </div>
        {!hideClose && (
          <IconButton label="Close" size="sm" round disabled={busy} onClick={dismiss} className="-mt-1 -mr-2">
            <CloseIcon />
          </IconButton>
        )}
      </div>
      {children}
      {footer && <div className="flex flex-wrap justify-end gap-2 pt-1">{footer}</div>}
    </>
  )

  const panelProps = {
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': titleId,
    'aria-describedby': description ? descriptionId : undefined,
    'aria-busy': busy || undefined,
    tabIndex: -1,
    onMouseDown: (event: React.MouseEvent) => event.stopPropagation(),
    className: cn(
      'grid max-h-[calc(100dvh-2rem)] w-full gap-4 overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl outline-none',
      WIDTHS[size],
      className,
    ),
  } as const

  return createPortal(
    <div
      className={cn('fixed inset-0 grid place-items-center bg-black/40 p-4', stacked ? LAYER.dialogOver : LAYER.dialog)}
      onMouseDown={dismiss}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        dismiss()
      }}
    >
      {onSubmit ? (
        <form ref={(node) => { panelRef.current = node }} onSubmit={submit} {...panelProps}>{content}</form>
      ) : (
        <div ref={(node) => { panelRef.current = node }} {...panelProps}>{content}</div>
      )}
    </div>,
    document.body,
  )
}
