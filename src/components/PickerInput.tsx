import { useEffect, useRef, useState } from 'react'

/** After a pause this long, what was typed counts. */
const TYPING_MS = 900

type Props = {
  type: 'date' | 'time'
  value: string
  /** Called once with the finished value; '' when a time was emptied. */
  onPick: (value: string) => void
  min?: string
  max?: string
  'aria-label': string
}

/**
 * The browser's own date or time field, as a chip beside the other choices and
 * filled like them while it holds the chosen value. It reports a value after every key,
 * such as the year 0002 on the way to 2027, and forgets what was typed if it is
 * given another value meanwhile. So the text stays here until typing stops.
 */
export default function PickerInput({ type, value, onPick, ...rest }: Props) {
  /** What the field shows while it is being changed; null when it shows `value`. */
  const [draft, setDraft] = useState<string | null>(null)
  const [resets, setResets] = useState(0)
  const typing = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const picked = useRef<string | null>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const pick = (field: HTMLInputElement) => {
    window.clearTimeout(timer.current)
    typing.current = false
    const next = field.value
    // Half typed, out of range, or a day that was only emptied.
    if (!field.validity.valid || (type === 'date' && next === '')) return
    if (next === (picked.current ?? value)) return
    picked.current = next
    onPick(next)
  }

  return (
    <input
      {...rest}
      key={resets}
      type={type}
      value={draft ?? value}
      className={`chip tabular-nums ${value ? 'chip-solid' : ''}`}
      onKeyDown={(event) => {
        typing.current = true
        if (event.key !== 'Enter') return
        event.preventDefault()
        pick(event.currentTarget)
      }}
      onChange={(event) => {
        const field = event.target
        window.clearTimeout(timer.current)
        setDraft(field.value)
        // Chosen from the browser's calendar or clock.
        if (!typing.current) pick(field)
        // Empty also means that a part is still missing, so that waits for the rest.
        else if (field.value) timer.current = window.setTimeout(() => pick(field), TYPING_MS)
      }}
      onBlur={(event) => {
        if (draft === null) return
        // Left half typed: start over with the old value.
        if (event.target.validity.valid) pick(event.target)
        else setResets((count) => count + 1)
        setDraft(null)
        picked.current = null
      }}
    />
  )
}
