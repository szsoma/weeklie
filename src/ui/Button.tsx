import type { ComponentPropsWithRef, ReactNode } from 'react'
import { Spinner } from './Spinner'
import { buttonClass, iconButtonClass, type ButtonVariant, type IconButtonVariant, type Size } from './styles'

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant
  size?: Size
  fullWidth?: boolean
  /** Shows a spinner and blocks clicks; the label stays so the width holds. */
  loading?: boolean
  /** An icon before the label. */
  icon?: ReactNode
  /** An icon or hint after the label. */
  trailing?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth,
  loading = false,
  icon,
  trailing,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {trailing}
    </button>
  )
}

type IconButtonProps = Omit<ComponentPropsWithRef<'button'>, 'aria-label'> & {
  /** Required: an icon alone says nothing to a screen reader. */
  label: string
  variant?: IconButtonVariant
  size?: Size
  round?: boolean
}

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  round,
  className,
  type = 'button',
  title,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={title ?? label}
      className={iconButtonClass({ variant, size, round, className })}
      {...rest}
    />
  )
}
