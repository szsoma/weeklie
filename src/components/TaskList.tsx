import { useState } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Task } from '../types'
import { ChevronRightIcon } from './icons'
import TaskRow from './TaskRow'

type Props = {
  /** Same id as the drop area around the list. */
  id: string
  open: Task[]
  done: Task[]
  /** Past days show finished tasks directly; they have nothing else to show. */
  showDone?: boolean
  emptyText?: string
  inlineDetails: boolean
  dense?: boolean
}

/** Tasks still to do, with the finished ones folded into "N done". */
export default function TaskList({
  id, open, done, showDone = false, emptyText, inlineDetails, dense = false,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const doneVisible = showDone || expanded
  const rows = (tasks: Task[]) => (
    <div className={dense ? '' : 'divide-y divide-rule overflow-hidden rounded-2xl bg-surface ring-1 ring-rule'}>
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} inlineDetails={inlineDetails} dense={dense} />
      ))}
    </div>
  )

  return (
    <SortableContext id={id} items={open.map((task) => task.id)} strategy={verticalListSortingStrategy}>
      {open.length > 0 && rows(open)}
      {open.length === 0 && emptyText && !(showDone && done.length > 0) && (
        <p className={`text-[14px] text-faint ${dense ? 'px-2.5 py-2' : 'rounded-2xl bg-surface p-4 ring-1 ring-rule'}`}>
          {emptyText}
        </p>
      )}
      {done.length > 0 && !showDone && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted hover:text-ink lg:h-9"
        >
          <ChevronRightIcon className={`size-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          {done.length} done
        </button>
      )}
      {done.length > 0 && doneVisible && <div className={open.length > 0 && showDone && !dense ? 'mt-2' : ''}>{rows(done)}</div>}
    </SortableContext>
  )
}
