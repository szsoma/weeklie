import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { cn } from './cn'
import { FieldContext, useField } from './contexts'
import { inputClass, textareaClass, type InputVariant, type Size } from './styles'

type FieldProps = {
  label: ReactNode
  /** Shown under the control while there is no error. */
  hint?: ReactNode
  /** Replaces the hint and marks the control invalid. */
  error?: ReactNode
  required?: boolean
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean
  className?: string
  /** One <Input>, <Textarea> or <Select>; it picks up the id and descriptions itself. */
  children: ReactNode
}

/** A label, a control and its hint or error, wired together for assistive tech. */
export function Field({ label, hint, error, required = false, hideLabel, className, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error), required }}>
      <div className={cn('grid gap-1.5', className)}>
        <label htmlFor={id} className={cn('text-[14px] font-medium text-ink', hideLabel && 'sr-only')}>
          {label}
          {required && <span className="text-muted" aria-hidden> *</span>}
        </label>
        {children}
        {error ? (
          <p id={errorId} role="alert" className="text-[13px] text-danger">{error}</p>
        ) : hint ? (
          <p id={hintId} className="text-[13px] text-muted">{hint}</p>
        ) : null}
      </div>
    </FieldContext.Provider>
  )
}

/** Props a control takes from the surrounding <Field>, unless it sets them itself. */
function useFieldProps(props: { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: ComponentPropsWithRef<'input'>['aria-invalid']; required?: boolean }) {
  const field = useField()
  return {
    id: props.id ?? field?.id,
    'aria-describedby': props['aria-describedby'] ?? field?.describedBy,
    'aria-invalid': props['aria-invalid'] ?? (field?.invalid || undefined),
    required: props.required ?? field?.required,
  }
}

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'size'> & {
  variant?: InputVariant
  size?: Size
}

export function Input({ variant, size, className, type = 'text', ...rest }: InputProps) {
  const fieldProps = useFieldProps(rest)
  return <input type={type} {...rest} {...fieldProps} className={inputClass({ variant, size, className })} />
}

type TextareaProps = ComponentPropsWithRef<'textarea'> & { variant?: InputVariant }

export function Textarea({ variant, className, ...rest }: TextareaProps) {
  const fieldProps = useFieldProps(rest)
  return <textarea {...rest} {...fieldProps} className={textareaClass({ variant, className })} />
}

type SelectProps = Omit<ComponentPropsWithRef<'select'>, 'size'> & {
  variant?: InputVariant
  size?: Size
}

export function Select({ variant, size, className, children, ...rest }: SelectProps) {
  const fieldProps = useFieldProps(rest)
  return (
    <div className="relative">
      <select {...rest} {...fieldProps} className={inputClass({ variant, size, className: cn('appearance-none pr-9', className) })}>
        {children}
      </select>
      <svg
        viewBox="0 0 24 24"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </div>
  )
}
