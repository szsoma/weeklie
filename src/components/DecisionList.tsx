import { useState } from 'react'
import { format } from 'date-fns'
import { getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { useStore } from '../store'
import type { Task } from '../types'
import { CloseIcon } from './icons'

const VISIBLE_AT_FIRST = 5
/** From this many moves on, ask whether the task is worth keeping. */
const DOUBTFUL_MOVES = 3

type ListProps = {
  tasks: Task[]
  /** The main choice: where a task goes when it is kept. */
  keepLabel: string
  onKeep: (task: Task) => void
}

/** Unfinished tasks, each with the same three answers: keep, park or drop. */
export default function DecisionList({ tasks, keepLabel, onKeep }: ListProps) {
  const moveTasksToBacklog = useStore((s) => s.moveTasksToBacklog)
  const deleteTask = useStore((s) => s.deleteTask)
  const thisWeek = getWeekStart(parseDateKey(useToday()))
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? tasks : tasks.slice(0, VISIBLE_AT_FIRST)

  return (
    <>
      <ul className="@container">
        {visible.map((task) => {
          const date = parseDateKey(task.date as string)
          const moves = task.rolled_over_count
          const meta = (
            <span className="text-[13px] text-muted">
              {format(date, date < thisWeek ? 'EEE, MMM d' : 'EEE')}
              {moves > 0 && ` · moved ${moves}×`}
              {moves >= DOUBTFUL_MOVES && <span className="font-medium text-warn"> · still needed?</span>}
            </span>
          )
          return (
            <li key={task.id} className="border-t border-ink/10 py-2.5 first:border-t-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-[1_1_8rem]">
                  <span className="block leading-snug font-medium wrap-anywhere">{task.title}</span>
                  {meta}
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => onKeep(task)} className="chip chip-solid">{keepLabel}</button>
                  <button type="button" onClick={() => { void moveTasksToBacklog([task.id]) }} className="chip bg-surface">
                    Backlog
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete "${task.title}"`}
                    onClick={() => { void deleteTask(task.id) }}
                    className="chip w-11 bg-surface px-0! lg:w-8"
                  >
                    <CloseIcon className="size-4" />
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {tasks.length > visible.length && (
        <button type="button" onClick={() => setShowAll(true)} className="h-11 text-[14px] font-semibold text-accent lg:h-9">
          Show all {tasks.length}
        </button>
      )}
    </>
  )
}
