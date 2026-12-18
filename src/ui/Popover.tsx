import {
  useEffect, useId, useRef, useState,
  type ComponentPropsWithRef, type KeyboardEvent, type ReactElement, type ReactNode, type Ref,
} from 'react'
import { cn } from './cn'
import { PopoverContext, usePopover } from './contexts'
import { Kbd } from './Display'
import { FLOATING_CLASS, LAYER, MENU_ITEM_CLASS } from './styles'

export type PopoverTriggerProps = {
  ref: Ref<HTMLButtonElement>
  onClick: () => void
  'aria-expanded': boolean
  'aria-controls': string
  'aria-haspopup': 'true'
}

type PopoverProps = {
  /** Renders the button that opens it; spread the props onto it. */
  trigger: (props: PopoverTriggerProps) => ReactElement
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'start' | 'end'
  side?: 'bottom' | 'top'
  /** Panel width and padding. */
  className?: string
  /** Controlled use; leave both out and it keeps its own state. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * A panel that opens from a button: menus, pickers, small forms.
 * Closes on Escape (focus goes back to the button) and on a click outside.
 * Up and down arrows move between its buttons and links.
 */
export function Popover({
  trigger, children, align = 'end', side = 'bottom', className = 'w-72 p-1.5',
  open: openProp, onOpenChange,
}: PopoverProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }
  const close = () => setOpen(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
      triggerRef.current?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const panel = document.getElementById(panelId)
    if (!panel) return
    const items = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'))
    if (items.length === 0) return
    event.preventDefault()
    const index = items.indexOf(document.activeElement as HTMLElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = index === -1 ? (step === 1 ? 0 : items.length - 1) : (index + step + items.length) % items.length
    items[next].focus()
  }

  return (
    <PopoverContext.Provider value={{ close }}>
      <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
        {trigger({
          ref: triggerRef,
          onClick: () => setOpen(!open),
          'aria-expanded': open,
          'aria-controls': panelId,
          'aria-haspopup': 'true',
        })}
        {open && (
          <div
            id={panelId}
            className={cn(
              'absolute',
              LAYER.popover,
              FLOATING_CLASS,
              side === 'bottom' ? 'top-full mt-1' : 'bottom-full mb-1',
              align === 'end' ? 'right-0' : 'left-0',
              className,
            )}
          >
            {typeof children === 'function' ? children(close) : children}
          </div>
        )}
      </div>
    </PopoverContext.Provider>
  )
}

type MenuItemProps = ComponentPropsWithRef<'button'> & {
  icon?: ReactNode
  /** A keyboard shortcut shown on the right, as in "N" or "⌘K". */
  shortcut?: string
  /** For actions that delete or can't be undone. */
  danger?: boolean
  /** Keep the popover open after a click, e.g. for a toggle. */
  keepOpen?: boolean
}

/** A row in a <Popover>. Closes the popover after it runs. */
export function MenuItem({
  icon, shortcut, danger, keepOpen, onClick, className, children, type = 'button', ...rest
}: MenuItemProps) {
  const popover = usePopover()
  return (
    <button
      type={type}
      onClick={(event) => {
        onClick?.(event)
        if (!keepOpen && !event.defaultPrevented) popover?.close()
      }}
      className={cn(MENU_ITEM_CLASS, danger && 'text-danger', className)}
      {...rest}
    >
      {icon && <span className="grid size-5 flex-none place-items-center text-muted">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {shortcut && <Kbd className="ml-auto">{shortcut}</Kbd>}
    </button>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="mx-3 my-1.5 h-px bg-rule" />
}

/** A small heading above a group of menu items. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="px-3 pt-2 pb-1 text-[12px] font-semibold text-muted">{children}</p>
}
