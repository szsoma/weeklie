import type { ReactNode } from 'react'

type IconProps = { className?: string }

function Stroke({ className = 'size-4', width = 2.2, children }: IconProps & { width?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

export const CloseIcon = (props: IconProps) => <Stroke {...props}><path d="M18 6L6 18M6 6l12 12" /></Stroke>
export const PlusIcon = (props: IconProps) => <Stroke {...props}><path d="M12 5v14M5 12h14" /></Stroke>
export const CheckIcon = (props: IconProps) => <Stroke width={3.4} {...props}><path d="M5 12.5l4.5 4.5L19 7.5" /></Stroke>
export const ChevronLeftIcon = (props: IconProps) => <Stroke {...props}><path d="M15 6l-6 6 6 6" /></Stroke>
export const ChevronRightIcon = (props: IconProps) => <Stroke {...props}><path d="M9 6l6 6-6 6" /></Stroke>
export const BellIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 003.4 0" />
  </Stroke>
)
export const RepeatIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4" />
    <path d="M21 13v2a3 3 0 01-3 3H3" />
  </Stroke>
)
export const NoteIcon = (props: IconProps) => <Stroke {...props}><path d="M5 7h14M5 12h14M5 17h9" /></Stroke>
export const CalendarIcon = (props: IconProps) => (
  <Stroke {...props}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Stroke>
)

export function MoreIcon({ className = 'size-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  )
}
