import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { findDueTimeTokens, findPendingDueTimeToken } from "../lib/due-time-token";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value"> & { value: string };

type Range = { start: number; end: number };

function getHighlightRanges(value: string): Range[] {
  const ranges: Range[] = findDueTimeTokens(value).map(({ start, end }) => ({ start, end }));
  const pending = findPendingDueTimeToken(value);
  if (pending !== null && !ranges.some((range) => range.start === pending)) {
    ranges.push({ start: pending, end: value.length });
  }
  return ranges.sort((a, b) => a.start - b.start);
}

/**
 * A text input that paints "@12:00"-style time tokens in the link colour.
 * Inputs cannot style part of their text, so while a token is present the
 * input's own text goes transparent (the caret and selection stay visible)
 * and an identically-styled overlay draws the coloured text on top of it.
 */
const TimeTokenInput = forwardRef<HTMLInputElement, Props>(function TimeTokenInput(
  { value, className = "", onScroll, onSelect, ...rest },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  const ranges = useMemo(() => getHighlightRanges(value), [value]);
  const highlighted = ranges.length > 0;

  const syncScroll = useCallback(() => {
    if (mirrorRef.current && inputRef.current) {
      mirrorRef.current.scrollLeft = inputRef.current.scrollLeft;
    }
  }, []);

  useLayoutEffect(syncScroll, [value, highlighted, syncScroll]);

  const parts: ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((range, index) => {
    if (range.start > cursor) parts.push(value.slice(cursor, range.start));
    parts.push(
      <span key={index} className="text-link">
        {value.slice(range.start, range.end)}
      </span>,
    );
    cursor = range.end;
  });
  if (cursor < value.length) parts.push(value.slice(cursor));

  return (
    <div className="relative flex min-w-0 flex-1">
      <input
        ref={inputRef}
        value={value}
        className={`${className} ${highlighted ? "text-transparent! caret-ink" : ""}`}
        onScroll={(event) => {
          syncScroll();
          onScroll?.(event);
        }}
        onSelect={(event) => {
          syncScroll();
          onSelect?.(event);
        }}
        {...rest}
      />
      {highlighted && (
        <div
          ref={mirrorRef}
          aria-hidden="true"
          className={`${className} pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre border-transparent! bg-transparent! shadow-none! ring-0!`}
        >
          <span>{parts}</span>
        </div>
      )}
    </div>
  );
});

export default TimeTokenInput;
