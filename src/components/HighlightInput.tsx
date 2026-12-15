import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value'> & {
  value: string
  /** Parts of the text to paint, in order and without overlaps. */
  ranges: { start: number; end: number }[]
  markClassName: string
}

/**
 * A text input that can color part of its text. Inputs cannot do that, so
 * while there is something to mark, the input's own text goes transparent (the
 * caret and selection stay visible) and an identical overlay draws it instead.
 */
const HighlightInput = forwardRef<HTMLInputElement, Props>(function HighlightInput(
  { value, ranges, markClassName, className = '', onScroll, onSelect, ...rest },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)
  const highlighted = ranges.length > 0

  const syncScroll = useCallback(() => {
    if (mirrorRef.current && inputRef.current) {
      mirrorRef.current.scrollLeft = inputRef.current.scrollLeft
    }
  }, [])

  useLayoutEffect(syncScroll, [value, highlighted, syncScroll])

  const parts: ReactNode[] = []
  let cursor = 0
  for (const { start, end } of ranges) {
    if (start > cursor) parts.push(value.slice(cursor, start))
    parts.push(<span key={start} className={markClassName}>{value.slice(start, end)}</span>)
    cursor = end
  }
  if (cursor < value.length) parts.push(value.slice(cursor))

  return (
    <div className="relative flex min-w-0 flex-1">
      <input
        ref={inputRef}
        value={value}
        className={`${className} ${highlighted ? 'text-transparent! caret-ink' : ''}`}
        onScroll={(event) => {
          syncScroll()
          onScroll?.(event)
        }}
        onSelect={(event) => {
          syncScroll()
          onSelect?.(event)
        }}
        {...rest}
      />
      {highlighted && (
        <div
          ref={mirrorRef}
          aria-hidden="true"
          className={`${className} pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre`}
        >
          <span>{parts}</span>
        </div>
      )}
    </div>
  )
})

export default HighlightInput
