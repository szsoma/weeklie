export type TitleCommit =
  | { kind: 'noop' }
  | { kind: 'update'; title: string }
  | { kind: 'delete' }

export function resolveTitleCommit(original: string, draft: string): TitleCommit {
  const title = draft.trim()
  if (!title) return { kind: 'delete' }
  if (title === original) return { kind: 'noop' }
  return { kind: 'update', title }
}

/**
 * Ends an inline edit exactly once. Enter and Escape close the gate; the blur
 * that follows (when the input unmounts or its popover closes) then finds it
 * closed and does nothing, so Escape can never be overridden by a blur-save.
 */
export function createEditGate() {
  let isOpen = false
  return {
    open() {
      isOpen = true
    },
    close(): boolean {
      if (!isOpen) return false
      isOpen = false
      return true
    },
  }
}
