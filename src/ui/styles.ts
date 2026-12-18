/*
  Class recipes for the UI kit. Components use them, and so can plain
  elements that cannot be a component, such as an <a> that looks like a button:

    <a href="/login" className={buttonClass({ size: 'md' })}>Sign in</a>

  Every recipe follows the same rules:
  - Touch first: 44px (h-11) on phones, tighter from lg (1024px) where a mouse is likely.
  - Colors come from the tokens in src/index.css only, so light and dark both work.
  - Hover tints are ink at 6% (hover:bg-ink/[0.06]); focus is the global accent outline.
*/
import { cn } from './cn.ts' // with the extension, so Node's tests can import this file

export type Size = 'sm' | 'md' | 'lg'
export type Tone = 'neutral' | 'accent' | 'warn' | 'danger'

// Buttons ----------------------------------------------------------------

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger'

const BUTTON_BASE =
  'inline-flex flex-none items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap select-none transition-[background-color,color,opacity] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50'

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-bg hover:opacity-85',
  secondary: 'text-ink ring-1 ring-rule-strong ring-inset hover:bg-ink/[0.06]',
  ghost: 'text-muted hover:bg-ink/[0.06] hover:text-ink',
  accent: 'bg-accent text-bg hover:opacity-85',
  danger: 'bg-danger text-bg hover:opacity-85',
}

export const BUTTON_SIZES: Record<Size, string> = {
  sm: 'h-11 px-3 text-[14px] lg:h-8 lg:text-[13px]',
  md: 'h-11 px-4 text-[15px] lg:h-9 lg:px-3.5 lg:text-[14px]',
  lg: 'h-12 px-5 text-[15px]',
}

export function buttonClass({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className,
}: { variant?: ButtonVariant; size?: Size; fullWidth?: boolean; className?: string } = {}): string {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], fullWidth && 'w-full', className)
}

export type IconButtonVariant = 'ghost' | 'secondary' | 'primary'

export const ICON_BUTTON_VARIANTS: Record<IconButtonVariant, string> = {
  ghost: 'text-muted hover:bg-ink/[0.06] hover:text-ink',
  secondary: 'text-ink ring-1 ring-rule-strong ring-inset hover:bg-ink/[0.06]',
  primary: 'bg-ink text-bg hover:opacity-85',
}

export const ICON_BUTTON_SIZES: Record<Size, string> = {
  sm: 'size-11 lg:size-8',
  md: 'size-11 lg:size-9',
  lg: 'size-12',
}

export function iconButtonClass({
  variant = 'ghost',
  size = 'md',
  round = false,
  className,
}: { variant?: IconButtonVariant; size?: Size; round?: boolean; className?: string } = {}): string {
  return cn(
    'grid flex-none place-items-center transition-[background-color,color,opacity] disabled:pointer-events-none disabled:opacity-50',
    round ? 'rounded-full' : 'rounded-xl',
    ICON_BUTTON_VARIANTS[variant],
    ICON_BUTTON_SIZES[size],
    className,
  )
}

// Fields -----------------------------------------------------------------

/** filled: quiet, sits on a surface. outline: stands on the page background. */
export type InputVariant = 'filled' | 'outline'

export const INPUT_VARIANTS: Record<InputVariant, string> = {
  filled: 'bg-bg',
  outline: 'bg-transparent ring-1 ring-rule-strong ring-inset',
}

// 16px text on phones stops iOS from zooming into the field.
export const INPUT_SIZES: Record<Size, string> = {
  sm: 'h-11 px-3 text-[16px] lg:h-8 lg:text-[13px]',
  md: 'h-11 px-3 text-[16px] lg:h-10 lg:text-[14px]',
  lg: 'h-12 px-3.5 text-[16px]',
}

const INPUT_BASE =
  'w-full min-w-0 rounded-xl text-ink outline-none placeholder:text-faint transition-shadow focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-danger'

export function inputClass({
  variant = 'outline',
  size = 'md',
  className,
}: { variant?: InputVariant; size?: Size; className?: string } = {}): string {
  return cn(INPUT_BASE, INPUT_VARIANTS[variant], INPUT_SIZES[size], className)
}

export function textareaClass({
  variant = 'outline',
  className,
}: { variant?: InputVariant; className?: string } = {}): string {
  return cn(INPUT_BASE, INPUT_VARIANTS[variant], 'min-h-24 resize-y px-3 py-2.5 text-[16px] leading-snug lg:text-[14px]', className)
}

// Small pieces -----------------------------------------------------------

export const CHIP_CLASS =
  'inline-flex h-11 flex-none items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-medium whitespace-nowrap text-muted ring-1 ring-rule ring-inset transition-colors hover:bg-ink/[0.06] hover:text-ink disabled:opacity-50 aria-pressed:bg-ink aria-pressed:text-bg aria-pressed:ring-0 lg:h-8 lg:px-3 lg:text-[13px]'

export const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-ink/[0.06] text-muted',
  accent: 'bg-accent-soft text-accent',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
}

export const DOT_TONES: Record<Tone, string> = {
  neutral: 'bg-faint',
  accent: 'bg-accent',
  warn: 'bg-warn',
  danger: 'bg-danger',
}

export const TEXT_TONES: Record<Tone, string> = {
  neutral: 'text-muted',
  accent: 'text-accent',
  warn: 'text-warn',
  danger: 'text-danger',
}

export type HeadingSize = 'display' | 'title' | 'section' | 'subsection'

export const HEADING_SIZES: Record<HeadingSize, string> = {
  display: 'text-[30px] leading-[1.1] font-semibold tracking-[-0.025em]',
  title: 'text-[24px] leading-[1.1] font-semibold tracking-[-0.025em]',
  section: 'text-[20px] leading-tight font-semibold tracking-tight',
  subsection: 'text-[16px] leading-snug font-semibold',
}

export const SECTION_LABEL_CLASS = 'text-[12px] font-semibold text-muted'

/** A floating panel: menus, popovers, the drag preview. */
export const FLOATING_CLASS = 'floating rounded-2xl'

export const MENU_ITEM_CLASS =
  'flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-medium text-ink transition-colors outline-offset-[-2px] hover:bg-ink/[0.06] focus-visible:bg-ink/[0.06] disabled:pointer-events-none disabled:opacity-50 lg:h-10 lg:text-[14px]'

/*
  Layers, lowest first. Use these names instead of new numbers so overlays
  keep stacking the same way as the product grows.
*/
export const LAYER = {
  sticky: 'z-20',
  popoverBackdrop: 'z-30',
  popover: 'z-40',
  sheet: 'z-50',
  dialog: 'z-[60]',
  toast: 'z-[65]',
  /** Dialogs that may open on top of another dialog. */
  dialogOver: 'z-[75]',
} as const
