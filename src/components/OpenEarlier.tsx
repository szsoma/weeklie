import { useState } from 'react'
import { format } from 'date-fns'
import { getWeekStart, parseDateKey } from '../dates'
import { useToday } from '../hooks/useToday'
import { useStore } from '../store'
import type { Task } from '../types'
import { CloseIcon } from './icons'
import TaskDetails, { TitleField } from './TaskDetails'

const VISIBLE_AT_FIRST = 5
/** On the board, more would push today's own tasks off the screen. */
const VISIBLE_ON_BOARD = 2
/** From this many moves on, ask whether the task is worth keeping. */
const DOUBTFUL_MOVES = 3

type ListProps = {
  tasks: Task[]
  /** The main choice: where a task goes when it is kept. */
  keepLabel: string
  onKeep: (task: Task) => void
  inlineDetails?: boolean
  canOpen?: boolean
  visibleAtFirst?: number
}

/** Unfinished tasks, each with the same three answers: keep, park or drop. */
export function DecisionList({
  tasks, keepLabel, onKeep, inlineDetails = false, canOpen = false, visibleAtFirst = VISIBLE_AT_FIRST,
}: ListProps) {
  const moveTasksToBacklog = useStore((s) => s.moveTasksToBacklog)
  const deleteTask = useStore((s) => s.deleteTask)
  const openTaskId = useStore((s) => s.openTaskId)
  const setOpenTask = useStore((s) => s.setOpenTask)
  const thisWeek = getWeekStart(parseDateKey(useToday()))
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? tasks : tasks.slice(0, visibleAtFirst)

  return (
    <>
      <ul className="@container">
        {visible.map((task) => {
          const date = parseDateKey(task.date as string)
          const isOpen = canOpen && openTaskId === task.id
          const moves = task.rolled_over_count
          const meta = (
            <span className="text-[13px] text-muted">
              {format(date, date < thisWeek ? 'EEE, MMM d' : 'EEE')}
              {moves > 0 && ` · moved ${moves}×`}
              {moves >= DOUBTFUL_MOVES && <span className="font-medium text-warn"> · still needed?</span>}
            </span>
          )
          const summary = (
            <>
              <span className="block leading-snug font-medium wrap-anywhere">{task.title}</span>
              {meta}
            </>
          )
          return (
            <li key={task.id} data-task-anchor={task.id} className="border-t border-ink/10 py-2.5 first:border-t-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-[1_1_8rem]">
                  {isOpen && inlineDetails ? (
                    <>
                      <TitleField task={task} className="leading-snug font-semibold" />
                      {meta}
                    </>
                  ) : canOpen ? (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenTask(isOpen ? null : task.id)}
                      className="block min-h-11 w-full text-left lg:min-h-0"
                    >
                      {summary}
                    </button>
                  ) : summary}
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
              {isOpen && inlineDetails && (
                <div className="mt-3 rounded-xl bg-surface p-3"><TaskDetails task={task} inline /></div>
              )}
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

type Props = { tasks: Task[]; inlineDetails: boolean }

/** Top of today: unfinished tasks from earlier days, waiting for a decision. */
export default function OpenEarlier({ tasks, inlineDetails }: Props) {
  const carryTasks = useStore((s) => s.carryTasks)
  const todayKey = useToday()
  if (tasks.length === 0) return null

  return (
    <section
      aria-label="Still open from earlier"
      className="rounded-[14px] bg-warn-soft px-3.5 pt-3 pb-1 text-[15px] lg:px-3 lg:text-[14px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="font-semibold">Still open from earlier</h3>
        {tasks.length > 1 && (
          <button
            type="button"
            onClick={() => { void carryTasks(tasks.map((task) => task.id), todayKey) }}
            className="-my-2 h-11 text-[14px] font-semibold text-accent lg:h-9 lg:text-[13px]"
          >
            All to today
          </button>
        )}
      </div>
      <DecisionList
        tasks={tasks}
        keepLabel="Today"
        onKeep={(task) => { void carryTasks([task.id], todayKey) }}
        inlineDetails={inlineDetails}
        canOpen
        visibleAtFirst={inlineDetails ? VISIBLE_AT_FIRST : VISIBLE_ON_BOARD}
      />
    </section>
  )
}
