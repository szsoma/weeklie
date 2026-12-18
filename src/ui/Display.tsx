import type { ComponentPropsWithRef, ElementType, ReactNode } from 'react'
import { cn } from './cn'
import {
  BADGE_TONES, DOT_TONES, FLOATING_CLASS, HEADING_SIZES, SECTION_LABEL_CLASS,
  type HeadingSize, type Tone,
} from './styles'

type HeadingProps = ComponentPropsWithRef<'h2'> & {
  /** The outline level: h1 to h4. Pick it by structure, the size by looks. */
  level?: 1 | 2 | 3 | 4
  size?: HeadingSize
}

export function Heading({ level = 2, size = 'section', className, ...rest }: HeadingProps) {
  const Tag = `h${level}` as ElementType
  return <Tag className={cn(HEADING_SIZES[size], className)} {...rest} />
}

export function SectionLabel({ className, ...rest }: ComponentPropsWithRef<'p'>) {
  return <p className={cn(SECTION_LABEL_CLASS, className)} {...rest} />
}

type BadgeProps = ComponentPropsWithRef<'span'> & { tone?: Tone; icon?: ReactNode }

/** A short status word: "Done", "Moved 3×", "New". Not clickable. */
export function Badge({ tone = 'neutral', icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-full px-2 text-[12px] font-semibold whitespace-nowrap tabular-nums',
        BADGE_TONES[tone],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </span>
  )
}

type DotProps = { tone?: Tone; className?: string; /** Read as a tooltip and by screen readers. */ label?: string }

/** A colored mark, like the one for important tasks. */
export function Dot({ tone = 'warn', className, label }: DotProps) {
  return (
    <span
      title={label}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('inline-block size-2 flex-none rounded-full', DOT_TONES[tone], className)}
    />
  )
}

/** A key on the keyboard: <Kbd>⌘</Kbd><Kbd>K</Kbd>. */
export function Kbd({ className, ...rest }: ComponentPropsWithRef<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-sans text-[12px] font-medium text-muted ring-1 ring-rule-strong ring-inset',
        className,
      )}
      {...rest}
    />
  )
}

export function Divider({ vertical = false, className }: { vertical?: boolean; className?: string }) {
  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn(vertical ? 'w-px self-stretch' : 'h-px w-full', 'flex-none bg-rule', className)}
    />
  )
}

type SurfaceProps = ComponentPropsWithRef<'div'> & {
  /** flat: a card on the page. floating: above the page, with a shadow. */
  elevation?: 'flat' | 'floating'
}

export function Surface({ elevation = 'flat', className, ...rest }: SurfaceProps) {
  return (
    <div
      className={cn(elevation === 'floating' ? FLOATING_CLASS : 'rounded-2xl bg-surface ring-1 ring-rule ring-inset', className)}
      {...rest}
    />
  )
}

type EmptyStateProps = { title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }

/** What a list shows with nothing in it: say why it is empty and what to do. */
export function EmptyState({ title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('grid justify-items-center gap-2 px-6 py-10 text-center', className)}>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {children && <p className="max-w-xs text-[14px] text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
