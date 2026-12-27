import { useLayoutEffect, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTaskSeries } from '../hooks/useTaskSeries'
import { formatEstimate } from '../lib/estimate'
import { formatRecurrenceShort } from '../lib/habits'
import { IMPORTANT_COLOR, isImportant } from '../lib/important'
import { findNeighborRow, focusNeighborColumn, focusTaskRow, focusTaskTitle } from '../lib/keyboard'
import { taskTags } from '../lib/tags'
import { shortcutKey } from '../lib/shortcut-key'
import { dateForDigit } from '../lib/week-keys'
import { useStore } from '../store'
import type { Task } from '../types'
import { BellIcon, CheckIcon, RepeatIcon } from './icons'
import TaskDetails, { TitleField } from './TaskDetails'

/** From this many moves on, a row mentions that the task keeps slipping. */
const SHOW_MOVES_FROM = 2

type Props = {
  task: Task
  /** Details open inside the list; on the board they open beside it. */
  inlineDetails: boolean
  /** Tighter rows for the board's narrow columns. */
  dense?: boolean
}

export default function TaskRow({ task, inlineDetails, dense = false }: Props) {
  const toggleDone = useStore((s) => s.toggleDone)
  const deleteTask = useStore((s) => s.deleteTask)
  const setFocusedTask = useStore((s) => s.setFocusedTask)
  const setFocusedColumn = useStore((s) => s.setFocusedColumn)
  const moveFocusedTask = useStore((s) => s.moveFocusedTask)
  const moveFocusedTaskTo = useStore((s) => s.moveFocusedTaskTo)
  const updateTask = useStore((s) => s.updateTask)
  const duplicateTask = useStore((s) => s.duplicateTask)
  const showToast = useStore((s) => s.showToast)
  const currentWeekStart = useStore((s) => s.currentWeekStart)
  const setOpenTask = useStore((s) => s.setOpenTask)
  const isOpen = useStore((s) => s.openTaskId === task.id)
  const tags = taskTags(task)
  // Dimmed, not hidden: days keep their shape and drag targets stay put.
  const dimmed = useStore((s) => s.tagFilter !== null && !tags.includes(s.tagFilter))
  const series = useTaskSeries(task.id)
  const rowRef = useRef<HTMLDivElement>(null)
  const columnId = task.date ?? 'backlog'
  const opensHere = isOpen && inlineDetails
  const moves = !task.done && task.rolled_over_count >= SHOW_MOVES_FROM ? task.rolled_over_count : 0

  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: opensHere || task.done,
    data: {
      type: 'task',
      date: task.date,
      zoneId: task.date ? `day-${task.date}` : 'backlog',
    },
  })

  // Finishing, moving or deleting a task removes its row. Keyboard users
  // continue from the next one instead of starting over at the top.
  useLayoutEffect(() => {
    const row = rowRef.current
    return () => {
      const active = document.activeElement
      if (!row || !active || !row.contains(active) || !active.matches(':focus-visible')) return
      const next = findNeighborRow(task.id)
      requestAnimationFrame(() => {
        // A moved task takes the focus along; see the arrow keys below.
        if (document.activeElement === document.body) next?.focus()
      })
    }
  }, [task.id])

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.target !== event.currentTarget) return
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey
    const key = shortcutKey(event)
    const day = plain ? dateForDigit(key, currentWeekStart) : null
    if (day) {
      event.preventDefault()
      event.stopPropagation()
      void moveFocusedTaskTo(day).then((moved) => {
        if (moved) focusTaskRow(task.id)
        else showToast('Pick today or a later day')
      })
      return
    }
    if (plain && key === 'i') {
      event.preventDefault()
      event.stopPropagation()
      void updateTask(task.id, { color: isImportant(task) ? null : IMPORTANT_COLOR })
      return
    }
    if (plain && key === 'd') {
      event.preventDefault()
      event.stopPropagation()
      void duplicateTask(task.id)
      return
    }
    // E, or F2 as in a file manager: open the task with its title selected.
    if (plain && !event.shiftKey && (key === 'e' || event.key === 'F2')) {
      event.preventDefault()
      event.stopPropagation()
      setOpenTask(task.id)
      focusTaskTitle()
      return
    }
    const direction = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1
    switch (event.key) {
      case 'Enter':
        if (event.metaKey || event.ctrlKey) {
          if (!task.done) void toggleDone(task.id)
        } else {
          setOpenTask(task.id)
        }
        break
      case ' ':
        void toggleDone(task.id)
        break
      case 'Backspace':
      case 'Delete':
        if (window.confirm('Delete this task?')) void deleteTask(task.id)
        break
      case 'ArrowUp':
      case 'ArrowDown': {
        const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-task-id]'))
        rows[rows.findIndex((row) => row.dataset.taskId === task.id) + direction]?.focus()
        break
      }
      case 'ArrowLeft':
      case 'ArrowRight':
        if (event.shiftKey) {
          void moveFocusedTask(direction)
          focusTaskRow(task.id)
        } else {
          focusNeighborColumn(columnId, direction)
        }
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative transition-opacity ${isDragging || dimmed ? 'opacity-40' : ''}`}
    >
      <div
        ref={rowRef}
        {...listeners}
        role="group"
        aria-label={isImportant(task) ? `${task.title}, important` : task.title}
        data-task-id={task.id}
        data-task-anchor={task.id}
        data-task-column={columnId}
        tabIndex={0}
        onFocus={() => {
          setFocusedTask(task.id)
          setFocusedColumn(columnId)
        }}
        onKeyDown={handleKeyDown}
        className={`grid touch-manipulation items-start rounded-xl transition-colors [-webkit-touch-callout:none] ${
          dense ? 'grid-cols-[2.25rem_minmax(0,1fr)]' : 'grid-cols-[3rem_minmax(0,1fr)]'
        } ${opensHere ? '' : 'select-none'} ${isOpen && !inlineDetails ? 'bg-ink/[0.06]' : ''} ${
          task.done || opensHere ? '' : 'hover:bg-ink/[0.03]'
        }`}
      >
        <label className={`relative grid cursor-pointer place-items-center ${dense ? 'h-10' : 'h-[3.25rem]'}`}>
          <input
            type="checkbox"
            checked={task.done}
            aria-label={task.done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
            onChange={() => { void toggleDone(task.id) }}
            className="peer sr-only"
          />
          <span
            className={`grid place-items-center rounded-full border-[1.75px] border-faint text-transparent transition-colors peer-checked:border-accent peer-checked:bg-accent peer-checked:text-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
              dense ? 'size-[18px]' : 'size-[22px]'
            }`}
          >
            <CheckIcon className="size-3" />
          </span>
        </label>

        {opensHere ? (
          <TitleField task={task} className="py-3.5 pr-4 text-[16px] leading-snug font-semibold" />
        ) : (
          // The row itself is the keyboard stop; Enter on it does the same.
          <button
            type="button"
            tabIndex={-1}
            aria-expanded={isOpen}
            onClick={() => setOpenTask(isOpen ? null : task.id)}
            className={`grid min-w-0 gap-0.5 text-left ${dense ? 'py-2.5 pr-2.5' : 'py-3.5 pr-4'}`}
          >
            <span className="flex min-w-0 items-baseline gap-2">
              <span
                className={`min-w-0 flex-1 leading-snug font-medium wrap-anywhere transition-colors ${dense ? 'text-[14px]' : 'text-[16px]'} ${
                  task.done ? 'text-faint line-through decoration-1' : 'text-ink'
                }`}
              >
                {isImportant(task) && (
                  <span title="Important" className="mr-2 inline-block size-2 rounded-full bg-warn align-middle" />
                )}
                {task.title}
              </span>
              {task.estimate_minutes ? (
                <span title="Estimated length" className="shrink-0 text-[12px] text-ink tabular-nums opacity-50">
                  {formatEstimate(task.estimate_minutes)}
                </span>
              ) : null}
            </span>
            {(task.due_time || series || moves > 0 || tags.length > 0) && (
              <span className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted">
                {task.due_time && (
                  <span className="inline-flex items-center gap-1 font-semibold text-ink tabular-nums">
                    <BellIcon className="size-3.5" />
                    {task.due_time}
                  </span>
                )}
                {series && (
                  <span className="inline-flex items-center gap-1">
                    <RepeatIcon className="size-3.5" />
                    {formatRecurrenceShort(series.recurrence)}
                  </span>
                )}
                {moves > 0 && <span className="font-medium text-warn">Moved {moves}×</span>}
                {tags.map((tag) => <span key={tag} className="font-medium">#{tag}</span>)}
              </span>
            )}
            {task.note && <span className="truncate text-[13px] text-muted">{task.note}</span>}
          </button>
        )}
      </div>
      {opensHere && (
        <div className="pr-4 pb-4 pl-12">
          <TaskDetails task={task} inline />
        </div>
      )}
    </div>
  )
}
