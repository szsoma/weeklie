import { createContext, useContext } from 'react'

/** Set by <Field>, so its control gets the right id and descriptions without wiring. */
export type FieldContextValue = {
  id: string
  describedBy: string | undefined
  invalid: boolean
  required: boolean
}

export const FieldContext = createContext<FieldContextValue | null>(null)
export const useField = () => useContext(FieldContext)

/** Set by <Popover>, so a <MenuItem> can close it after it runs. */
export const PopoverContext = createContext<{ close: () => void } | null>(null)
export const usePopover = () => useContext(PopoverContext)
