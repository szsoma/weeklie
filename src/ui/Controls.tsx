import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { CheckIcon } from '../components/icons'
import { cn } from './cn'
import { CHIP_CLASS } from './styles'

type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'type' | 'size' | 'onChange'> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Visible label. Without one, pass aria-label. */
  label?: ReactNode
  /** sm matches the board's dense rows. */
  size?: 'sm' | 'md'
}

/** The round check used for tasks. The whole row is the hit area, at least 44px tall. */
export function Checkbox({ checked, onCheckedChange, label, size = 'md', className, disabled, ...rest }: CheckboxProps) {
  return (
    <label
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9',
        !label && 'min-w-11 justify-center lg:min-w-9',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.target.checked)}
        className="peer sr-only"
        {...rest}
      />
      <span
        className={cn(
          'grid flex-none place-items-center rounded-full border-[1.75px] border-faint text-transparent transition-colors peer-checked:border-accent peer-checked:bg-accent peer-checked:text-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
          size === 'sm' ? 'size-[18px]' : 'size-[22px]',
        )}
      >
        <CheckIcon className="size-3" />
      </span>
      {label && <span className="text-[15px] text-ink lg:text-[14px]">{label}</span>}
    </label>
  )
}

type SwitchProps = Omit<ComponentPropsWithRef<'button'>, 'onChange' | 'children'> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Visible label, placed before the switch. Without one, pass aria-label. */
  label?: ReactNode
  description?: ReactNode
}

/** An on/off setting that applies at once. For choices inside a form, use a Checkbox. */
export function Switch({ checked, onCheckedChange, label, description, className, ...rest }: SwitchProps) {
  const id = useId()
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={label ? `${id}-label` : undefined}
      aria-describedby={description ? `${id}-description` : undefined}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-12 flex-none items-center rounded-full p-0.5 transition-colors disabled:opacity-50',
        checked ? 'bg-accent' : 'bg-rule-strong',
        !label && className,
      )}
      {...rest}
    >
      <span
        className={cn(
          'size-6 rounded-full bg-surface shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  )
  if (!label) return control

  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
      <div className="grid gap-0.5">
        <span id={`${id}-label`} className="text-[15px] font-medium text-ink lg:text-[14px]">{label}</span>
        {description && <span id={`${id}-description`} className="text-[13px] text-muted">{description}</span>}
      </div>
      {control}
    </div>
  )
}

type SegmentedOption<T extends string> = { value: T; label: ReactNode; ariaLabel?: string }

type SegmentedControlProps<T extends string> = {
  /** Names the group for screen readers. */
  label: string
  // T comes from value, so option literals don't widen it to string.
  options: SegmentedOption<NoInfer<T>>[]
  value: T
  onChange: (value: NoInfer<T>) => void
  fullWidth?: boolean
  className?: string
}

/** One choice from two to four short options, applied at once, like the theme picker. */
export function SegmentedControl<T extends string>({
  label, options, value, onChange, fullWidth, className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('grid auto-cols-fr grid-flow-col rounded-xl bg-ink/[0.06] p-1', fullWidth ? 'w-full' : 'w-fit', className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          aria-label={option.ariaLabel}
          onClick={() => onChange(option.value)}
          className="h-9 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-bg lg:h-7"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

type ChipProps = ComponentPropsWithRef<'button'> & {
  /** Makes it a toggle. Leave out for a chip that only runs an action. */
  pressed?: boolean
  icon?: ReactNode
}

/** A small pill: a filter, a suggestion or a toggle. */
export function Chip({ pressed, icon, className, children, type = 'button', ...rest }: ChipProps) {
  return (
    <button type={type} aria-pressed={pressed} className={cn(CHIP_CLASS, className)} {...rest}>
      {icon}
      {children}
    </button>
  )
}
