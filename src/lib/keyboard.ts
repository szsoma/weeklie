export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return target.type !== 'checkbox'
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLSelectElement) return true
  return target.isContentEditable || target.closest('[contenteditable="true"]') !== null
}

/** Runs after React has drawn the change that created the element to focus. */
function focusSoon(selector: string): void {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus())
}

export const focusTaskRow = (taskId: string) => focusSoon(`[data-task-id="${taskId}"]`)
export const focusColumn = (columnId: string) => focusSoon(`[data-column-id="${columnId}"]`)
export const focusCaptureInput = () => focusSoon('[name="new-task"]')
export const focusBacklogSearchInput = () => focusSoon('[name="backlog-filter"]')

/** Focuses the open task's title with all of it selected, ready to retype.
 * Two frames: the title field places the cursor at the end when it mounts. */
export function focusTaskTitle(): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const field = document.querySelector<HTMLTextAreaElement>('[name="task-title"]')
    field?.focus()
    field?.select()
  }))
}

/** Moves between days (and the open backlog) with the arrow keys. */
export function focusNeighborColumn(columnId: string, direction: -1 | 1): void {
  const columns = Array.from(document.querySelectorAll<HTMLElement>('[data-column-id]'))
  const index = columns.findIndex((column) => column.dataset.columnId === columnId)
  columns[index + direction]?.focus()
}

/** The task after this one on screen, or the one before it when it is last. */
export function findNeighborRow(taskId: string): HTMLElement | undefined {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-task-id]'))
  const index = rows.findIndex((row) => row.dataset.taskId === taskId)
  return rows[index + 1] ?? rows[index - 1]
}
